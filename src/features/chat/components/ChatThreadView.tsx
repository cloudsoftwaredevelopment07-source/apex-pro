import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  Loader2,
  Package,
  RefreshCw,
  ShieldCheck,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  ChatImagePayload,
  ChatMessageRow,
  ChatOfferPayload,
} from '../../../lib/database.types';
import { formatMinorCurrency } from '../../../lib/money';
import { formatUsernameHandle, isSafeUrl } from '../../../lib/sanitize';
import { ORDER_STATUS_META } from '../../orders/queries';
import { useChatInbox } from '../ChatInboxProvider';
import { useChatRealtime } from '../hooks/useChatRealtime';
import {
  getChatCoverUrl,
  useAdvanceChatCursorMutation,
  useChatMessagesInfiniteQuery,
  useCreateChatOfferMutation,
  type ChatInboxItem,
} from '../queries';
import {
  enqueueOutboxMessage,
  getOutboxMessagesByChat,
  removeOutboxMessage,
  subscribeOutboxChanges,
  updateOutboxRecord,
  type OutboxMessageRecord,
} from '../services/offlineOutbox';
import { FIXED_SAFETY_BANNER } from '../services/safetyShield';
import { ChatComposer } from './ChatComposer';
import { ChatImageBubble } from './ChatImageBubble';
import { MakeOfferModal } from './MakeOfferModal';
import { OfferBubble } from './OfferBubble';

type TimelineItem =
  | { kind: 'confirmed'; key: string; createdAt: string; senderId: string; msg: ChatMessageRow }
  | { kind: 'outbox'; key: string; createdAt: string; senderId: string; rec: OutboxMessageRecord };

interface DayBucket {
  dayKey: string;
  label: string;
  items: TimelineItem[]; // chronological oldest -> newest inside the day
}

const THREE_MIN_MS = 3 * 60_000;

function formatDayLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (isSameDay(date, now)) return 'Hoy';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(date, yesterday)) return 'Ayer';

  return date.toLocaleDateString('es-NI', {
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

function getDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'unknown';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatHour(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('es-NI', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface ChatThreadViewProps {
  chat: ChatInboxItem;
  currentUserId: string;
}

export function ChatThreadView({ chat, currentUserId }: ChatThreadViewProps) {
  const { drainOutboxNow } = useChatInbox();
  const messagesQuery = useChatMessagesInfiniteQuery(chat.id);
  const advanceCursorMutation = useAdvanceChatCursorMutation(currentUserId);
  const createOfferMutation = useCreateChatOfferMutation(currentUserId);

  const [outboxItems, setOutboxItems] = useState<OutboxMessageRecord[]>([]);
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [scrolledUpCount, setScrolledUpCount] = useState(0);
  const [isScrolledUp, setIsScrolledUp] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const topSentinelRef = useRef<HTMLDivElement | null>(null);
  const lastReportedReadSeqRef = useRef<number>(0);

  const other = chat.buyer_id === currentUserId ? chat.seller : chat.buyer;
  const otherUserId = other?.id ?? (chat.buyer_id === currentUserId ? chat.seller_id : chat.buyer_id);
  const otherHandle = formatUsernameHandle(other?.username) || '@usuario';
  const otherAvatar = isSafeUrl(other?.avatar_url) ? other?.avatar_url : null;
  const otherInitial = (
    other?.full_name?.trim().charAt(0) ||
    other?.username?.trim().charAt(0) ||
    'U'
  ).toUpperCase();

  const otherParticipant = chat.chat_participants.find((cp) => cp.user_id === otherUserId);
  const myParticipant = chat.chat_participants.find((cp) => cp.user_id === currentUserId);
  const otherDeliveredSeq = Number(otherParticipant?.delivered_up_to_seq ?? 0);
  const otherReadSeq = Number(otherParticipant?.read_up_to_seq ?? 0);

  const product = chat.product;
  const coverUrl = isSafeUrl(getChatCoverUrl(product)) ? getChatCoverUrl(product) : null;
  const canMakeOffer =
    Boolean(product) && product?.status === 'active' && (product?.stock_qty ?? 0) > 0;

  // Load IndexedDB outbox records for this chat
  const refreshOutbox = useCallback(async () => {
    const records = await getOutboxMessagesByChat(chat.id);
    setOutboxItems(records);
  }, [chat.id]);

  useEffect(() => {
    void refreshOutbox();
    const unsub = subscribeOutboxChanges(() => {
      void refreshOutbox();
    });
    return unsub;
  }, [refreshOutbox]);

  // Reset scroll state when switching chats
  useEffect(() => {
    setScrolledUpCount(0);
    setIsScrolledUp(false);
    lastReportedReadSeqRef.current = Number(myParticipant?.read_up_to_seq ?? 0);
  }, [chat.id, myParticipant?.read_up_to_seq]);

  const markReadIfVisible = useCallback(
    (targetSeq: number) => {
      if (targetSeq <= 0) return;
      if (document.visibilityState !== 'visible') return;
      if (targetSeq <= lastReportedReadSeqRef.current) return;
      lastReportedReadSeqRef.current = targetSeq;
      advanceCursorMutation.mutate({
        chatId: chat.id,
        deliveredSeq: targetSeq,
        readSeq: targetSeq,
      });
    },
    [advanceCursorMutation, chat.id],
  );

  const handleIncomingMessage = useCallback(
    (msg: ChatMessageRow) => {
      const scroller = scrollContainerRef.current;
      const farFromBottom = scroller ? Math.abs(scroller.scrollTop) > 150 : false;
      if (farFromBottom) {
        setScrolledUpCount((prev) => prev + 1);
        advanceCursorMutation.mutate({
          chatId: chat.id,
          deliveredSeq: Number(msg.seq),
        });
      } else {
        markReadIfVisible(Number(msg.seq));
      }
    },
    [advanceCursorMutation, chat.id, markReadIfVisible],
  );

  const { otherIsOnline, otherIsTyping, notifyTyping } = useChatRealtime({
    chatId: chat.id,
    userId: currentUserId,
    otherUserId,
    onIncomingMessage: handleIncomingMessage,
  });

  // Mark latest seq read when opening chat or returning to visible tab
  const confirmedMessages = useMemo(
    () => messagesQuery.data?.pages.flat() ?? [],
    [messagesQuery.data?.pages],
  );
  const newestConfirmedSeq = useMemo(() => {
    let maxSeq = Number(chat.last_seq ?? 0);
    for (const m of confirmedMessages) {
      const s = Number(m.seq);
      if (s > maxSeq) maxSeq = s;
    }
    return maxSeq;
  }, [chat.last_seq, confirmedMessages]);

  useEffect(() => {
    if (newestConfirmedSeq > 0 && !isScrolledUp) {
      markReadIfVisible(newestConfirmedSeq);
    }

    const onFocusOrVisibility = () => {
      if (document.visibilityState === 'visible' && !isScrolledUp) {
        markReadIfVisible(newestConfirmedSeq);
      }
    };

    window.addEventListener('focus', onFocusOrVisibility);
    document.addEventListener('visibilitychange', onFocusOrVisibility);
    return () => {
      window.removeEventListener('focus', onFocusOrVisibility);
      document.removeEventListener('visibilitychange', onFocusOrVisibility);
    };
  }, [newestConfirmedSeq, isScrolledUp, markReadIfVisible]);

  // Historical upward pagination (30 messages per page) via IntersectionObserver
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = messagesQuery;
  useEffect(() => {
    const sentinel = topSentinelRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel || !root || !hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { root, threshold: 0.1 },
    );
    observer.observe(sentinel);
    return () => {
      observer.disconnect();
    };
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, confirmedMessages.length]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const far = Math.abs(el.scrollTop) > 150;
    setIsScrolledUp(far);
    if (!far) {
      setScrolledUpCount(0);
      markReadIfVisible(newestConfirmedSeq);
    }
  };

  const scrollToBottom = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: 0, behavior: 'smooth' });
    setScrolledUpCount(0);
    setIsScrolledUp(false);
    markReadIfVisible(newestConfirmedSeq);
  };

  // Merge confirmed messages + optimistic outbox records, deduplicating by client_msg_id
  const dayBucketsDesc = useMemo<DayBucket[]>(() => {
    const confirmedClientIds = new Set(confirmedMessages.map((m) => m.client_msg_id));
    const combined: TimelineItem[] = confirmedMessages.map((msg) => ({
      kind: 'confirmed',
      key: msg.id,
      createdAt: msg.created_at,
      senderId: msg.sender_id,
      msg,
    }));

    for (const rec of outboxItems) {
      if (!confirmedClientIds.has(rec.clientMsgId)) {
        combined.push({
          kind: 'outbox',
          key: `outbox-${rec.clientMsgId}`,
          createdAt: rec.createdAt,
          senderId: rec.senderId,
          rec,
        });
      }
    }

    // Sort newest -> oldest for day bucket ordering inside column-reverse
    combined.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const buckets: DayBucket[] = [];
    const bucketMap = new Map<string, DayBucket>();
    for (const item of combined) {
      const dk = getDayKey(item.createdAt);
      let bucket = bucketMap.get(dk);
      if (!bucket) {
        bucket = {
          dayKey: dk,
          label: formatDayLabel(item.createdAt),
          items: [],
        };
        bucketMap.set(dk, bucket);
        buckets.push(bucket);
      }
      bucket.items.push(item);
    }

    // Inside each day bucket, sort oldest -> newest for top-to-bottom reading
    for (const bucket of buckets) {
      bucket.items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }

    return buckets;
  }, [confirmedMessages, outboxItems]);

  async function handleSendText(body: string) {
    await enqueueOutboxMessage({
      clientMsgId: crypto.randomUUID(),
      chatId: chat.id,
      senderId: currentUserId,
      messageType: 'text',
      body,
      payload: {},
      createdAt: new Date().toISOString(),
      status: 'queued',
    });
    scrollToBottom();
    void drainOutboxNow();
  }

  async function handleSendImage(
    blob: Blob,
    ext: 'webp' | 'jpg',
    width: number,
    height: number,
    sizeBytes: number,
    caption: string,
  ) {
    await enqueueOutboxMessage({
      clientMsgId: crypto.randomUUID(),
      chatId: chat.id,
      senderId: currentUserId,
      messageType: 'image',
      body: caption,
      payload: { width, height, size_bytes: sizeBytes },
      imageBlob: blob,
      imageExt: ext,
      createdAt: new Date().toISOString(),
      status: 'queued',
    });
    scrollToBottom();
    void drainOutboxNow();
  }

  async function handleRetryOutbox(clientMsgId: string) {
    await updateOutboxRecord(clientMsgId, {
      status: 'queued',
      lastError: undefined,
    });
    void drainOutboxNow();
  }

  async function handleDiscardOutbox(clientMsgId: string) {
    await removeOutboxMessage(clientMsgId);
  }

  function renderChecks(seq: number) {
    if (seq <= otherReadSeq) {
      return <CheckCheck className="h-3.5 w-3.5 text-[#53D8FB]" aria-label="Leído" />;
    }
    if (seq <= otherDeliveredSeq) {
      return (
        <CheckCheck
          className="h-3.5 w-3.5 text-white/75"
          aria-label="Entregado"
        />
      );
    }
    return <Check className="h-3.5 w-3.5 text-white/75" aria-label="Enviado" />;
  }

  return (
    <section className="relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-[#0B1116]">
      {/* Thread Header */}
      <header className="flex shrink-0 items-center justify-between gap-2.5 border-b border-white/[0.06] bg-surface-elevated px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to="/chats"
            aria-label="Volver a conversaciones"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-surface-muted text-text-secondary hover:text-text-primary md:hidden"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>

          <div className="relative shrink-0">
            {otherAvatar ? (
              <img
                src={otherAvatar}
                alt={otherHandle}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-full border border-border-strong object-cover"
              />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-apex-500/30 bg-apex-500/15 font-display text-sm font-bold text-apex-400">
                {otherInitial}
              </span>
            )}
            {otherIsOnline && (
              <span
                aria-label="En línea"
                className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-surface-elevated bg-apex-400"
              />
            )}
          </div>

          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold text-text-primary">
              {otherHandle}
            </p>
            <p className="truncate text-[11px] font-medium">
              {otherIsTyping ? (
                <span className="text-apex-400">Escribiendo...</span>
              ) : otherIsOnline ? (
                <span className="text-apex-400">En línea</span>
              ) : (
                <span className="text-text-muted">Desconectado</span>
              )}
            </p>
          </div>
        </div>
      </header>

      {/* Ultra-compact Sticky Product / Order Banner */}
      {product && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-[#141C23] px-3 py-2 sm:px-4">
          <Link
            to={`/p/${product.slug}`}
            className="flex min-w-0 flex-1 items-center gap-2 hover:opacity-90"
          >
            {coverUrl ? (
              <img
                src={coverUrl}
                alt={product.title}
                className="h-9 w-9 shrink-0 rounded-lg border border-white/10 object-cover"
              />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-text-muted">
                <Package className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-text-primary">
                {product.title}
              </p>
              <p className="truncate font-mono text-[11px] font-bold text-apex-400">
                {formatMinorCurrency(product.price_minor, product.currency_code)}
              </p>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            {chat.order && (
              <Link
                to="/pedidos"
                title={ORDER_STATUS_META[chat.order.status]?.label ?? chat.order.order_number}
                className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-semibold sm:text-[11px] ${
                  ORDER_STATUS_META[chat.order.status]?.badgeClass ??
                  'border-border-strong bg-surface-muted text-text-secondary'
                }`}
              >
                <Package className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{chat.order.order_number}</span>
                <span className="sm:hidden">Orden</span>
              </Link>
            )}

            {canMakeOffer && (
              <button
                type="button"
                onClick={() => setOfferModalOpen(true)}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-apex-500/40 bg-apex-500/15 px-2.5 text-[11px] font-semibold text-apex-400 transition-colors hover:bg-apex-500/25 sm:h-8 sm:px-3 sm:text-xs"
              >
                <Tag className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Hacer oferta</span>
                <span className="sm:hidden">Ofertar</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Scrollable Messages Area (column-reverse) */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        role="log"
        aria-live="polite"
        className="chat-messages relative flex-1 px-2.5 py-2.5 sm:px-5"
      >
        {messagesQuery.isLoading ? (
          <div className="flex h-full items-center justify-center gap-2 text-xs text-text-secondary">
            <Loader2 className="h-5 w-5 animate-spin text-apex-500" aria-hidden="true" />
            <span>Cargando mensajes...</span>
          </div>
        ) : messagesQuery.isError ? (
          <div
            role="alert"
            className="mx-auto my-8 max-w-sm rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-center text-xs text-red-200"
          >
            {messagesQuery.error.message}
          </div>
        ) : (
          <>
            {dayBucketsDesc.length === 0 ? (
              <div className="mx-auto my-auto max-w-xs rounded-2xl border border-white/[0.08] bg-[#18222B]/90 p-5 text-center text-xs text-text-secondary shadow-sm">
                Envía un mensaje o haz una oferta para negociar de forma segura dentro de
                APEX Pro.
              </div>
            ) : (
              dayBucketsDesc.map((bucket) => (
                <div key={bucket.dayKey} className="chat-day-group">
                  <div className="chat-date-row">
                    <span className="rounded-full border border-white/[0.08] bg-[#18222B]/95 px-3 py-1 text-[11px] font-medium text-text-secondary shadow-sm backdrop-blur-sm">
                      {bucket.label}
                    </span>
                  </div>

                  {bucket.items.map((item, idx) => {
                    const prev = idx > 0 ? bucket.items[idx - 1] : null;
                    const isSystem =
                      item.kind === 'confirmed' && item.msg.message_type === 'system_event';

                    if (isSystem) {
                      return (
                        <div key={item.key} className="my-2 flex w-full justify-center px-2">
                          <span className="rounded-full border border-white/[0.08] bg-[#18222B]/90 px-3.5 py-1 text-center text-[11px] font-medium text-text-secondary">
                            {item.msg.body}
                          </span>
                        </div>
                      );
                    }

                    const isMine = item.senderId === currentUserId;
                    const prevIsSystem =
                      prev?.kind === 'confirmed' && prev.msg.message_type === 'system_event';
                    const isGrouped =
                      Boolean(prev) &&
                      !prevIsSystem &&
                      prev!.senderId === item.senderId &&
                      Math.abs(
                        Date.parse(item.createdAt) - Date.parse(prev!.createdAt),
                      ) < THREE_MIN_MS;
                    const isFirstInBurst = !isGrouped;

                    if (item.kind === 'outbox') {
                      const rec = item.rec;
                      const isImageOnly = rec.messageType === 'image' && !rec.body;
                      const outboxMeta = (
                        <>
                          <span>{formatHour(rec.createdAt)}</span>
                          {rec.status === 'failed' ? (
                            <AlertCircle
                              className="h-3 w-3 text-red-300"
                              aria-label="Error al enviar"
                            />
                          ) : (
                            <Clock
                              className="h-3 w-3 text-white/75"
                              aria-label="En cola"
                            />
                          )}
                        </>
                      );

                      return (
                        <div
                          key={item.key}
                          data-grouped={isGrouped}
                          className="chat-msg-row justify-end pr-1"
                        >
                          <div className="chat-bubble-wrap space-y-1">
                            <div
                              data-first={isFirstInBurst}
                              className={`chat-bubble-own relative rounded-2xl border border-[#00A86B]/30 bg-[#005C4B]/85 text-sm text-white shadow-sm ${
                                isImageOnly ? 'p-1.5' : 'px-3 py-2'
                              }`}
                            >
                              {rec.messageType === 'image' && (
                                <div className={rec.body ? 'mb-1.5' : ''}>
                                  <ChatImageBubble
                                    localBlob={rec.imageBlob}
                                    storagePath={rec.payload.storage_path as string | undefined}
                                    alt={rec.body || 'Imagen adjunta'}
                                    metaOverlay={isImageOnly ? outboxMeta : undefined}
                                  />
                                </div>
                              )}
                              {rec.body && (
                                <p className="chat-bubble-text">{rec.body}</p>
                              )}
                              {!isImageOnly && (
                                <>
                                  <span className="chat-bubble-meta text-white/75">
                                    {outboxMeta}
                                  </span>
                                  <div className="clear-both" />
                                </>
                              )}
                            </div>

                            {rec.status === 'failed' && (
                              <div className="flex items-center justify-end gap-2 text-[11px] text-red-300">
                                <span className="truncate">
                                  {rec.lastError ?? 'Error de envío'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleRetryOutbox(rec.clientMsgId)}
                                  className="inline-flex items-center gap-0.5 font-semibold text-apex-400 hover:underline"
                                >
                                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                                  Reintentar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDiscardOutbox(rec.clientMsgId)}
                                  aria-label="Descartar mensaje"
                                  className="text-text-muted hover:text-red-300"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }

                    const msg = item.msg;
                    if (msg.message_type === 'offer') {
                      const offerPayload = msg.payload as unknown as ChatOfferPayload;
                      return (
                        <div
                          key={item.key}
                          data-grouped={isGrouped}
                          className={`chat-msg-row ${isMine ? 'justify-end pr-1' : 'justify-start pl-1'}`}
                        >
                          <div className="chat-bubble-wrap">
                            <OfferBubble
                              chatId={chat.id}
                              messageId={msg.id}
                              currentUserId={currentUserId}
                              buyerId={chat.buyer_id}
                              productId={chat.product_id}
                              productTitle={product?.title ?? 'Artículo'}
                              productDeliveryMode={product?.delivery_mode ?? 'both'}
                              payload={offerPayload}
                            />
                            <div
                              className={`mt-1 flex items-center gap-1 text-[10px] text-text-muted ${
                                isMine ? 'justify-end' : 'justify-start'
                              }`}
                            >
                              <span>{formatHour(msg.created_at)}</span>
                              {isMine && renderChecks(Number(msg.seq))}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    const imgPayload = msg.payload as ChatImagePayload;
                    const isImageOnly = msg.message_type === 'image' && !msg.body && !msg.flagged_risk;
                    const msgMeta = (
                      <>
                        <span>{formatHour(msg.created_at)}</span>
                        {isMine && renderChecks(Number(msg.seq))}
                      </>
                    );

                    return (
                      <div
                        key={item.key}
                        data-grouped={isGrouped}
                        className={`chat-msg-row ${isMine ? 'justify-end pr-1' : 'justify-start pl-1'}`}
                      >
                        <div
                          data-first={isFirstInBurst}
                          className={`chat-bubble-wrap relative rounded-2xl text-sm shadow-sm ${
                            isImageOnly ? 'p-1.5' : 'px-3 py-2'
                          } ${
                            isMine
                              ? 'chat-bubble-own border border-[#00A86B]/30 bg-[#005C4B] text-white'
                              : 'chat-bubble-other border border-white/[0.08] bg-[#1A232B] text-text-primary'
                          }`}
                        >
                          {msg.message_type === 'image' && (
                            <div className={msg.body || msg.flagged_risk ? 'mb-1.5' : ''}>
                              <ChatImageBubble
                                storagePath={imgPayload.storage_path}
                                alt={msg.body || 'Imagen del chat'}
                                metaOverlay={isImageOnly ? msgMeta : undefined}
                              />
                            </div>
                          )}

                          {msg.body && <p className="chat-bubble-text">{msg.body}</p>}

                          {msg.flagged_risk && (
                            <p className="mt-1 inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                              <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                              Revisa enlaces o datos externos con precaución.
                            </p>
                          )}

                          {!isImageOnly && (
                            <>
                              <span
                                className={`chat-bubble-meta ${
                                  isMine ? 'text-white/75' : 'text-text-muted'
                                }`}
                              >
                                {msgMeta}
                              </span>
                              <div className="clear-both" />
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))
            )}

            {/* Píldora de seguridad movida dentro del área desplazable (inicio visual del hilo) */}
            <div className="my-3 flex w-full shrink-0 justify-center px-2">
              <div className="inline-flex max-w-md items-center gap-2 rounded-xl border border-apex-500/20 bg-[#18222B]/90 px-3.5 py-2 text-center text-[11px] leading-snug text-emerald-100/85 shadow-sm">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-apex-400" aria-hidden="true" />
                <span>{FIXED_SAFETY_BANNER}</span>
              </div>
            </div>

            {/* Upward pagination sentinel (visually at the top due to column-reverse) */}
            <div ref={topSentinelRef} className="flex min-h-[28px] shrink-0 items-center justify-center">
              {isFetchingNextPage && (
                <Loader2
                  className="h-4 w-4 animate-spin text-apex-400"
                  aria-label="Cargando historial"
                />
              )}
            </div>
          </>
        )}
      </div>

      {/* Floating Scroll-to-Bottom Button */}
      {isScrolledUp && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Ir al último mensaje"
          className="absolute right-4 bottom-20 z-20 inline-flex h-10 items-center gap-1.5 rounded-full border border-border-strong bg-surface-elevated px-3 text-xs font-semibold text-text-primary shadow-lg hover:bg-surface-hover"
        >
          <ArrowDown className="h-4 w-4 text-apex-400" aria-hidden="true" />
          {scrolledUpCount > 0 && (
            <span className="rounded-full bg-apex-500 px-1.5 font-mono text-[10px] font-bold text-surface-base">
              {scrolledUpCount}
            </span>
          )}
        </button>
      )}

      {/* Composer */}
      <ChatComposer
        onSendText={handleSendText}
        onSendImage={handleSendImage}
        onTyping={notifyTyping}
      />

      {product && (
        <MakeOfferModal
          isOpen={offerModalOpen}
          mode="offer"
          productId={product.id}
          productTitle={product.title}
          originalPriceMinor={product.price_minor}
          currencyCode={product.currency_code}
          isSubmitting={createOfferMutation.isPending}
          onSubmit={async (amountMinor) => {
            await createOfferMutation.mutateAsync({
              chatId: chat.id,
              amountMinor,
            });
            scrollToBottom();
          }}
          onClose={() => setOfferModalOpen(false)}
        />
      )}
    </section>
  );
}
