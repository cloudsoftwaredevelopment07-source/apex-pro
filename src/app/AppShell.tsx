import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Compass,
  Film,
  Home,
  LogIn,
  LogOut,
  MessageCircle,
  Package,
  PlusSquare,
  ShieldCheck,
  ShoppingCart,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../features/auth/AuthProvider';
import { useChatInbox } from '../features/chat/ChatInboxProvider';
import { useCart } from '../features/checkout/CartContext';
import { isSafeUrl } from '../lib/sanitize';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Home;
  end?: boolean;
}

const MOBILE_NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Inicio', icon: Home, end: true },
  { to: '/explorar', label: 'Explorar', icon: Compass },
  { to: '/reels', label: 'Reels', icon: Film },
  { to: '/publicar', label: 'Publicar', icon: PlusSquare },
  { to: '/chats', label: 'Chat', icon: MessageCircle },
  { to: '/perfil', label: 'Perfil', icon: UserIcon },
];

const DESKTOP_NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Inicio', icon: Home, end: true },
  { to: '/explorar', label: 'Explorar', icon: Compass },
  { to: '/reels', label: 'Reels', icon: Film },
  { to: '/publicar', label: 'Publicar', icon: PlusSquare },
  { to: '/chats', label: 'Chat', icon: MessageCircle },
  { to: '/pedidos', label: 'Pedidos', icon: Package },
  { to: '/perfil', label: 'Perfil', icon: UserIcon },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Inicio',
  '/diagnostico': 'Diagnóstico',
  '/explorar': 'Explorar catálogo',
  '/reels': 'Reels',
  '/publicar': 'Publicar',
  '/chats': 'Chat privado',
  '/carrito': 'Carrito',
  '/checkout': 'Pago Protegido',
  '/pedidos': 'Pedidos',
  '/perfil': 'Mi perfil',
  '/admin': 'Administración',
  '/terminos': 'Términos de uso',
  '/privacidad': 'Política de privacidad',
};

