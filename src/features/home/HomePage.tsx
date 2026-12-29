import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Film,
  Loader2,
  Package,
  PlusSquare,
  Search,
  ShieldCheck,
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

export function HomePage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const guestGate = useGuestGate();

  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>(
    null,
  );
  const [quickSearch, setQuickSearch] = useState('');

  const categoriesQuery = useCategoriesQuery();
  const productsQuery = useSearchProductsInfiniteQuery({
    categorySlug: selectedCategorySlug,
    sort: 'recent',
  });
  const likesQuery = useProductLikesQuery(user?.id);
  const toggleLikeMutation = useToggleLikeMutation(user?.id);

  useEffect(() => {
    document.title = 'Inicio • APEX Pro';
  }, []);

  const welcomeName = profile?.full_name?.trim() || null;
  const products = productsQuery.data?.pages.flat() ?? [];
  const categories = categoriesQuery.data ?? [];
  const likedSet = likesQuery.data ?? new Set<string>();

  function handleQuickSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = quickSearch.trim();
    navigate(trimmed ? `/explorar?q=${encodeURIComponent(trimmed)}` : '/explorar');
  }

  function handleToggleLike(productId: string, isCurrentlyLiked: boolean) {
    if (!user) {
      guestGate.openGate('like');
      return;
    }
    toggleLikeMutation.mutate({ productId, isCurrentlyLiked });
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

      {/* Category Quick Filter */}
      <section aria-label="Filtrar por categoría" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-text-primary">
            Recién publicados
          </h2>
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
        {productsQuery.isLoading ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-elevated text-sm text-text-secondary">
            <Loader2 className="h-6 w-6 animate-spin text-apex-500" aria-hidden="true" />
            <span>Cargando catálogo...</span>
          </div>
        ) : productsQuery.isError ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-500/35 bg-red-500/10 p-5 text-sm text-red-200"
          >
            {productsQuery.error instanceof Error
              ? productsQuery.error.message
              : 'No se pudo cargar el catálogo.'}
          </div>
        ) : products.length === 0 ? (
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
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  isLiked={likedSet.has(product.id)}
                  onToggleLike={handleToggleLike}
                />
              ))}
            </div>

            {productsQuery.hasNextPage && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={productsQuery.isFetchingNextPage}
                  onClick={() => void productsQuery.fetchNextPage()}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-border-strong bg-surface-elevated px-6 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-muted disabled:opacity-50"
                >
                  {productsQuery.isFetchingNextPage && (
                    <Loader2
                      className="h-4 w-4 animate-spin text-apex-400"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {productsQuery.isFetchingNextPage ? 'Cargando...' : 'Cargar más'}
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
