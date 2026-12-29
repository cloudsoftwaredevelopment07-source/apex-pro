import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, MessageCircle, Package, Search } from 'lucide-react';
import { formatUsernameHandle, isSafeUrl } from '../../../lib/sanitize';
import {
  getChatCoverUrl,
  getChatUnreadCount,
  type ChatInboxItem,
} from '../queries';

type InboxFilter = 'all' | 'unread' | 'with_order';

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) {
    return date.toLocaleTimeString('es-NI', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) return 'Ayer';

  return date.toLocaleDateString('es-NI', {
    day: '2-digit',
    month: '2-digit',
  });
}

interface ChatInboxListProps {
  chats: ChatInboxItem[];
  currentUserId: string;
  activeChatId: string | undefined;
  isLoading: boolean;
  isError: boolean;
  errorMessage: string | null;
  onSelectChat: (chatId: string) => void;
}

export function ChatInboxList({
  chats,
  currentUserId,
  activeChatId,
  isLoading,
  isError,
  errorMessage,
  onSelectChat,
}: ChatInboxListProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<InboxFilter>('all');

  const unreadChatsCount = useMemo(
    () => chats.filter((c) => getChatUnreadCount(c, currentUserId) > 0).length,
    [chats, currentUserId],
  );

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats.filter((chat) => {
      if (filter === 'unread' && getChatUnreadCount(chat, currentUserId) === 0) {
        return false;
      }
      if (filter === 'with_order' && !chat.order_id) {
        return false;
      }
      if (!q) return true;
      const other = chat.buyer_id === currentUserId ? chat.seller : chat.buyer;
      const hay = [
        other?.username ?? '',
        other?.full_name ?? '',
        chat.product?.title ?? '',
        chat.last_message_preview ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [chats, currentUserId, filter, search]);

  return (
    <aside className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden border-r border-border-subtle bg-surface-elevated">
      <header className="shrink-0 space-y-2.5 border-b border-border-subtle px-3.5 pt-3.5 pb-3 sm:px-4">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              to="/"
              aria-label="Volver al inicio"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-text-secondary hover:text-text-primary md:hidden"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <h1 className="truncate font-display text-lg font-bold text-text-primary">
              Mensajes
            </h1>
          </div>
          <span className="shrink-0 rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-semibold text-text-muted">
            {filteredChats.length}
          </span>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar conversación o artículo..."
            aria-label="Buscar conversación"
            className="h-9 w-full min-w-0 rounded-xl border border-border-subtle bg-surface-base pr-3 pl-9 text-xs text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none"
          />
        </div>

        {/* Chips de filtro estilo WhatsApp Web */}
        <div
          role="tablist"
          aria-label="Filtrar conversaciones"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
              filter === 'all'
                ? 'bg-apex-500/20 text-apex-400'
                : 'bg-surface-muted text-text-secondary hover:text-text-primary'
            }`}
          >
            Todos
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={filter === 'unread'}
            onClick={() => setFilter('unread')}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
              filter === 'unread'
                ? 'bg-apex-500/20 text-apex-400'
                : 'bg-surface-muted text-text-secondary hover:text-text-primary'
            }`}
          >
            <span>No leídos</span>
            {unreadChatsCount > 0 && (
              <span className="font-mono text-[10px]">{unreadChatsCount}</span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={filter === 'with_order'}
            onClick={() => setFilter('with_order')}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
              filter === 'with_order'
                ? 'bg-apex-500/20 text-apex-400'
                : 'bg-surface-muted text-text-secondary hover:text-text-primary'
            }`}
          >
            <Package className="h-3 w-3" aria-hidden="true" />
            <span>Con orden</span>
          </button>
        </div>
      </header>

      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-14 text-xs text-text-secondary">
            <Loader2 className="h-5 w-5 animate-spin text-apex-500" aria-hidden="true" />
            <span>Cargando conversaciones...</span>
          </div>
        ) : isError ? (
          <div role="alert" className="p-4 text-xs text-red-300">
            {errorMessage ?? 'No se pudieron cargar tus chats.'}
          </div>
        ) : filteredChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-text-muted">
              <MessageCircle className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="font-display text-sm font-bold text-text-primary">
              {search.trim() || filter !== 'all'
                ? 'Sin coincidencias'
                : 'Aún no tienes conversaciones'}
            </p>
            <p className="text-xs text-text-secondary">
              {search.trim() || filter !== 'all'
                ? 'Prueba cambiando el filtro o buscando otro término.'
                : 'Abre cualquier publicación para chatear con el vendedor o enviar una oferta.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border-subtle/60">
            {filteredChats.map((chat) => {
              const other = chat.buyer_id === currentUserId ? chat.seller : chat.buyer;
              const otherHandle = formatUsernameHandle(other?.username) || '@usuario';
              const avatarSrc = isSafeUrl(other?.avatar_url) ? other?.avatar_url : null;
              const initial = (
                other?.full_name?.trim().charAt(0) ||
                other?.username?.trim().charAt(0) ||
                'U'
              ).toUpperCase();
              const coverThumb = getChatCoverUrl(chat.product);
              const safeCover = isSafeUrl(coverThumb) ? coverThumb : null;
              const unread = getChatUnreadCount(chat, currentUserId);
              const isActive = chat.id === activeChatId;

              return (
                <li key={chat.id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectChat(chat.id)}
                    className={`flex w-full min-w-0 items-center gap-3 px-3.5 py-3 text-left transition-colors sm:px-4 ${
                      isActive
                        ? 'bg-apex-500/12'
                        : 'hover:bg-surface-muted/70'
                    }`}
                  >
                    <div className="relative shrink-0">
                      {avatarSrc ? (
                        <img
                          src={avatarSrc}
                          alt={otherHandle}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 rounded-full border border-border-strong object-cover"
                        />
                      ) : (
                        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-apex-500/30 bg-apex-500/15 font-display text-sm font-bold text-apex-400">
                          {initial}
                        </span>
                      )}
                      {safeCover && (
                        <img
                          src={safeCover}
                          alt=""
                          className="absolute -right-1 -bottom-1 h-5 w-5 rounded-md border border-surface-elevated object-cover"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 overflow-hidden">
                      <div className="flex min-w-0 items-baseline justify-between gap-2">
                        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-text-primary">
                          {otherHandle}
                        </p>
                        <span
                          className={`shrink-0 text-[11px] tabular-nums ${
                            unread > 0
                              ? 'font-semibold text-apex-400'
                              : 'text-text-muted'
                          }`}
                        >
                          {formatRelativeTime(chat.last_message_at)}
                        </span>
                      </div>

                      <div className="flex min-w-0 items-center gap-1.5">
                        <p className="min-w-0 flex-1 truncate text-[11px] font-medium text-text-secondary">
                          {chat.product?.title || 'Artículo'}
                        </p>
                        {chat.order_id && (
                          <Package
                            className="h-3 w-3 shrink-0 text-apex-400"
                            aria-label="Con orden vinculada"
                          />
                        )}
                      </div>

                      <div className="mt-0.5 flex min-w-0 items-center justify-between gap-2">
                        <p className="min-w-0 flex-1 truncate text-xs text-text-muted">
                          {chat.last_message_preview || 'Conversación iniciada'}
                        </p>
                        {unread > 0 && (
                          <span className="flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-apex-500 px-1.5 font-mono text-[10px] font-bold text-surface-base">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
