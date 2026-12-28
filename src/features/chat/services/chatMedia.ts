import { getSupabaseClient } from '../../../lib/supabase';
import { compressProductImage } from '../../publish/services/imagePipeline';

const MAX_CHAT_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB (chat-media bucket limit)
const SIGNED_URL_EXPIRY_SEC = 3600; // 1 hour
const SIGNED_URL_RENEW_AFTER_MS = 50 * 60_000; // Renew at 50 min

interface SignedUrlCacheEntry {
  url: string;
  renewAt: number;
}

const signedUrlCache = new Map<string, SignedUrlCacheEntry>();

export interface PreparedChatImage {
  blob: Blob;
  ext: 'webp' | 'jpg';
  width: number;
  height: number;
  sizeBytes: number;
}

export async function prepareChatImage(file: File): Promise<PreparedChatImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido.');
  }

  const compressed = await compressProductImage(file);
  if (compressed.fullBlob.size > MAX_CHAT_IMAGE_BYTES) {
    throw new Error('La imagen comprimida supera el límite de 5 MB.');
  }

  return {
    blob: compressed.fullBlob,
    ext: compressed.fullExt,
    width: compressed.width,
    height: compressed.height,
    sizeBytes: compressed.fullBlob.size,
  };
}

export async function uploadCompressedChatBlob(
  chatId: string,
  userId: string,
  clientMsgId: string,
  blob: Blob,
  ext: 'webp' | 'jpg',
): Promise<string> {
  const storagePath = `${chatId}/${userId}/${clientMsgId}.${ext}`;
  const contentType = ext === 'webp' ? 'image/webp' : 'image/jpeg';
  const client = getSupabaseClient();

  const { error } = await client.storage
    .from('chat-media')
    .upload(storagePath, blob, {
      contentType,
      upsert: false,
    });

  if (error) {
    const msg = error.message.toLowerCase();
    // Idempotent retry: object already uploaded in an earlier attempt before RPC succeeded
    if (!msg.includes('already exists') && !msg.includes('duplicate')) {
      throw new Error(error.message);
    }
  }

  return storagePath;
}

function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function getSignedChatImageUrl(
  storagePath: string,
  forceRefresh = false,
): Promise<string | null> {
  if (!storagePath) return null;

  const now = Date.now();
  if (!forceRefresh) {
    const cached = signedUrlCache.get(storagePath);
    if (cached && now < cached.renewAt) {
      return cached.url;
    }
  }

  const client = getSupabaseClient();
  const { data, error } = await client.storage
    .from('chat-media')
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SEC);

  if (error || !data?.signedUrl || !isSafeHttpUrl(data.signedUrl)) {
    return null;
  }

  signedUrlCache.set(storagePath, {
    url: data.signedUrl,
    renewAt: now + SIGNED_URL_RENEW_AFTER_MS,
  });

  return data.signedUrl;
}
