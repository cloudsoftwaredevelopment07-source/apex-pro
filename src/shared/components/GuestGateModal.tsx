import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Heart,
  LogIn,
  MessageCircle,
  PlusSquare,
  ShieldCheck,
  X,
} from 'lucide-react';
import { saveReturnTo } from '../../features/auth/returnTo';

export type GuestGateAction = 'buy' | 'chat' | 'like' | 'publish' | 'generic';

interface ActionCopy {
  title: string;
  description: string;
  cta: string;
  icon: typeof ShieldCheck;
}

const ACTION_COPY: Record<GuestGateAction, ActionCopy> = {
  buy: {
    title: 'Compra con Pago Protegido',
    description:
      'Crea tu cuenta gratis en segundos para comprar con Pago Protegido y recibir respaldo hasta confirmar la entrega.',
    cta: 'Crear cuenta o iniciar sesión',
    icon: ShieldCheck,
  },
  like: {
    title: 'Guarda tus favoritos',
    description:
      'Inicia sesión para guardar favoritos y volver a verlos cuando quieras desde tu perfil.',
    cta: 'Iniciar sesión',
    icon: Heart,
  },
  chat: {
    title: 'Habla con el vendedor',
    description:
      'Inicia sesión para chatear en privado con el vendedor, resolver dudas o enviar una oferta.',
    cta: 'Iniciar sesión para chatear',
    icon: MessageCircle,
  },
  publish: {
    title: 'Publica en APEX Pro',
    description:
      'Crea tu cuenta gratis en segundos para subir fotos, recortar un video corto y vender tus artículos.',
    cta: 'Crear cuenta para publicar',
    icon: PlusSquare,
  },
  generic: {
    title: 'Únete a APEX Pro',
    description:
      'Inicia sesión o crea tu cuenta gratis para acceder a todas las funciones de la comunidad.',
    cta: 'Continuar',
    icon: LogIn,
  },
};

export function useGuestGate() {
  const [action, setAction] = useState<GuestGateAction | null>(null);

  const openGate = useCallback((nextAction: GuestGateAction = 'generic') => {
    setAction(nextAction);
  }, []);

  const closeGate = useCallback(() => {
    setAction(null);
  }, []);

  return {
    action,
    isOpen: action !== null,
    openGate,
    closeGate,
  };
}

interface GuestGateModalProps {
  action: GuestGateAction | null;
  onClose: () => void;
  returnToOverride?: string;
}

export function GuestGateModal({
  action,
  onClose,
  returnToOverride,
}: GuestGateModalProps) {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!action) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [action, onClose]);

  if (!action) return null;

  const copy = ACTION_COPY[action];
  const Icon = copy.icon;

  function handleContinueToAuth() {
    const currentPath =
      returnToOverride ?? `${location.pathname}${location.search}`;
    saveReturnTo(currentPath);
    onClose();
    navigate('/auth', { state: { from: location } });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guest-gate-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-border-subtle bg-surface-elevated p-6 shadow-2xl shadow-black/50 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar aviso"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-apex-500/15 text-apex-400">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </div>

        <div className="mt-4 text-center">
          <h2
            id="guest-gate-title"
            className="font-display text-xl font-bold text-text-primary"
          >
            {copy.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">
            {copy.description}
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            id="guest-gate-auth-btn"
            type="button"
            onClick={handleContinueToAuth}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{copy.cta}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-border-strong bg-surface-muted px-4 text-sm font-medium text-text-primary transition-colors hover:bg-surface-hover"
          >
            Seguir explorando
          </button>
        </div>
      </div>
    </div>
  );
}
