import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Compass,
  Film,
  Lock,
  MessageCircle,
  PlusSquare,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';

const MODULE_PREVIEWS = [
  {
    to: '/explorar',
    stage: 'Etapa 2',
    title: 'Explorar catálogo',
    description: 'Búsqueda segura, categorías y fichas con precios enteros en servidor.',
    icon: Compass,
  },
  {
    to: '/publicar',
    stage: 'Etapa 3',
    title: 'Publicar producto',
    description: 'Carga multimedia y recortador de video nativo (15s–90s) con Storage RLS.',
    icon: PlusSquare,
  },
  {
    to: '/reels',
    stage: 'Etapa 4',
    title: 'Reels verticales',
    description: 'Video en pantalla completa para descubrir artículos reales en movimiento.',
    icon: Film,
  },
  {
    to: '/chats',
    stage: 'Etapa 5',
    title: 'Chat privado',
    description: 'Mensajería en tiempo real sobre canales privados con adjuntos firmados.',
    icon: MessageCircle,
  },
] as const;

export function HomePage() {
  const { user, profile } = useAuth();

  useEffect(() => {
    document.title = 'Inicio • APEX Pro';
  }, []);

  const welcomeName = profile?.full_name?.trim() || null;

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-6 sm:p-10">
        <div className="max-w-2xl space-y-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-apex-400">
            APEX Pro · Etapa 1 Activa
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-text-primary sm:text-5xl">
            {welcomeName
              ? `Hola, ${welcomeName}. Tu cuenta está lista.`
              : 'Compra y vende con Pago Protegido y video real.'}
          </h1>
          <p className="text-base leading-relaxed text-text-secondary sm:text-lg">
            Núcleo de identidad, roles blindados (RBAC + CLS) y perfiles verificables ya
            operativos. El catálogo y la publicación multimedia llegarán en las Etapas 2 y 3.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {user ? (
              <Link
                to="/perfil"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>Ir a mi perfil</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <Link
                to="/auth"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
              >
                <span>Iniciar sesión o registrarse</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}

            <Link
              to="/explorar"
              className="inline-flex h-12 items-center gap-2 rounded-xl border border-border-strong bg-surface-muted px-5 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover"
            >
              <span>Explorar próximas etapas</span>
            </Link>
          </div>
        </div>

        <div className="mt-8 grid gap-4 border-t border-border-subtle pt-6 sm:grid-cols-3">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-apex-400" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Pago Protegido</h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Comisión 15%/85% calculada exclusivamente en PostgreSQL.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-apex-400" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">RBAC + CLS blindado</h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Roles aislados en <code className="font-mono text-[11px]">user_roles</code> sin
                exposición de correos.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-apex-400" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Google OAuth PKCE</h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Aprovisionamiento automático de perfil y rol desde el servidor.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog placeholder / upcoming modules */}
      <section aria-labelledby="upcoming-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="upcoming-heading" className="font-display text-lg font-bold text-text-primary">
            Próximos módulos del marketplace
          </h2>
          <Link
            to="/diagnostico"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted transition-colors hover:text-apex-400"
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Diagnóstico</span>
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {MODULE_PREVIEWS.map(({ to, stage, title, description, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="group flex items-start gap-4 rounded-2xl border border-border-subtle bg-surface-elevated p-5 transition-colors hover:border-border-strong hover:bg-surface-muted"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-apex-500/15 text-apex-400 transition-colors group-hover:bg-apex-500 group-hover:text-surface-base">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  {stage}
                </p>
                <h3 className="mt-0.5 font-display text-base font-semibold text-text-primary">
                  {title}
                </h3>
                <p className="mt-1 text-sm text-text-secondary">{description}</p>
              </div>
              <ArrowRight
                className="mt-1 h-4 w-4 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-apex-400"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-6 text-xs text-text-muted">
        <span>© 2026 APEX Pro</span>
        <div className="flex flex-wrap items-center gap-4">
          <Link to="/terminos" className="hover:text-text-secondary">
            Términos de uso
          </Link>
          <Link to="/privacidad" className="hover:text-text-secondary">
            Política de privacidad
          </Link>
          <Link to="/diagnostico" className="hover:text-text-secondary">
            Diagnóstico
          </Link>
        </div>
      </footer>
    </div>
  );
}
