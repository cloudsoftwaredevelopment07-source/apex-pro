import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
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

const QUICK_ROUTES = [
  {
    to: '/explorar',
    title: 'Explorar catálogo',
    description: 'Descubre productos filtrados por categoría con fichas claras y seguras.',
    icon: Compass,
  },
  {
    to: '/reels',
    title: 'Reels de producto',
    description: 'Videos cortos en pantalla completa para ver cada artículo en detalle.',
    icon: Film,
  },
  {
    to: '/publicar',
    title: 'Publicar y recortar video',
    description: 'Sube fotos y recorta clips directamente antes de publicar en el catálogo.',
    icon: PlusSquare,
  },
  {
    to: '/chat',
    title: 'Chat en tiempo real',
    description: 'Conversaciones privadas entre comprador y vendedor vinculadas al producto.',
    icon: MessageCircle,
  },
] as const;

export function HomePage() {
  const { user } = useAuth();

  useEffect(() => {
    document.title = 'APEX Pro • Marketplace Seguro';
  }, []);

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-6 sm:p-10">
        <div className="max-w-2xl space-y-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-apex-400">
            APEX Pro · Fase 1 Núcleo de Identidad
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-text-primary sm:text-5xl">
            Compra y vende con protección escrow y video real.
          </h1>
          <p className="text-base leading-relaxed text-text-secondary sm:text-lg">
            Plataforma construida sobre autenticación segura, control de roles en servidor y
            perfiles verificables. Tus fondos permanecen protegidos hasta confirmar la entrega.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {user ? (
              <Link
                to="/perfil"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>Administrar mi perfil</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <Link
                to="/auth"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
              >
                <span>Comenzar con Google o correo</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}

            <Link
              to="/explorar"
              className="inline-flex h-12 items-center gap-2 rounded-xl border border-border-strong bg-surface-muted px-5 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover"
            >
              <span>Explorar módulos</span>
            </Link>
          </div>
        </div>

        <div className="mt-8 grid gap-4 border-t border-border-subtle pt-6 sm:grid-cols-3">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-apex-400" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Escrow 15% / 85%</h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Lógica financiera en servidor con montos enteros en centavos.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-apex-400" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">RLS + Column Security</h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Roles aislados en PostgreSQL y edición de perfil estrictamente acotada.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-apex-400" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Google OAuth PKCE</h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Inicio de sesión rápido con aprovisionamiento automático de perfil y rol.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Navigation Shortcuts */}
      <section aria-labelledby="modules-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="modules-heading" className="font-display text-lg font-bold text-text-primary">
            Accesos principales
          </h2>
          <Link to="/perfil" className="text-xs font-semibold text-apex-400 hover:underline">
            Ir a mi perfil
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {QUICK_ROUTES.map(({ to, title, description, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="group flex items-start gap-4 rounded-2xl border border-border-subtle bg-surface-elevated p-5 transition-colors hover:border-border-strong hover:bg-surface-muted"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-apex-500/15 text-apex-400 transition-colors group-hover:bg-apex-500 group-hover:text-surface-base">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-base font-semibold text-text-primary">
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
        <span>© 2026 APEX Marketplace</span>
        <div className="flex items-center gap-4">
          <Link to="/terminos" className="hover:text-text-secondary">
            Términos de uso
          </Link>
          <Link to="/privacidad" className="hover:text-text-secondary">
            Política de privacidad
          </Link>
        </div>
      </footer>
    </div>
  );
}
