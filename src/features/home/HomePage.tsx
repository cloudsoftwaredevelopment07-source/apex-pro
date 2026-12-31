import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Clock,
  Film,
  Loader2,
  Package,
  PlusSquare,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { GuestGateModal, useGuestGate } from '../../shared/components/GuestGateModal';
import { useAuth } from '../auth/AuthProvider';
import { ProductCard } from '../catalog/ProductCard';
import {
  useProductLikesQuery,
  useSearchProductsInfiniteQuery,
  useToggleLikeMutation,
} from '../catalog/queries';
import { useCategoriesQuery } from '../publish/queries';
import { usePersonalizedFeedInfiniteQuery } from '../recommendations/queries';

type HomeFeedTab = 'for_you' | 'recent';

export function HomePage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const guestGate = useGuestGate();

  const [feedTab, setFeedTab] = useState<HomeFeedTab>('for_you');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>(
    null,
  );
  const [quickSearch, setQuickSearch] = useState('');

  const categoriesQuery = useCategoriesQuery();
  const personalizedQuery = usePersonalizedFeedInfiniteQuery({
    categorySlug: selectedCategorySlug,
    userId: user?.id ?? null,
    enabled: feedTab === 'for_you',
  });
  const recentQuery = useSearchProductsInfiniteQuery({
    categorySlug: selectedCategorySlug,
    sort: 'recent',
    enabled: feedTab === 'recent',
  });
  const likesQuery = useProductLikesQuery(user?.id);
  const toggleLikeMutation = useToggleLikeMutation(user?.id);

  useEffect(() => {
    document.title = 'Inicio • APEX Pro';
  }, []);

  const welcomeName = profile?.full_name?.trim() || null;
  const personalizedProducts = personalizedQuery.data?.pages.flat() ?? [];
  const recentProducts = recentQuery.data?.pages.flat() ?? [];
  const activeQuery = feedTab === 'for_you' ? personalizedQuery : recentQuery;
  const activeCount =
    feedTab === 'for_you' ? personalizedProducts.length : recentProducts.length;
  const categories = categoriesQuery.data ?? [];
  const likedSet = likesQuery.data ?? new Set<string>();

  function handleQuickSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = quickSearch.trim();
    navigate(trimmed ? `/explorar?q=${encodeURIComponent(trimmed)}` : '/explorar');
  }

  function handleToggleLike(
    productId: string,
    isCurrentlyLiked: boolean,
    categorySlug?: string | null,
  ) {
    if (!user) {
      guestGate.openGate('like');
      return;
    }
    toggleLikeMutation.mutate({ productId, isCurrentlyLiked, categorySlug });
  }

  function handlePublishClick() {
    if (!user) {
      guestGate.openGate('publish');
      return;
    }
    navigate('/publicar');
  }

  return (
    <div className="space-y-6">
      {/* Hero with quick search & /reels highlight */}
      <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl space-y-2">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-apex-400">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              APEX Pro · Pago Protegido
            </p>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-text-primary sm:text-3xl">
              {welcomeName
                ? `Hola, ${welcomeName}. Explora lo nuevo.`
                : 'Descubre y vende artículos reales en video.'}
            </h1>
            <p className="text-sm text-text-secondary">
              Explora sin registro, guarda tus favoritos o descubre publicaciones en Reels.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/reels"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-apex-500/40 bg-apex-500/10 px-4 text-sm font-semibold text-apex-400 transition-colors hover:bg-apex-500/20"
            >
              <Film className="h-4 w-4" aria-hidden="true" />
              Ver Reels
            </Link>

            <button
              type="button"
              onClick={handlePublishClick}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
            >
              <PlusSquare className="h-4 w-4" aria-hidden="true" />
              Publicar artículo
            </button>
          </div>
        </div>

        {/* Quick Search Bar */}
        <form
          onSubmit={handleQuickSearchSubmit}
          className="mt-5 flex gap-2"
          role="search"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              id="home-quick-search"
              type="search"
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              placeholder="Buscar en APEX Pro (ej. iphone, bicicleta, consola)..."
              className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base pr-4 pl-10 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-11 shrink-0 items-center rounded-xl border border-border-strong bg-surface-muted px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover"
          >
            Buscar
          </button>
        </form>
      </section>

      {/* Hybrid Feed Tabs & Category Quick Filter */}
      <section aria-label="Descubrir publicaciones" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Modo de recomendación"
            className="inline-flex rounded-xl border border-border-subtle bg-surface-elevated p-1"
          >
            <button
              id="home-tab-for-you"
              type="button"
              role="tab"
              aria-selected={feedTab === 'for_you'}
              onClick={() => setFeedTab('for_you')}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                feedTab === 'for_you'
                  ? 'bg-apex-500 text-surface-base'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Para ti
            </button>
            <button
              id="home-tab-recent"
              type="button"
              role="tab"
              aria-selected={feedTab === 'recent'}
              onClick={() => setFeedTab('recent')}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                feedTab === 'recent'
                  ? 'bg-apex-500 text-surface-base'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Más recientes
            </button>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/explorar"
              className="text-xs font-semibold text-apex-400 hover:underline"
            >
              Filtros avanzados
            </Link>
            <Link
              to="/diagnostico"
              className="inline-flex items-center gap-1 text-xs font-medium text-text-muted transition-colors hover:text-apex-400"
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Diagnóstico</span>
            </Link>
          </div>
        </div>

        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <button
            type="button"
            onClick={() => setSelectedCategorySlug(null)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              selectedCategorySlug === null
                ? 'border-apex-500 bg-apex-500/15 text-apex-400'
                : 'border-border-subtle bg-surface-elevated text-text-secondary hover:border-border-strong hover:text-text-primary'
            }`}
          >
            Todas
          </button>

          {categories.map((cat) => {
            const active = selectedCategorySlug === cat.slug;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() =>
                  setSelectedCategorySlug(active ? null : cat.slug)
                }
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-apex-500 bg-apex-500/15 text-apex-400'
                    : 'border-border-subtle bg-surface-elevated text-text-secondary hover:border-border-strong hover:text-text-primary'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>

        {/* Product Grid */}
        {activeQuery.isLoading ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-elevated text-sm text-text-secondary">
            <Loader2 className="h-6 w-6 animate-spin text-apex-500" aria-hidden="true" />
            <span>
              {feedTab === 'for_you'
                ? 'Personalizando tu feed...'
                : 'Cargando catálogo...'}
            </span>
          </div>
        ) : activeQuery.isError ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-500/35 bg-red-500/10 p-5 text-sm text-red-200"
          >
            {activeQuery.error instanceof Error
              ? activeQuery.error.message
              : 'No se pudo cargar el catálogo.'}
          </div>
        ) : activeCount === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-strong bg-surface-elevated px-4 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-text-muted">
              <Package className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-base font-bold text-text-primary">
                Aún no hay productos aquí
              </h3>
              <p className="mt-1 max-w-sm text-xs text-text-secondary">
                {selectedCategorySlug !== null
                  ? 'Prueba otra categoría o sé el primero en publicar en esta sección.'
                  : 'Sé el primero en subir fotos y un video corto en APEX Pro.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handlePublishClick}
              className="mt-1 inline-flex h-10 items-center gap-2 rounded-xl bg-apex-500 px-4 text-xs font-semibold text-surface-base transition-colors hover:bg-apex-600"
            >
              <PlusSquare className="h-4 w-4" aria-hidden="true" />
              Publicar ahora
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {feedTab === 'for_you'
                ? personalizedProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      isLiked={likedSet.has(product.id)}
                      onToggleLike={handleToggleLike}
                      feedReason={product.feed_reason}
                      sellerRatingAvg={product.seller_rating_avg}
                      sellerRatingCount={product.seller_rating_count}
                    />
                  ))
                : recentProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      isLiked={likedSet.has(product.id)}
                      onToggleLike={handleToggleLike}
                    />
                  ))}
            </div>

            {activeQuery.hasNextPage && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={activeQuery.isFetchingNextPage}
                  onClick={() => void activeQuery.fetchNextPage()}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-border-strong bg-surface-elevated px-6 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-muted disabled:opacity-50"
                >
                  {activeQuery.isFetchingNextPage && (
                    <Loader2
                      className="h-4 w-4 animate-spin text-apex-400"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {activeQuery.isFetchingNextPage ? 'Cargando...' : 'Cargar más'}
                  </span>
                </button>
              </div>
            )}
          </>
        )}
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

      <GuestGateModal
        action={guestGate.action}
        onClose={guestGate.closeGate}
        returnToOverride={guestGate.action === 'publish' ? '/publicar' : undefined}
      />
    </div>
  );
}
