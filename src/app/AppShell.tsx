import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Compass,
  Film,
  Home,
  LogIn,
  LogOut,
  MessageCircle,
  PlusSquare,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../features/auth/AuthProvider';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Home;
  end?: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Inicio', icon: Home, end: true },
  { to: '/explorar', label: 'Explorar', icon: Compass },
  { to: '/reels', label: 'Reels', icon: Film },
  { to: '/publicar', label: 'Publicar', icon: PlusSquare },
  { to: '/chat', label: 'Chat', icon: MessageCircle },
  { to: '/perfil', label: 'Perfil', icon: UserIcon },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Inicio',
  '/explorar': 'Explorar catálogo',
  '/reels': 'Reels',
  '/publicar': 'Publicar artículo',
  '/chat': 'Mensajes',
  '/perfil': 'Mi perfil',
  '/terminos': 'Términos de uso',
  '/privacidad': 'Política de privacidad',
};

export function AppShell() {
  const { user, isConfigured, configError, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const currentTitle = ROUTE_TITLES[location.pathname] ?? 'APEX Pro';
  const userInitial = (user?.email?.charAt(0) ?? 'U').toUpperCase();

  async function handleSignOut() {
    await signOut();
    navigate('/', { replace: true });
  }

  return (
    <div className="min-h-screen bg-surface-base text-text-primary lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-border-subtle lg:bg-surface-elevated">
        <div className="flex h-16 items-center gap-2.5 border-b border-border-subtle px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-apex-500 font-display text-lg font-extrabold text-surface-base">
              A
            </span>
            <span className="font-display text-lg font-bold tracking-tight">
              APEX <span className="text-apex-400">Pro</span>
            </span>
          </Link>
        </div>

        <nav aria-label="Navegación principal" className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-apex-500/15 text-apex-400'
                    : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
                }`
              }
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-border-subtle p-4">
          {user ? (
            <div className="space-y-3">
              <Link
                to="/perfil"
                className="flex items-center gap-3 rounded-xl bg-surface-muted p-2.5 transition-colors hover:bg-surface-hover"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-apex-500/20 font-display text-sm font-bold text-apex-400">
                  {userInitial}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text-primary">
                    {user.email}
                  </p>
                  <p className="text-xs text-text-muted">Sesión activa</p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-border-subtle px-3 py-2 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:bg-surface-muted hover:text-text-primary"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Cerrar sesión
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-4 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Iniciar sesión
            </Link>
          )}

          <div className="mt-4 flex items-center justify-center gap-3 text-xs text-text-muted">
            <Link to="/terminos" className="hover:text-text-secondary">
              Términos
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/privacidad" className="hover:text-text-secondary">
              Privacidad
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-screen flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface-elevated/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <Link to="/" className="flex items-center gap-2 lg:hidden">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-apex-500 font-display text-base font-extrabold text-surface-base">
                  A
                </span>
                <span className="font-display text-base font-bold tracking-tight">
                  APEX <span className="text-apex-400">Pro</span>
                </span>
              </Link>
              <span className="hidden font-display text-base font-semibold text-text-primary lg:inline">
                {currentTitle}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {user ? (
                <>
                  <Link
                    to="/perfil"
                    className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-muted px-3 py-1.5 text-sm font-medium text-text-primary transition-colors hover:border-border-strong hover:bg-surface-hover"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-apex-500/20 text-xs font-bold text-apex-400">
                      {userInitial}
                    </span>
                    <span className="hidden max-w-[160px] truncate sm:inline">
                      {user.email}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    aria-label="Cerrar sesión"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-subtle text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary lg:hidden"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              ) : (
                <Link
                  to="/auth"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-apex-500 px-3.5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>Entrar</span>
                </Link>
              )}
            </div>
          </div>
        </header>

        {!isConfigured && configError && (
          <div
            role="alert"
            className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 sm:px-6"
          >
            <div className="mx-auto flex max-w-6xl items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span>{configError}</span>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:py-8 lg:pb-10">
          <Outlet />
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation */}
      <nav
        aria-label="Navegación móvil"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-surface-elevated/95 backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-6">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'text-apex-400'
                    : 'text-text-muted hover:text-text-secondary'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-7 w-10 items-center justify-center rounded-full transition-colors ${
                      isActive ? 'bg-apex-500/15' : ''
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="truncate">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
