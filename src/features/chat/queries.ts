import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { z } from 'zod';
import type {
  AdvanceChatCursorResult,
  ChatMessageRow,
  ChatOfferStatus,
  ChatParticipantRow,
  ChatRow,
  CreateChatOfferResult,
  CreateOfferCheckoutResult,
  DeliveryMode,
  GetOrCreateChatResult,
  OrderDeliveryMode,
  OrderStatus,
  ProductMediaType,
  ProductStatus,
  RespondChatOfferResult,
} from '../../lib/database.types';
import { getSupabaseClient, supabaseConfigStatus } from '../../lib/supabase';

export const CHAT_MESSAGES_PAGE_SIZE = 30;

export interface ChatPartyProfile {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  city: string;
}

export interface ChatProductSummary {
  id: string;
  slug: string;
  title: string;
  price_minor: number;
  currency_code: string;
  delivery_mode: DeliveryMode;
  status: ProductStatus;
  stock_qty: number;
  product_media: Array<{
    thumb_url: string | null;
    full_url: string;
    media_type: ProductMediaType;
    sort_order: number;
  }>;
}

export interface ChatOrderSummary {
  id: string;
  order_number: string;
  status: OrderStatus;
  delivery_mode: OrderDeliveryMode;
  total_buyer_minor: number;
  currency_code: string;
}

export interface ChatInboxItem extends ChatRow {
  buyer: ChatPartyProfile | null;
  seller: ChatPartyProfile | null;
  product: ChatProductSummary | null;
  order: ChatOrderSummary | null;
  chat_participants: ChatParticipantRow[];
}

export interface InboxUpdateBroadcastPayload {
  chat_id: string;
  last_seq: number;
  last_message_at: string;
  last_message_preview: string;
  sender_id: string;
}

export interface OfferUpdatedBroadcastPayload {
  offer_id: string;
  message_id: string | null;
  status: ChatOfferStatus;
  order_id?: string | null;
}

export interface CursorUpdatedBroadcastPayload {
  chat_id: string;
  user_id: string;
  delivered_up_to_seq: number;
  read_up_to_seq: number;
}

const CHAT_INBOX_SELECT = `
  id, product_id, buyer_id, seller_id, order_id,
  last_seq, last_message_at, last_message_preview, last_message_sender_id,
  created_at, updated_at,
  buyer:profiles!chats_buyer_id_fkey ( id, username, full_name, avatar_url, city ),
  seller:profiles!chats_seller_id_fkey ( id, username, full_name, avatar_url, city ),
  product:products!chats_product_id_fkey (
    id, slug, title, price_minor, currency_code, delivery_mode, status, stock_qty,
    product_media ( thumb_url, full_url, media_type, sort_order )
  ),
  order:orders!chats_order_id_fkey ( id, order_number, status, delivery_mode, total_buyer_minor, currency_code ),
  chat_participants ( chat_id, user_id, role, delivered_up_to_seq, read_up_to_seq, muted, joined_at, updated_at )
`;

const MESSAGE_SELECT =
  'id, chat_id, seq, sender_id, client_msg_id, message_type, body, payload, flagged_risk, created_at';

const uuidSchema = z.string().uuid('Identificador inválido.');

export function getChatUnreadCount(chat: ChatInboxItem, userId: string): number {
  const mine = chat.chat_participants.find((cp) => cp.user_id === userId);
  const readSeq = Number(mine?.read_up_to_seq ?? 0);
  const lastSeq = Number(chat.last_seq ?? 0);
  return Math.max(0, lastSeq - readSeq);
}

export function getChatCoverUrl(product: ChatProductSummary | null): string | null {
  if (!product?.product_media || product.product_media.length === 0) return null;
  const sorted = [...product.product_media].sort((a, b) => {
    const aImg = a.media_type === 'image' ? 1 : 0;
    const bImg = b.media_type === 'image' ? 1 : 0;
    if (aImg !== bImg) return bImg - aImg;
    return a.sort_order - b.sort_order;
  });
  return sorted[0]?.thumb_url ?? sorted[0]?.full_url ?? null;
}

export function useChatsInboxQuery(userId: string | undefined) {
  return useQuery<ChatInboxItem[]>({
    queryKey: ['chats-inbox', userId],
    enabled: Boolean(userId) && supabaseConfigStatus.isConfigured,
    staleTime: 20_000,
    queryFn: async () => {
      if (!userId) return [];
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('chats')
        .select(CHAT_INBOX_SELECT)
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
        .order('last_message_at', { ascending: false });

      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as ChatInboxItem[];
    },
  });
}

