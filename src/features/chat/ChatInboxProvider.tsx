import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseClient, supabaseConfigStatus } from '../../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import {
  appendMessageToCache,
  applyInboxUpdateToCache,
  getChatUnreadCount,
  updateParticipantCursorInInbox,
  useChatsInboxQuery,
  type ChatInboxItem,
  type InboxUpdateBroadcastPayload,
} from './queries';
import { drainOfflineOutbox } from './services/offlineOutbox';

interface ChatInboxContextValue {
  chats: ChatInboxItem[];
  isLoading: boolean;
  isError: boolean;
  errorMessage: string | null;
  totalUnreadCount: number;
  drainOutboxNow: () => Promise<void>;
}

const ChatInboxContext = createContext<ChatInboxContextValue | null>(null);

export function ChatInboxProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id;

  const inboxQuery = useChatsInboxQuery(userId);

  const drainOutboxNow = useCallback(async () => {
    if (!userId) return;
    await drainOfflineOutbox(userId, {
      onSent: (chatId, msg) => {
        appendMessageToCache(queryClient, chatId, msg);
        applyInboxUpdateToCache(queryClient, userId, {
          chat_id: chatId,
          last_seq: msg.seq,
          last_message_at: msg.created_at,
          last_message_preview:
            msg.message_type === 'image'
              ? msg.body
                ? `📷 Imagen: ${msg.body.slice(0, 140)}`
                : '📷 Imagen'
              : msg.body.slice(0, 160),
          sender_id: msg.sender_id,
        });
        updateParticipantCursorInInbox(queryClient, userId, {
          chat_id: chatId,
          user_id: userId,
          delivered_up_to_seq: msg.seq,
          read_up_to_seq: msg.seq,
        });
      },
    });
  }, [queryClient, userId]);

  // Auto-drain offline outbox on mount, reconnect, and tab focus
  useEffect(() => {
    if (!userId || !supabaseConfigStatus.isConfigured) return;

    void drainOutboxNow();

    const handleOnline = () => {
      void drainOutboxNow();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void drainOutboxNow();
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [userId, drainOutboxNow]);

  // Single private global inbox channel (never one channel per conversation)
  useEffect(() => {
    if (!userId || !supabaseConfigStatus.isConfigured) return;
    const currentUid = userId;

    const client = getSupabaseClient();
    let cancelled = false;
    let activeChannel: RealtimeChannel | null = null;

    async function subscribeInbox() {
      try {
        await client.realtime.setAuth();
      } catch {
        // Proceed only if session auth becomes available
      }
      if (cancelled) return;

      const channel = client
        .channel(`user_inbox:${currentUid}`, {
          config: { private: true },
        })
        .on('broadcast', { event: 'inbox_update' }, (evt) => {
          const payload = evt.payload as InboxUpdateBroadcastPayload | undefined;
          if (!payload?.chat_id) return;
          applyInboxUpdateToCache(queryClient, currentUid, payload);
        });

      activeChannel = channel;
      channel.subscribe();
    }

    void subscribeInbox();

    return () => {
      cancelled = true;
      if (activeChannel) {
        void client.removeChannel(activeChannel);
      }
    };
  }, [userId, queryClient]);

  const chats = inboxQuery.data ?? [];
  const totalUnreadCount = useMemo(() => {
    if (!userId) return 0;
    return chats.reduce((sum, chat) => sum + getChatUnreadCount(chat, userId), 0);
  }, [chats, userId]);

  const value = useMemo<ChatInboxContextValue>(
    () => ({
      chats,
      isLoading: inboxQuery.isLoading,
      isError: inboxQuery.isError,
      errorMessage:
        inboxQuery.error instanceof Error ? inboxQuery.error.message : null,
      totalUnreadCount,
      drainOutboxNow,
    }),
    [
      chats,
      inboxQuery.isLoading,
      inboxQuery.isError,
      inboxQuery.error,
      totalUnreadCount,
      drainOutboxNow,
    ],
  );

  return (
    <ChatInboxContext.Provider value={value}>{children}</ChatInboxContext.Provider>
  );
}

export function useChatInbox(): ChatInboxContextValue {
  const ctx = useContext(ChatInboxContext);
  if (!ctx) {
    throw new Error('useChatInbox debe utilizarse dentro de ChatInboxProvider.');
  }
  return ctx;
}
