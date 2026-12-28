import type { ChatMessageRow } from '../../../lib/database.types';
import { getSupabaseClient, supabaseConfigStatus } from '../../../lib/supabase';
import { uploadCompressedChatBlob } from './chatMedia';

const DB_NAME = 'apex_chat_outbox';
const DB_VERSION = 1;
const STORE_NAME = 'outbox';

export type OutboxMessageStatus = 'queued' | 'sending' | 'failed';

export interface OutboxMessageRecord {
  clientMsgId: string;
  chatId: string;
  senderId: string;
  messageType: 'text' | 'image';
  body: string;
  payload: Record<string, unknown>;
  imageBlob?: Blob;
  imageExt?: 'webp' | 'jpg';
  createdAt: string;
  status: OutboxMessageStatus;
  lastError?: string;
}

const memoryFallback = new Map<string, OutboxMessageRecord>();
const listeners = new Set<() => void>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let isDraining = false;

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeOutboxChanges(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function openOutboxDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, {
              keyPath: 'clientMsgId',
            });
            store.createIndex('by_chat', 'chatId', { unique: false });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

export async function enqueueOutboxMessage(
  record: OutboxMessageRecord,
): Promise<void> {
  const db = await openOutboxDb();
  if (!db) {
    memoryFallback.set(record.clientMsgId, record);
    notifyListeners();
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        memoryFallback.set(record.clientMsgId, record);
        resolve();
      };
    } catch {
      memoryFallback.set(record.clientMsgId, record);
      resolve();
    }
  });

  notifyListeners();
}

export async function updateOutboxRecord(
  clientMsgId: string,
  patch: Partial<OutboxMessageRecord>,
): Promise<void> {
  const db = await openOutboxDb();
  if (!db) {
    const existing = memoryFallback.get(clientMsgId);
    if (existing) {
      memoryFallback.set(clientMsgId, { ...existing, ...patch });
      notifyListeners();
    }
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(clientMsgId);
      getReq.onsuccess = () => {
        const existing = getReq.result as OutboxMessageRecord | undefined;
        if (existing) {
          store.put({ ...existing, ...patch });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  notifyListeners();
}

export async function removeOutboxMessage(clientMsgId: string): Promise<void> {
  memoryFallback.delete(clientMsgId);
  const db = await openOutboxDb();
  if (!db) {
    notifyListeners();
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(clientMsgId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  notifyListeners();
}

export async function getAllOutboxMessages(): Promise<OutboxMessageRecord[]> {
  const db = await openOutboxDb();
  if (!db) {
    return Array.from(memoryFallback.values()).sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
  }

  return new Promise<OutboxMessageRecord[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (req.result as OutboxMessageRecord[] | undefined) ?? [];
        resolve(rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      };
      req.onerror = () => {
        resolve(
          Array.from(memoryFallback.values()).sort((a, b) =>
            a.createdAt.localeCompare(b.createdAt),
          ),
        );
      };
    } catch {
      resolve(
        Array.from(memoryFallback.values()).sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt),
        ),
      );
    }
  });
}

export async function getOutboxMessagesByChat(
  chatId: string,
): Promise<OutboxMessageRecord[]> {
  const db = await openOutboxDb();
  if (!db) {
    return Array.from(memoryFallback.values())
      .filter((r) => r.chatId === chatId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  return new Promise<OutboxMessageRecord[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const idx = tx.objectStore(STORE_NAME).index('by_chat');
      const req = idx.getAll(chatId);
      req.onsuccess = () => {
        const rows = (req.result as OutboxMessageRecord[] | undefined) ?? [];
        resolve(rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (err instanceof TypeError) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('timeout') ||
    msg.includes('load failed')
  );
}

export interface DrainCallbacks {
  onSent?: (chatId: string, message: ChatMessageRow) => void;
}

export async function drainOfflineOutbox(
  userId: string,
  callbacks: DrainCallbacks = {},
): Promise<void> {
  if (!supabaseConfigStatus.isConfigured || !userId || isDraining) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  isDraining = true;
  try {
    const all = await getAllOutboxMessages();
    const pending = all.filter(
      (item) => item.senderId === userId && item.status === 'queued',
    );

    const client = getSupabaseClient();

    for (const item of pending) {
      await updateOutboxRecord(item.clientMsgId, {
        status: 'sending',
        lastError: undefined,
      });

      try {
        let finalPayload: Record<string, unknown> = { ...item.payload };

        if (
          item.messageType === 'image' &&
          !finalPayload.storage_path &&
          item.imageBlob
        ) {
          const uploadedPath = await uploadCompressedChatBlob(
            item.chatId,
            userId,
            item.clientMsgId,
            item.imageBlob,
            item.imageExt ?? 'webp',
          );
          finalPayload = { ...finalPayload, storage_path: uploadedPath };
          await updateOutboxRecord(item.clientMsgId, { payload: finalPayload });
        }

        const { data, error } = await client.rpc('send_chat_message_atomic', {
          p_chat_id: item.chatId,
          p_client_msg_id: item.clientMsgId,
          p_message_type: item.messageType,
          p_body: item.body,
          p_payload: finalPayload,
        });

        if (error) {
          throw new Error(error.message);
        }

        await removeOutboxMessage(item.clientMsgId);
        if (data) {
          callbacks.onSent?.(item.chatId, data as ChatMessageRow);
        }
      } catch (err: unknown) {
        if (isLikelyNetworkError(err)) {
          await updateOutboxRecord(item.clientMsgId, {
            status: 'queued',
            lastError: 'Sin conexión. Se reintentará automáticamente.',
          });
          // Stop draining until connection recovers
          break;
        }
        await updateOutboxRecord(item.clientMsgId, {
          status: 'failed',
          lastError:
            err instanceof Error ? err.message : 'No se pudo enviar el mensaje.',
        });
      }
    }
  } finally {
    isDraining = false;
  }
}