export function useChatMessagesInfiniteQuery(chatId: string | undefined) {
  return useInfiniteQuery<
    ChatMessageRow[],
    Error,
    InfiniteData<ChatMessageRow[], number | null>,
    readonly [string, string | undefined],
    number | null
  >({
    queryKey: ['chat-messages', chatId] as const,
    initialPageParam: null,
    enabled: Boolean(chatId) && supabaseConfigStatus.isConfigured,
    staleTime: 30_000,
    queryFn: async ({ pageParam }) => {
      if (!chatId) return [];
      const client = getSupabaseClient();
      let query = client
        .from('messages')
        .select(MESSAGE_SELECT)
        .eq('chat_id', chatId)
        .order('seq', { ascending: false })
        .limit(CHAT_MESSAGES_PAGE_SIZE);

      if (pageParam !== null) {
        query = query.lt('seq', pageParam);
      }

      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data ?? []) as ChatMessageRow[];
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.length < CHAT_MESSAGES_PAGE_SIZE) return undefined;
      const oldest = lastPage[lastPage.length - 1];
      if (!oldest) return undefined;
      const oldestSeq = Number(oldest.seq);
      return oldestSeq > 1 ? oldestSeq : undefined;
    },
  });
}

export function appendMessageToCache(
  queryClient: QueryClient,
  chatId: string,
  incoming: ChatMessageRow,
) {
  queryClient.setQueryData<InfiniteData<ChatMessageRow[], number | null>>(
    ['chat-messages', chatId],
    (prev) => {
      if (!prev) {
        return { pages: [[incoming]], pageParams: [null] };
      }

      for (const page of prev.pages) {
        if (
          page.some(
            (m) => m.id === incoming.id || m.client_msg_id === incoming.client_msg_id,
          )
        ) {
          return prev;
        }
      }

      const firstPage = prev.pages[0] ?? [];
      const nextFirst = [incoming, ...firstPage].sort(
        (a, b) => Number(b.seq) - Number(a.seq),
      );
      return {
        ...prev,
        pages: [nextFirst, ...prev.pages.slice(1)],
      };
    },
  );
}

export function updateOfferInMessageCache(
  queryClient: QueryClient,
  chatId: string,
  patch: OfferUpdatedBroadcastPayload,
) {
  queryClient.setQueryData<InfiniteData<ChatMessageRow[], number | null>>(
    ['chat-messages', chatId],
    (prev) => {
      if (!prev) return prev;
      const pages = prev.pages.map((page) =>
        page.map((msg) => {
          const matchesMsg =
            (patch.message_id && msg.id === patch.message_id) ||
            (msg.message_type === 'offer' && msg.payload.offer_id === patch.offer_id);
          if (!matchesMsg) return msg;
          return {
            ...msg,
            payload: {
              ...msg.payload,
              status: patch.status,
              ...(patch.order_id !== undefined ? { order_id: patch.order_id } : {}),
            },
          };
        }),
      );
      return { ...prev, pages };
    },
  );
}

export function updateParticipantCursorInInbox(
  queryClient: QueryClient,
  currentUserId: string,
  payload: CursorUpdatedBroadcastPayload,
) {
  queryClient.setQueryData<ChatInboxItem[]>(['chats-inbox', currentUserId], (prev) => {
    if (!prev) return prev;
    return prev.map((chat) => {
      if (chat.id !== payload.chat_id) return chat;
      return {
        ...chat,
        chat_participants: chat.chat_participants.map((cp) => {
          if (cp.user_id !== payload.user_id) return cp;
          return {
            ...cp,
            delivered_up_to_seq: Math.max(
              Number(cp.delivered_up_to_seq),
              Number(payload.delivered_up_to_seq),
            ),
            read_up_to_seq: Math.max(
              Number(cp.read_up_to_seq),
              Number(payload.read_up_to_seq),
            ),
          };
        }),
      };
    });
  });
}

export function applyInboxUpdateToCache(
  queryClient: QueryClient,
  currentUserId: string,
  payload: InboxUpdateBroadcastPayload,
) {
  let found = false;
  queryClient.setQueryData<ChatInboxItem[]>(['chats-inbox', currentUserId], (prev) => {
    if (!prev) return prev;
    const updated = prev.map((chat) => {
      if (chat.id !== payload.chat_id) return chat;
      found = true;
      const nextSeq = Math.max(Number(chat.last_seq), Number(payload.last_seq));
      return {
        ...chat,
        last_seq: nextSeq,
        last_message_at: payload.last_message_at,
        last_message_preview: payload.last_message_preview,
        last_message_sender_id: payload.sender_id,
      };
    });
    if (!found) return prev;
    return [...updated].sort((a, b) =>
      b.last_message_at.localeCompare(a.last_message_at),
    );
  });

  if (!found) {
    void queryClient.invalidateQueries({ queryKey: ['chats-inbox', currentUserId] });
  }
}

export function useGetOrCreateChatMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    GetOrCreateChatResult,
    Error,
    { productId: string | null; orderId?: string | null }
  >({
    mutationFn: async ({ productId, orderId = null }) => {
      if (productId !== null && !uuidSchema.safeParse(productId).success) {
        throw new Error('Producto inválido.');
      }
      if (orderId !== null && !uuidSchema.safeParse(orderId).success) {
        throw new Error('Orden inválida.');
      }

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('get_or_create_chat_atomic', {
        p_product_id: productId,
        p_order_id: orderId,
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo abrir la conversación.');
      return data as GetOrCreateChatResult;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['chats-inbox'] });
    },
  });
}

