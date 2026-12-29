import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useChatInbox } from './ChatInboxProvider';
import { ChatInboxList } from './components/ChatInboxList';
import { ChatThreadView } from './components/ChatThreadView';
import { useVisualViewportKeyboard } from './hooks/useVisualViewportKeyboard';
import './chat.css';

export function ChatsPage() {
  const { chatId } = useParams<{ chatId?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { chats, isLoading, isError, errorMessage } = useChatInbox();

  useVisualViewportKeyboard(true);

  useEffect(() => {
    document.title = chatId ? 'Conversación • APEX Pro' : 'Mensajes • APEX Pro';
  }, [chatId]);

  if (!user) return null;

  const activeChat = chatId ? (chats.find((c) => c.id === chatId) ?? null) : null;

  return (
    <div
      className={`chat-shell ${
        chatId
          ? 'fixed inset-0 z-40 h-[100dvh] md:static md:inset-auto md:z-auto md:h-full'
          : ''
      }`}
    >
      {/* Left pane: Inbox list (hidden on mobile <768px when inside an active thread) */}
      <div
        className={
          chatId
            ? 'hidden min-h-0 min-w-0 overflow-hidden md:block'
            : 'block min-h-0 min-w-0 overflow-hidden'
        }
      >
        <ChatInboxList
          chats={chats}
          currentUserId={user.id}
          activeChatId={chatId}
          isLoading={isLoading}
          isError={isError}
          errorMessage={errorMessage}
          onSelectChat={(nextChatId) => navigate(`/chats/${nextChatId}`)}
        />
      </div>

      {/* Right pane: Active thread (hidden on mobile <768px when viewing inbox list) */}
      <div
        className={
          chatId
            ? 'block min-h-0 min-w-0 overflow-hidden'
            : 'hidden min-h-0 min-w-0 overflow-hidden md:block'
        }
      >
        {activeChat ? (
          <ChatThreadView chat={activeChat} currentUserId={user.id} />
        ) : (
          <div className="flex h-full min-h-0 min-w-0 flex-col items-center justify-center gap-3 bg-[#0B1116] px-6 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-border-subtle bg-surface-elevated text-apex-400">
              <MessageCircle className="h-8 w-8" aria-hidden="true" />
            </span>
            <h2 className="font-display text-xl font-bold text-text-primary">
              {chatId && isLoading
                ? 'Abriendo conversación...'
                : chatId
                  ? 'Conversación no encontrada'
                  : 'Selecciona una conversación'}
            </h2>
            <p className="max-w-sm text-sm text-text-secondary">
              {chatId && !isLoading
                ? 'Es posible que no tengas acceso a este chat o aún se esté sincronizando.'
                : 'Tus mensajes privados, imágenes firmadas y ofertas negociadas aparecen aquí en tiempo real.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
