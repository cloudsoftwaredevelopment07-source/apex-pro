import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Loader2,
  PackageSearch,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { DeliveryMode, ProductCondition } from '../../lib/database.types';
import { parseDollarsToMinor } from '../../lib/money';
import { GuestGateModal, useGuestGate } from '../../shared/components/GuestGateModal';
import { useAuth } from '../auth/AuthProvider';
import { useCategoriesQuery } from '../publish/queries';
import { CONDITION_LABELS, PRODUCT_CONDITIONS } from '../publish/schemas';
import { ProductCard } from './ProductCard';
import {
  useProductLikesQuery,
  useSearchProductsInfiniteQuery,
  useToggleLikeMutation,
  type SearchSort,
} from './queries';

const SORT_OPTIONS: readonly { value: SearchSort; label: string }[] = [
  { value: 'recent', label: 'Más recientes' },
  { value: 'relevance', label: 'Más relevantes' },
  { value: 'price_asc', label: 'Precio menor' },
  { value: 'price_desc', label: 'Precio mayor' },
];

function parseCondition(raw: string | null): ProductCondition | null {
  if (raw === 'new_tag' || raw === 'like_new' || raw === 'good' || raw === 'fair') {
    return raw;
  }
  return null;
}

function parseDelivery(
  raw: string | null,
): Exclude<DeliveryMode, 'both'> | null {
  if (raw === 'pickup' || raw === 'shipping') return raw;
  return null;
}

function parseSort(raw: string | null): SearchSort {
  if (
    raw === 'recent' ||
    raw === 'relevance' ||
    raw === 'price_asc' ||
    raw === 'price_desc'
  ) {
    return raw;
  }
  return 'recent';
}