export function useAdvanceChatCursorMutation(currentUserId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<
    AdvanceChatCursorResult,
    Error,
    { chatId: string; deliveredSeq?: number; readSeq?: number }
  >({
    mutationFn: async ({ chatId, deliveredSeq, readSeq }) => {
      const client = getSupabaseClient();
      const { data, error } = await client.rpc('advance_chat_cursor_atomic', {
        p_chat_id: chatId,
        p_delivered_seq: deliveredSeq ?? null,
        p_read_seq: readSeq ?? null,
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo actualizar el cursor.');
      return data as AdvanceChatCursorResult;
    },
    onSuccess: (result) => {
      if (!currentUserId) return;
      updateParticipantCursorInInbox(queryClient, currentUserId, {
        chat_id: result.chat_id,
        user_id: currentUserId,
        delivered_up_to_seq: result.delivered_up_to_seq,
        read_up_to_seq: result.read_up_to_seq,
      });
    },
  });
}

export function useCreateChatOfferMutation(currentUserId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<
    CreateChatOfferResult,
    Error,
    { chatId: string; amountMinor: number }
  >({
    mutationFn: async ({ chatId, amountMinor }) => {
      const parsedChat = uuidSchema.safeParse(chatId);
      if (!parsedChat.success) throw new Error('Conversación inválida.');
      const safeMinor = Math.trunc(amountMinor);
      if (!Number.isSafeInteger(safeMinor) || safeMinor < 100) {
        throw new Error('La oferta debe ser un importe válido en USD.');
      }

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('create_chat_offer_atomic', {
        p_chat_id: parsedChat.data,
        p_client_msg_id: crypto.randomUUID(),
        p_amount_minor: safeMinor,
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo enviar la oferta.');
      return data as CreateChatOfferResult;
    },
    onSuccess: (result, vars) => {
      appendMessageToCache(queryClient, vars.chatId, result.message);
      if (currentUserId) {
        applyInboxUpdateToCache(queryClient, currentUserId, {
          chat_id: vars.chatId,
          last_seq: result.message.seq,
          last_message_at: result.message.created_at,
          last_message_preview: result.message.body,
          sender_id: currentUserId,
        });
        updateParticipantCursorInInbox(queryClient, currentUserId, {
          chat_id: vars.chatId,
          user_id: currentUserId,
          delivered_up_to_seq: result.message.seq,
          read_up_to_seq: result.message.seq,
        });
      }
    },
  });
}

export function useRespondChatOfferMutation(currentUserId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<
    RespondChatOfferResult,
    Error,
    {
      chatId: string;
      offerId: string;
      action: 'accept' | 'reject' | 'counter';
      counterAmountMinor?: number;
      messageId?: string | null;
    }
  >({
    mutationFn: async ({ offerId, action, counterAmountMinor }) => {
      const parsedOffer = uuidSchema.safeParse(offerId);
      if (!parsedOffer.success) throw new Error('Oferta inválida.');

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('respond_chat_offer_atomic', {
        p_offer_id: parsedOffer.data,
        p_action: action,
        p_counter_amount_minor:
          action === 'counter' && counterAmountMinor !== undefined
            ? Math.trunc(counterAmountMinor)
            : null,
        p_client_msg_id: crypto.randomUUID(),
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo responder la oferta.');
      return data as RespondChatOfferResult;
    },
    onSuccess: (result, vars) => {
      updateOfferInMessageCache(queryClient, vars.chatId, {
        offer_id: result.offer_id,
        message_id: vars.messageId ?? null,
        status: result.status,
      });
      appendMessageToCache(queryClient, vars.chatId, result.message);
      if (currentUserId) {
        applyInboxUpdateToCache(queryClient, currentUserId, {
          chat_id: vars.chatId,
          last_seq: result.message.seq,
          last_message_at: result.message.created_at,
          last_message_preview: result.message.body,
          sender_id: currentUserId,
        });
      }
    },
  });
}

export function useCreateOfferCheckoutMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    CreateOfferCheckoutResult,
    Error,
    { chatId: string; offerId: string; deliveryMode: OrderDeliveryMode; messageId?: string | null }
  >({
    mutationFn: async ({ offerId, deliveryMode }) => {
      const parsedOffer = uuidSchema.safeParse(offerId);
      if (!parsedOffer.success) throw new Error('Oferta inválida.');

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('create_offer_checkout_atomic', {
        p_offer_id: parsedOffer.data,
        p_delivery_mode: deliveryMode,
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo crear la orden negociada.');
      return data as CreateOfferCheckoutResult;
    },
    onSuccess: (result, vars) => {
      updateOfferInMessageCache(queryClient, vars.chatId, {
        offer_id: vars.offerId,
        message_id: vars.messageId ?? null,
        status: 'converted',
        order_id: result.order_id,
      });
      void queryClient.invalidateQueries({ queryKey: ['chat-messages', vars.chatId] });
      void queryClient.invalidateQueries({ queryKey: ['chats-inbox'] });
      void queryClient.invalidateQueries({ queryKey: ['my-purchases'] });
      void queryClient.invalidateQueries({ queryKey: ['search-products'] });
      void queryClient.invalidateQueries({ queryKey: ['active-products'] });
    },
  });
}
