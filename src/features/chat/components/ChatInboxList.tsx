import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, MessageCircle, Search } from 'lucide-react';
import { formatUsernameHandle, isSafeUrl } from '../../../lib/sanitize';
import {
  getChatCoverUrl,
  getChatUnreadCount,
  type ChatInboxItem,
} from '../queries';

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

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((chat) => {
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
  }, [chats, currentUserId, search]);

  return (
    <aside className="flex h-full flex-col border-r border-border-subtle bg-surface-elevated">
      <header className="shrink-0 space-y-3 border-b border-border-subtle px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link
              to="/"
              aria-label="Volver al inicio"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-text-secondary hover:text-text-primary lg:hidden"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <h1 className="font-display text-lg font-bold text-text-primary">
              Mensajes
            </h1>
          </div>
          <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-semibold text-text-muted">
            {chats.length}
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
            className="h-9 w-full rounded-xl border border-border-subtle bg-surface-base pr-3 pl-9 text-xs text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none"
          />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto pb-20 lg:pb-2">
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
              {search.trim()
                ? 'Sin coincidencias'
                : 'Aún no tienes conversaciones'}
            </p>
            <p className="text-xs text-text-secondary">
              {search.trim()
                ? 'Prueba buscando otro usuario o nombre de producto.'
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
                <li key={chat.id}>
                  <button
                    type="button"
                    onClick={() => onSelectChat(chat.id)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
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

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-text-primary">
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

                      <p className="truncate text-[11px] font-medium text-text-secondary">
                        {chat.product?.title || 'Artículo'}
                      </p>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className="truncate text-xs text-text-muted">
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
