import { useCallback, useEffect, useState } from 'react';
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
  PanelLeftClose,
  PanelLeftOpen,
  PlusSquare,
  ShieldCheck,
  ShoppingCart,
  User as UserIcon,
} from 'lucide-react';
import { useAdminOpenDisputesCountQuery } from '../features/admin/queries';
import { useAuth } from '../features/auth/AuthProvider';
import { useChatInbox } from '../features/chat/ChatInboxProvider';
import { useCart } from '../features/checkout/CartContext';
import { isSafeUrl } from '../lib/sanitize';

const SIDEBAR_STORAGE_KEY = 'apex_sidebar_collapsed';
const TABLET_MEDIA_QUERY = '(min-width: 768px) and (max-width: 1023px)';

function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function readIsTabletViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(TABLET_MEDIA_QUERY).matches;
}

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
  const openDisputesQuery = useAdminOpenDisputesCountQuery(role === 'admin');
  const openDisputesCount = role === 'admin' ? (openDisputesQuery.data ?? 0) : 0;
  const location = useLocation();
  const navigate = useNavigate();

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(readSidebarCollapsed);
  const [isTabletViewport, setIsTabletViewport] = useState<boolean>(readIsTabletViewport);
  const [isTabletExpanded, setIsTabletExpanded] = useState<boolean>(false);

  const isReelsRoute = location.pathname === '/reels';
  const isChatsRoute =
    location.pathname === '/chats' || location.pathname.startsWith('/chats/');
  const isActiveChatThread =
    location.pathname.startsWith('/chats/') &&
    location.pathname.length > '/chats/'.length;
  const isFullBleedRoute = isReelsRoute || isChatsRoute;

  const currentTitle = location.pathname.startsWith('/editar/')
    ? 'Editar publicación'
    : location.pathname.startsWith('/p/')
      ? 'Detalle del producto'
      : location.pathname.startsWith('/u/')
        ? 'Perfil público'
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

  useEffect(() => {
    const mq = window.matchMedia(TABLET_MEDIA_QUERY);
    const handleChange = (e: MediaQueryListEvent) => {
      setIsTabletViewport(e.matches);
      if (!e.matches) {
        setIsTabletExpanded(false);
      }
    };
    mq.addEventListener('change', handleChange);
    return () => {
      mq.removeEventListener('change', handleChange);
    };
  }, []);

  const isEffectiveCollapsed =
    isTabletViewport && isChatsRoute ? !isTabletExpanded : isSidebarCollapsed;

  const toggleSidebar = useCallback(() => {
    if (isTabletViewport && isChatsRoute) {
      setIsTabletExpanded((prev) => !prev);
      return;
    }
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage quota / privacy errors
      }
      return next;
    });
  }, [isTabletViewport, isChatsRoute]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      if (e.key.toLowerCase() !== 'b') return;
      if (window.innerWidth < 768) return;
      if (window.innerWidth < 1024 && !isChatsRoute) return;

      const target = e.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          target.isContentEditable ||
          target.closest('[contenteditable="true"]') !== null
        ) {
          return;
        }
      }

      e.preventDefault();
      toggleSidebar();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isChatsRoute, toggleSidebar]);

  async function handleSignOut() {
    await signOut();
    navigate('/', { replace: true });
  }

  const navLinkAlignClass = isEffectiveCollapsed
    ? 'justify-center px-2'
    : 'justify-start px-3';

  const sidebarClasses = isChatsRoute
    ? `relative hidden shrink-0 flex-col border-r border-border-subtle bg-surface-elevated transition-[width] duration-200 ease-out md:flex md:h-full ${
        isEffectiveCollapsed ? 'w-[68px] lg:w-[72px]' : 'w-[244px]'
      }`
    : `relative hidden shrink-0 flex-col border-r border-border-subtle bg-surface-elevated transition-[width] duration-200 ease-out lg:sticky lg:top-0 lg:flex lg:h-screen ${
        isEffectiveCollapsed ? 'w-[72px]' : 'w-[244px]'
      }`;

  const rootClasses = isChatsRoute
    ? 'flex h-[100dvh] w-full min-w-0 min-h-0 flex-col overflow-hidden bg-surface-base text-text-primary md:flex-row'
    : isReelsRoute
      ? 'h-[100dvh] w-full min-w-0 min-h-0 overflow-hidden bg-surface-base text-text-primary lg:flex'
      : 'min-h-screen w-full min-w-0 bg-surface-base text-text-primary lg:flex';

  return (
    <div className={rootClasses}>
      {/* Sidebar izquierdo plegable (Desktop >=1024px siempre; Tablet >=768px en /chats como rail compacto 68px) */}
      <aside className={sidebarClasses}>
        {/* Cabecera del sidebar */}
        {isEffectiveCollapsed ? (
          <>
            <div className="flex h-16 shrink-0 items-center justify-center border-b border-white/8 px-2">
              <Link
                to="/"
                title="APEX Pro"
                aria-label="APEX Pro"
                className="flex items-center justify-center overflow-hidden"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-apex-500 font-display text-lg font-extrabold text-surface-base">
                  A
                </span>
              </Link>
            </div>
            <button
              type="button"
              onClick={toggleSidebar}
              title="Expandir menú (Ctrl+B)"
              aria-label="Expandir menú lateral"
              aria-expanded={false}
              className="mx-auto mt-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-white/8 hover:text-white"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        ) : (
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/8 px-4">
            <Link
              to="/"
              title="APEX Pro"
              className="flex items-center gap-2.5 overflow-hidden"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-apex-500 font-display text-lg font-extrabold text-surface-base">
                A
              </span>
              <span className="truncate font-display text-lg font-bold tracking-tight">
                APEX <span className="text-apex-400">Pro</span>
              </span>
            </Link>

            <button
              type="button"
              onClick={toggleSidebar}
              title="Contraer menú (Ctrl+B)"
              aria-label="Contraer menú lateral"
              aria-expanded={true}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/8 hover:text-white"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Navegación principal */}
        <nav
          aria-label="Navegación principal"
          className="flex-1 space-y-0.5 overflow-x-hidden overflow-y-auto px-2.5 py-2.5"
        >
          {DESKTOP_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={label}
              aria-label={label}
              className={({ isActive }) =>
                `relative flex h-9 items-center gap-3 rounded-xl text-sm font-medium transition-colors ${navLinkAlignClass} ${
                  isActive
                    ? 'bg-apex-500/15 text-apex-400'
                    : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
                }`
              }
            >
              <span className="relative flex h-[18px] w-[18px] shrink-0 items-center justify-center">
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                {to === '/chats' && totalUnreadCount > 0 && isEffectiveCollapsed && (
                  <span className="absolute -top-2 -right-2.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-apex-500 px-1 font-mono text-[9px] font-bold text-surface-base shadow">
                    {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
                  </span>
                )}
              </span>

              {!isEffectiveCollapsed && (
                <>
                  <span className="flex-1 truncate">{label}</span>
                  {to === '/chats' && totalUnreadCount > 0 && (
                    <span className="flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-apex-500 px-1.5 font-mono text-[10px] font-bold text-surface-base">
                      {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}

          {role === 'admin' && (
            <NavLink
              to="/admin"
              title="Panel Admin"
              aria-label="Panel Admin"
              className={({ isActive }) =>
                `relative flex h-9 items-center gap-3 rounded-xl text-sm font-medium transition-colors ${navLinkAlignClass} ${
                  isActive
                    ? 'bg-apex-500/15 text-apex-400'
                    : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
                }`
              }
            >
              <span className="relative flex h-[18px] w-[18px] shrink-0 items-center justify-center">
                <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
                {openDisputesCount > 0 && isEffectiveCollapsed && (
                  <span className="absolute -top-2 -right-2.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-orange-500 px-1 font-mono text-[9px] font-bold text-surface-base shadow">
                    {openDisputesCount > 99 ? '99+' : openDisputesCount}
                  </span>
                )}
              </span>
              {!isEffectiveCollapsed && (
                <>
                  <span className="flex-1 truncate">Panel Admin</span>
                  {openDisputesCount > 0 && (
                    <span className="flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-orange-500 px-1.5 font-mono text-[10px] font-bold text-surface-base">
                      {openDisputesCount > 99 ? '99+' : openDisputesCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          )}

          <div className="my-2 border-t border-border-subtle pt-2">
            <NavLink
              to="/diagnostico"
              title="Diagnóstico Supabase"
              aria-label="Diagnóstico Supabase"
              className={({ isActive }) =>
                `flex h-8 items-center gap-3 rounded-xl text-xs font-medium transition-colors ${navLinkAlignClass} ${
                  isActive
                    ? 'bg-surface-muted text-apex-400'
                    : 'text-text-muted hover:bg-surface-muted hover:text-text-secondary'
                }`
              }
            >
              <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!isEffectiveCollapsed && (
                <span className="truncate">Diagnóstico Supabase</span>
              )}
            </NavLink>
          </div>
        </nav>

        {/* Pie del sidebar: Cuenta + Cerrar sesión */}
        <div className="shrink-0 border-t border-border-subtle p-2.5">
          {user ? (
            <div className="space-y-1.5">
              <Link
                to="/perfil"
                title={displayName}
                className={`flex items-center gap-3 rounded-xl bg-surface-muted p-2 transition-colors hover:bg-surface-hover ${
                  isEffectiveCollapsed ? 'justify-center' : 'justify-start'
                }`}
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 shrink-0 rounded-full border border-border-strong object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-apex-500/20 font-display text-xs font-bold text-apex-400">
                    {userInitial}
                  </span>
                )}
                {!isEffectiveCollapsed && (
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="truncate text-sm font-semibold text-text-primary">
                      {displayName}
                    </p>
                    <p className="truncate text-xs text-text-muted">{user.email}</p>
                  </div>
                )}
              </Link>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
                className={`flex h-8 w-full items-center justify-center gap-2 rounded-xl border border-border-subtle text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:bg-surface-muted hover:text-text-primary ${
                  isEffectiveCollapsed ? 'px-0' : 'px-3'
                }`}
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {!isEffectiveCollapsed && <span>Cerrar sesión</span>}
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
              title="Iniciar sesión"
              aria-label="Iniciar sesión"
              className="flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-2 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
            >
              <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!isEffectiveCollapsed && <span>Iniciar sesión</span>}
            </Link>
          )}

          {!isEffectiveCollapsed && (
            <div className="mt-2 flex items-center justify-center gap-3 text-[11px] text-text-muted">
              <Link to="/terminos" className="hover:text-text-secondary">
                Términos
              </Link>
              <span aria-hidden="true">·</span>
              <Link to="/privacidad" className="hover:text-text-secondary">
                Privacidad
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div
        className={
          isChatsRoute
            ? 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'
            : isReelsRoute
              ? 'flex h-[100dvh] min-w-0 min-h-0 flex-1 flex-col overflow-hidden'
              : 'flex min-h-screen min-w-0 flex-1 flex-col'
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

                {user && role === 'admin' && (
                  <Link
                    id="header-admin-link"
                    to="/admin"
                    aria-label="Panel Admin"
                    className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-apex-500/35 bg-apex-500/10 text-apex-400 transition-colors hover:bg-apex-500/20 lg:hidden"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    {openDisputesCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-orange-500 px-1 font-mono text-[9px] font-bold text-surface-base shadow">
                        {openDisputesCount > 99 ? '99+' : openDisputesCount}
                      </span>
                    )}
                  </Link>
                )}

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
            isChatsRoute
              ? 'min-h-0 min-w-0 w-full flex-1 overflow-hidden p-0'
              : isReelsRoute
                ? 'h-[100dvh] min-h-0 min-w-0 w-full flex-1 overflow-hidden p-0'
                : 'mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 lg:py-8 lg:pb-10'
          }
        >
          <Outlet />
        </main>
      </div>

      {/* Bottom Navigation móvil:
          - Oculta en /reels y dentro de hilo activo /chats/:chatId
          - En /chats (lista) es flex shrink-0 y solo <md (768px), evitando tapar el listado y eliminando el desfase en Tablet
          - En el resto de rutas es fija en <lg (1024px) */}
      {!isReelsRoute && !isActiveChatThread && (
        <nav
          aria-label="Navegación móvil"
          className={
            isChatsRoute
              ? 'safe-bottom shrink-0 border-t border-border-subtle bg-surface-elevated/95 backdrop-blur-md md:hidden'
              : 'safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-surface-elevated/95 backdrop-blur-md lg:hidden'
          }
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
