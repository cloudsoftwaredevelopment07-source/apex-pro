import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { ChatMessageRow } from '../../../lib/database.types';
import { getSupabaseClient, supabaseConfigStatus } from '../../../lib/supabase';
import {
  appendMessageToCache,
  applyInboxUpdateToCache,
  updateOfferInMessageCache,
  updateParticipantCursorInInbox,
  type CursorUpdatedBroadcastPayload,
  type OfferUpdatedBroadcastPayload,
} from '../queries';

interface UseChatRealtimeOptions {
  chatId: string | undefined;
  userId: string | undefined;
  otherUserId: string | undefined;
  onIncomingMessage?: (message: ChatMessageRow) => void;
}

const TYPING_THROTTLE_MS = 3000;
const TYPING_EXPIRE_MS = 4000;

export function useChatRealtime({
  chatId,
  userId,
  otherUserId,
  onIncomingMessage,
}: UseChatRealtimeOptions) {
  const queryClient = useQueryClient();
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastTypingEmitRef = useRef<number>(0);
  const typingExpireTimerRef = useRef<number | null>(null);
  const onIncomingRef = useRef(onIncomingMessage);
  onIncomingRef.current = onIncomingMessage;

  const [otherIsOnline, setOtherIsOnline] = useState(false);
  const [otherIsTyping, setOtherIsTyping] = useState(false);

  useEffect(() => {
    setOtherIsOnline(false);
    setOtherIsTyping(false);

    if (!chatId || !userId || !supabaseConfigStatus.isConfigured) {
      return;
    }

    const activeChatId = chatId;
    const currentUid = userId;
    const client = getSupabaseClient();
    let cancelled = false;
    let subscribed = false;

    const syncPresence = (channel: RealtimeChannel) => {
      if (!otherUserId) {
        setOtherIsOnline(false);
        return;
      }
      const state = channel.presenceState<Record<string, unknown>>();
      const isPresent = Object.keys(state).includes(otherUserId);
      setOtherIsOnline(isPresent);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && subscribed && channelRef.current) {
        void channelRef.current.track({
          user_id: currentUid,
          online_at: new Date().toISOString(),
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    async function connect() {
      try {
        await client.realtime.setAuth();
      } catch {
        // Ignore; subscribe will handle auth state
      }
      if (cancelled) return;

      const channel = client
        .channel(`chat:${activeChatId}`, {
          config: {
            private: true,
            presence: { key: currentUid },
          },
        })
        .on('broadcast', { event: 'new_message' }, (evt) => {
          const msg = evt.payload as ChatMessageRow | undefined;
          if (!msg?.id) return;
          appendMessageToCache(queryClient, activeChatId, msg);
          applyInboxUpdateToCache(queryClient, currentUid, {
            chat_id: activeChatId,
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
          if (msg.sender_id !== currentUid) {
            setOtherIsTyping(false);
            onIncomingRef.current?.(msg);
          }
        })
        .on('broadcast', { event: 'offer_updated' }, (evt) => {
          const payload = evt.payload as OfferUpdatedBroadcastPayload | undefined;
          if (!payload?.offer_id) return;
          updateOfferInMessageCache(queryClient, activeChatId, payload);
          if (payload.status === 'converted') {
            void queryClient.invalidateQueries({ queryKey: ['chats-inbox', currentUid] });
            void queryClient.invalidateQueries({ queryKey: ['my-purchases'] });
            void queryClient.invalidateQueries({ queryKey: ['my-sales'] });
          }
        })
        .on('broadcast', { event: 'cursor_updated' }, (evt) => {
          const payload = evt.payload as CursorUpdatedBroadcastPayload | undefined;
          if (!payload?.chat_id || !payload?.user_id) return;
          updateParticipantCursorInInbox(queryClient, currentUid, payload);
        })
        .on('broadcast', { event: 'typing' }, (evt) => {
          const payload = evt.payload as { user_id?: string } | undefined;
          if (!payload?.user_id || payload.user_id === currentUid) return;
          setOtherIsTyping(true);
          if (typingExpireTimerRef.current !== null) {
            window.clearTimeout(typingExpireTimerRef.current);
          }
          typingExpireTimerRef.current = window.setTimeout(() => {
            setOtherIsTyping(false);
            typingExpireTimerRef.current = null;
          }, TYPING_EXPIRE_MS);
        })
        .on('presence', { event: 'sync' }, () => syncPresence(channel))
        .on('presence', { event: 'join' }, () => syncPresence(channel))
        .on('presence', { event: 'leave' }, () => syncPresence(channel));

      channelRef.current = channel;
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED' && !cancelled) {
          subscribed = true;
          void channel.track({
            user_id: currentUid,
            online_at: new Date().toISOString(),
          });
        }
      });
    }

    void connect();

    return () => {
      cancelled = true;
      subscribed = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (typingExpireTimerRef.current !== null) {
        window.clearTimeout(typingExpireTimerRef.current);
        typingExpireTimerRef.current = null;
      }
      if (channelRef.current) {
        void client.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [chatId, userId, otherUserId, queryClient]);

  const notifyTyping = useCallback(() => {
    if (!channelRef.current || !userId) return;
    const now = Date.now();
    if (now - lastTypingEmitRef.current < TYPING_THROTTLE_MS) return;
    lastTypingEmitRef.current = now;
    void channelRef.current.send({
      type: 'broadcast',
      event: 'typing',
      payload: { user_id: userId },
    });
  }, [userId]);

  return {
    otherIsOnline,
    otherIsTyping,
    notifyTyping,
  };
}
