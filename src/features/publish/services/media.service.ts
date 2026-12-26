import { getSupabaseClient } from '../../../lib/supabase';

export type MediaAdapterKind = 'cloudflare_r2' | 'supabase_dev';

export const DEV_MEDIA_BUCKET = 'dev-public-media';
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_VIDEO_BYTES = 6 * 1024 * 1024; // 6 MB (matches bucket limit 6291456)

const R2_ENDPOINT = import.meta.env.VITE_R2_UPLOAD_ENDPOINT?.trim().replace(/\/+$/, '') ?? '';
const R2_PUBLIC_BASE =
  import.meta.env.VITE_R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '') ?? '';

export function getActiveMediaAdapter(): MediaAdapterKind {
  return R2_ENDPOINT.length > 0 ? 'cloudflare_r2' : 'supabase_dev';
}

function sanitizeFilename(name: string): string {
  const dotIdx = name.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? name.slice(0, dotIdx) : name;
  const rawExt = dotIdx > 0 ? name.slice(dotIdx + 1).toLowerCase() : 'bin';
  const cleanStem =
    rawStem
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'media';
  const cleanExt = rawExt.replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
  return `${cleanStem}.${cleanExt}`;
}

export interface UploadProductAssetParams {
  userId: string;
  productId: string;
  blob: Blob;
  filename: string;
  kind: 'image' | 'video';
}

export interface UploadedProductAsset {
  fullUrl: string;
  storageKey: string;
  sizeBytes: number;
  adapter: MediaAdapterKind;
}

function assertSizeLimit(blob: Blob, kind: 'image' | 'video'): void {
  const maxBytes = kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (blob.size <= 0) {
    throw new Error('El archivo multimedia está vacío.');
  }
  if (blob.size > maxBytes) {
    throw new Error(
      kind === 'image'
        ? 'La imagen comprimida supera el límite de 2 MB.'
        : 'El video recortado supera el límite de 6 MB.',
    );
  }
}

export async function uploadProductAsset(
  params: UploadProductAssetParams,
): Promise<UploadedProductAsset> {
  const { userId, productId, blob, filename, kind } = params;
  assertSizeLimit(blob, kind);

  const safeName = sanitizeFilename(filename);
  const adapter = getActiveMediaAdapter();

  if (adapter === 'cloudflare_r2') {
    const client = getSupabaseClient();
    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (sessionErr || !accessToken) {
      throw new Error('Tu sesión expiró. Inicia sesión nuevamente para subir archivos.');
    }

    const formData = new FormData();
    formData.append('file', blob, safeName);
    formData.append('productId', productId);
    formData.append('filename', safeName);

    const response = await fetch(R2_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: formData,
    });

    const payload = (await response.json().catch(() => ({}))) as {
      fullUrl?: string;
      storageKey?: string;
      error?: string;
    };

    if (!response.ok || !payload.fullUrl || !payload.storageKey) {
      throw new Error(payload.error || 'Error subiendo archivo al gateway R2.');
    }

    return {
      fullUrl: payload.fullUrl,
      storageKey: payload.storageKey,
      sizeBytes: blob.size,
      adapter: 'cloudflare_r2',
    };
  }

  // Fallback: supabase_dev adapter on bucket dev-public-media under {userId}/{productId}/{filename}
  const client = getSupabaseClient();
  const storageKey = `${userId}/${productId}/${safeName}`;

  const { error: uploadError } = await client.storage
    .from(DEV_MEDIA_BUCKET)
    .upload(storageKey, blob, {
      contentType: blob.type || (kind === 'image' ? 'image/webp' : 'video/mp4'),
      upsert: false,
      cacheControl: '31536000',
    });

  if (uploadError) {
    throw new Error(`Error al subir archivo: ${uploadError.message}`);
  }

  const { data: urlData } = client.storage
    .from(DEV_MEDIA_BUCKET)
    .getPublicUrl(storageKey);

  return {
    fullUrl: urlData.publicUrl,
    storageKey,
    sizeBytes: blob.size,
    adapter: 'supabase_dev',
  };
}

export async function deleteProductAsset(storageKey: string): Promise<void> {
  if (!storageKey || storageKey.includes('..')) return;

  const adapter = getActiveMediaAdapter();

  if (adapter === 'cloudflare_r2') {
    const client = getSupabaseClient();
    const { data: sessionData } = await client.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) return;

    await fetch(R2_ENDPOINT, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ storageKey }),
    });
    return;
  }

  const client = getSupabaseClient();
  await client.storage.from(DEV_MEDIA_BUCKET).remove([storageKey]);
}

function deriveStorageKeyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;

  const devMarker = `/storage/v1/object/public/${DEV_MEDIA_BUCKET}/`;
  const devIdx = url.indexOf(devMarker);
  if (devIdx !== -1) {
    const key = url.slice(devIdx + devMarker.length).split('?')[0];
    return key && !key.includes('..') ? decodeURIComponent(key) : null;
  }

  if (R2_PUBLIC_BASE && url.startsWith(`${R2_PUBLIC_BASE}/`)) {
    const key = url.slice(R2_PUBLIC_BASE.length + 1).split('?')[0];
    return key && !key.includes('..') ? decodeURIComponent(key) : null;
  }

  return null;
}

export interface MediaDeletable {
  storage_key: string;
  thumb_url?: string | null;
  poster_url?: string | null;
}

export function extractStorageKeysFromMedia(
  mediaRows: readonly MediaDeletable[],
): string[] {
  const keys = new Set<string>();
  for (const row of mediaRows) {
    if (row.storage_key) keys.add(row.storage_key);
    const thumbKey = deriveStorageKeyFromUrl(row.thumb_url);
    if (thumbKey) keys.add(thumbKey);
    const posterKey = deriveStorageKeyFromUrl(row.poster_url);
    if (posterKey) keys.add(posterKey);
  }
  return Array.from(keys);
}

export async function deleteProductMediaAssets(
  mediaRows: readonly MediaDeletable[],
): Promise<void> {
  const keys = extractStorageKeysFromMedia(mediaRows);
  if (keys.length === 0) return;

  const adapter = getActiveMediaAdapter();
  if (adapter === 'supabase_dev') {
    const client = getSupabaseClient();
    await client.storage.from(DEV_MEDIA_BUCKET).remove(keys);
    return;
  }

  await Promise.allSettled(keys.map((key) => deleteProductAsset(key)));
}