export function ExplorePage() {
  const { user } = useAuth();
  const guestGate = useGuestGate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const urlQuery = searchParams.get('q') ?? '';
  const urlCat = searchParams.get('cat') || null;
  const urlCond = parseCondition(searchParams.get('cond'));
  const urlDelivery = parseDelivery(searchParams.get('delivery'));
  const urlMin = searchParams.get('min') ?? '';
  const urlMax = searchParams.get('max') ?? '';
  const urlSort = parseSort(searchParams.get('sort'));

  const [queryInput, setQueryInput] = useState(urlQuery);

  useEffect(() => {
    document.title = 'Explorar catálogo • APEX Pro';
  }, []);

  // Keep input aligned when user navigates back/forward
  useEffect(() => {
    setQueryInput(urlQuery);
  }, [urlQuery]);

  // 300ms debounce syncing queryInput -> URL ?q=...
  useEffect(() => {
    const trimmed = queryInput.trim();
    if (trimmed === urlQuery.trim()) return;

    const timer = window.setTimeout(() => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (trimmed) next.set('q', trimmed);
          else next.delete('q');
          return next;
        },
        { replace: true },
      );
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [queryInput, urlQuery, setSearchParams]);

  function updateParam(key: string, value: string | null) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value && value.trim().length > 0) next.set(key, value.trim());
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  function clearAllFilters() {
    setQueryInput('');
    setSearchParams({}, { replace: true });
  }

  const minPriceMinor = urlMin ? parseDollarsToMinor(urlMin) : null;
  const maxPriceMinor = urlMax ? parseDollarsToMinor(urlMax) : null;

  const categoriesQuery = useCategoriesQuery();
  const searchQuery = useSearchProductsInfiniteQuery({
    query: urlQuery,
    categorySlug: urlCat,
    condition: urlCond,
    deliveryMode: urlDelivery,
    minPriceMinor,
    maxPriceMinor,
    sort: urlSort,
  });

  const likesQuery = useProductLikesQuery(user?.id);
  const toggleLikeMutation = useToggleLikeMutation(user?.id);

  const likedSet = likesQuery.data ?? new Set<string>();
  const products = searchQuery.data?.pages.flat() ?? [];

  const activeFilterCount = [
    urlCat,
    urlCond,
    urlDelivery,
    urlMin,
    urlMax,
    urlSort !== 'recent' ? urlSort : null,
  ].filter(Boolean).length;

  const hasAnyFilter = Boolean(urlQuery) || activeFilterCount > 0;

  function handleToggleLike(productId: string, isCurrentlyLiked: boolean) {
    if (!user) {
      guestGate.openGate('like');
      return;
    }
    toggleLikeMutation.mutate({ productId, isCurrentlyLiked });
  }

  return (
    <div className="space-y-6">
      {/* Header + Search Input */}
      <div className="space-y-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Explorar catálogo
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Búsqueda inteligente en español (sin tildes ni errores menores) con filtros
            combinables.
          </p>
        </div>

        <div className="flex gap-2.5">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              id="explore-search-input"
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Buscar celulares, tenis, consolas, ciudad o marca..."
              className="h-12 w-full rounded-xl border border-border-subtle bg-surface-elevated pr-10 pl-10 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-apex-500 focus:outline-none"
            />
            {queryInput && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => {
                  setQueryInput('');
                  updateParam('q', null);
                }}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-text-muted hover:bg-surface-muted hover:text-text-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowMobileFilters((prev) => !prev)}
            className="inline-flex h-12 shrink-0 items-center gap-2 rounded-xl border border-border-strong bg-surface-elevated px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-muted lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4 text-apex-400" aria-hidden="true" />
            <span>Filtros</span>
            {activeFilterCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-apex-500 px-1.5 text-[11px] font-bold text-surface-base">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Category Chips */}
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <button
            type="button"
            onClick={() => updateParam('cat', null)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              urlCat === null
                ? 'border-apex-500 bg-apex-500/15 text-apex-400'
                : 'border-border-subtle bg-surface-elevated text-text-secondary hover:border-border-strong hover:text-text-primary'
            }`}
          >
            Todas
          </button>
          {(categoriesQuery.data ?? []).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => updateParam('cat', urlCat === cat.slug ? null : cat.slug)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                urlCat === cat.slug
                  ? 'border-apex-500 bg-apex-500/15 text-apex-400'
                  : 'border-border-subtle bg-surface-elevated text-text-secondary hover:border-border-strong hover:text-text-primary'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Filters Bar */}
      <section
        aria-label="Filtros de búsqueda"
        className={`rounded-2xl border border-border-subtle bg-surface-elevated p-4 ${
          showMobileFilters ? 'block' : 'hidden lg:block'
        }`}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label
              htmlFor="filter-condition"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Condición
            </label>
            <select
              id="filter-condition"
              value={urlCond ?? ''}
              onChange={(e) => updateParam('cond', e.target.value || null)}
              className="h-10 w-full rounded-xl border border-border-subtle bg-surface-base px-3 text-xs text-text-primary focus:border-apex-500 focus:outline-none"
            >
              <option value="">Todas</option>
              {PRODUCT_CONDITIONS.map((cond) => (
                <option key={cond} value={cond}>
                  {CONDITION_LABELS[cond]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-delivery"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Entrega
            </label>
            <select
              id="filter-delivery"
              value={urlDelivery ?? ''}
              onChange={(e) => updateParam('delivery', e.target.value || null)}
              className="h-10 w-full rounded-xl border border-border-subtle bg-surface-base px-3 text-xs text-text-primary focus:border-apex-500 focus:outline-none"
            >
              <option value="">Todas</option>
              <option value="pickup">Entrega personal</option>
              <option value="shipping">Envío</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-min-price"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Precio mín. (USD)
            </label>
            <input
              id="filter-min-price"
              type="text"
              inputMode="decimal"
              value={urlMin}
              onChange={(e) => updateParam('min', e.target.value)}
              placeholder="0"
              className="h-10 w-full rounded-xl border border-border-subtle bg-surface-base px-3 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filter-max-price"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Precio máx. (USD)
            </label>
            <input
              id="filter-max-price"
              type="text"
              inputMode="decimal"
              value={urlMax}
              onChange={(e) => updateParam('max', e.target.value)}
              placeholder="Sin tope"
              className="h-10 w-full rounded-xl border border-border-subtle bg-surface-base px-3 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filter-sort"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Ordenar por
            </label>
            <select
              id="filter-sort"
              value={urlSort}
              onChange={(e) => updateParam('sort', e.target.value)}
              className="h-10 w-full rounded-xl border border-border-subtle bg-surface-base px-3 text-xs text-text-primary focus:border-apex-500 focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasAnyFilter && (
          <div className="mt-3 flex justify-end border-t border-border-subtle pt-3">
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-apex-400 hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Limpiar filtros
            </button>
          </div>
        )}
      </section>

      {/* Results */}
      {searchQuery.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="animate-pulse overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated"
            >
              <div className="aspect-[4/5] bg-surface-muted" />
              <div className="space-y-2 p-3">
                <div className="h-5 w-1/2 rounded bg-surface-muted" />
                <div className="h-3.5 w-full rounded bg-surface-muted" />
                <div className="h-3 w-2/3 rounded bg-surface-muted" />
              </div>
            </div>
          ))}
        </div>
      ) : searchQuery.isError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-red-500/40 bg-red-500/10 p-5 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
          <div>
            <p className="font-semibold text-text-primary">Error al buscar productos</p>
            <p className="mt-1 text-xs">{searchQuery.error.message}</p>
          </div>
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-strong bg-surface-elevated px-4 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-text-muted">
            <PackageSearch className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-text-primary">
              No encontramos resultados
            </h2>
            <p className="mt-1 max-w-sm text-xs text-text-secondary">
              Prueba con menos filtros, otra categoría o un término más general.
            </p>
          </div>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-1 inline-flex h-10 items-center gap-1.5 rounded-xl bg-apex-500 px-4 text-xs font-semibold text-surface-base transition-colors hover:bg-apex-600"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Ver todo el catálogo
            </button>
          )}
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

          {searchQuery.hasNextPage && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={searchQuery.isFetchingNextPage}
                onClick={() => void searchQuery.fetchNextPage()}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-border-strong bg-surface-elevated px-6 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-muted disabled:opacity-50"
              >
                {searchQuery.isFetchingNextPage && (
                  <Loader2 className="h-4 w-4 animate-spin text-apex-400" aria-hidden="true" />
                )}
                <span>
                  {searchQuery.isFetchingNextPage ? 'Cargando...' : 'Cargar más'}
                </span>
              </button>
            </div>
          )}
        </>
      )}

      <GuestGateModal action={guestGate.action} onClose={guestGate.closeGate} />
    </div>
  );
}