export function AppShell() {
  const { user, profile, role, isConfigured, configError, signOut } = useAuth();
  const { totalCount } = useCart();
  const { totalUnreadCount } = useChatInbox();
  const location = useLocation();
  const navigate = useNavigate();

  const isReelsRoute = location.pathname === '/reels';
  const isChatsRoute =
    location.pathname === '/chats' || location.pathname.startsWith('/chats/');
  const isActiveChatThread = location.pathname.startsWith('/chats/') && location.pathname.length > '/chats/'.length;
  const isFullBleedRoute = isReelsRoute || isChatsRoute;
  const currentTitle = location.pathname.startsWith('/editar/')
    ? 'Editar publicación'
    : location.pathname.startsWith('/p/')
      ? 'Detalle del producto'
      : isChatsRoute
        ? 'Chat privado'
        : (ROUTE_TITLES[location.pathname] ?? 'APEX Pro');
  const avatarSrc = isSafeUrl(profile?.avatar_url) ? profile?.avatar_url : null;
  const displayName =
    profile?.full_name?.trim() || profile?.username?.trim() || user?.email || 'Cuenta';
  const userInitial = (
    profile?.full_name?.trim().charAt(0) ||
    profile?.username?.trim().charAt(0) ||
    user?.email?.charAt(0) ||
    'U'
  ).toUpperCase();

  async function handleSignOut() {
    await signOut();
    navigate('/', { replace: true });
  }

  return (
    <div className="min-h-screen bg-surface-base text-text-primary lg:flex">
      {/* Desktop Sidebar (>= 1024px) */}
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

        <nav aria-label="Navegación principal" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {DESKTOP_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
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
              <span className="flex-1">{label}</span>
              {to === '/chats' && totalUnreadCount > 0 && (
                <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-apex-500 px-1.5 font-mono text-[10px] font-bold text-surface-base">
                  {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
                </span>
              )}
            </NavLink>
          ))}

          {role === 'admin' && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-apex-500/15 text-apex-400'
                    : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
                }`
              }
            >
              <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Admin</span>
            </NavLink>
          )}

          <div className="my-3 border-t border-border-subtle pt-3">
            <NavLink
              to="/diagnostico"
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-surface-muted text-apex-400'
                    : 'text-text-muted hover:bg-surface-muted hover:text-text-secondary'
                }`
              }
            >
              <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Diagnóstico Supabase</span>
            </NavLink>
          </div>
        </nav>

        <div className="border-t border-border-subtle p-4">
          {user ? (
            <div className="space-y-3">
              <Link
                to="/perfil"
                className="flex items-center gap-3 rounded-xl bg-surface-muted p-2.5 transition-colors hover:bg-surface-hover"
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 shrink-0 rounded-full border border-border-strong object-cover"
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-apex-500/20 font-display text-sm font-bold text-apex-400">
                    {userInitial}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text-primary">
                    {displayName}
                  </p>
                  <p className="truncate text-xs text-text-muted">{user.email}</p>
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
      <div
        className={
          isFullBleedRoute
            ? 'flex h-[100dvh] flex-1 flex-col overflow-hidden'
            : 'flex min-h-screen flex-1 flex-col'
        }
      >
        {/* Top Header */}
        {!isFullBleedRoute && (
          <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface-elevated/90 backdrop-blur-md">
            <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 lg:h-16">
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

              <div className="flex items-center gap-2">
                <Link
                  id="header-cart-link"
                  to="/carrito"
                  aria-label={`Carrito (${totalCount} ${totalCount === 1 ? 'artículo' : 'artículos'})`}
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-subtle bg-surface-muted text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
                >
                  <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                  {totalCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-apex-500 px-1 font-mono text-[10px] font-bold text-surface-base shadow">
                      {totalCount > 99 ? '99+' : totalCount}
                    </span>
                  )}
                </Link>

                {user && (
                  <Link
                    id="header-orders-link"
                    to="/pedidos"
                    aria-label="Mis pedidos"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-subtle bg-surface-muted text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary lg:hidden"
                  >
                    <Package className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}

                {user ? (
                  <>
                    <Link
                      to="/perfil"
                      className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-muted px-2.5 py-1.5 text-sm font-medium text-text-primary transition-colors hover:border-border-strong hover:bg-surface-hover sm:px-3"
                    >
                      {avatarSrc ? (
                        <img
                          src={avatarSrc}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="h-6 w-6 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-apex-500/20 text-xs font-bold text-apex-400">
                          {userInitial}
                        </span>
                      )}
                      <span className="hidden max-w-[160px] truncate sm:inline">
                        {displayName}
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
        )}

        {!isFullBleedRoute && !isConfigured && configError && (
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

        <main
          className={
            isFullBleedRoute
              ? 'h-[100dvh] w-full flex-1 overflow-hidden p-0'
              : 'mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:py-8 lg:pb-10'
          }
        >
          <Outlet />
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation (< 1024px) — hidden on /reels and inside active /chats/:chatId */}
      {!isReelsRoute && !isActiveChatThread && (
        <nav
          aria-label="Navegación móvil"
          className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-surface-elevated/95 backdrop-blur-md lg:hidden"
        >
          <div className="grid grid-cols-6">
            {MOBILE_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors ${
                    isActive
                      ? 'text-apex-400'
                      : 'text-text-muted hover:text-text-secondary'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`relative flex h-7 w-10 items-center justify-center rounded-full transition-colors ${
                        isActive ? 'bg-apex-500/15' : ''
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                      {to === '/chats' && totalUnreadCount > 0 && (
                        <span className="absolute -top-0.5 right-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-apex-500 px-1 font-mono text-[9px] font-bold text-surface-base">
                          {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
                        </span>
                      )}
                    </span>
                    <span className="truncate">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
