import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Film,
  Loader2,
  MapPin,
  Package,
  PlusSquare,
  ShieldCheck,
} from 'lucide-react';
import { formatMinorCurrency } from '../../lib/money';
import { formatUsernameHandle, isSafeUrl } from '../../lib/sanitize';
import { useAuth } from '../auth/AuthProvider';
import {
  useActiveProductsQuery,
  useCategoriesQuery,
} from '../publish/queries';
import { CONDITION_LABELS } from '../publish/schemas';

export function HomePage() {
  const { user, profile } = useAuth();
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);

  const categoriesQuery = useCategoriesQuery();
  const productsQuery = useActiveProductsQuery(selectedCategoryId);

  useEffect(() => {
    document.title = 'Inicio • APEX Pro';
  }, []);

  const welcomeName = profile?.full_name?.trim() || null;
  const products = productsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];

  return (
    <div className="space-y-6">
      {/* Compact Hero */}
      <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl space-y-1.5">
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
              Publicaciones optimizadas en WebP y video corto (≤30s), sin metadatos GPS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/publicar"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
            >
              <PlusSquare className="h-4 w-4" aria-hidden="true" />
              Publicar artículo
            </Link>
            {!user && (
              <Link
                to="/auth"
                className="inline-flex h-11 items-center rounded-xl border border-border-strong bg-surface-muted px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover"
              >
                Iniciar sesión
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Category Quick Filter */}
      <section aria-label="Filtrar por categoría" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-text-primary">
            Recién publicados
          </h2>
          <Link
            to="/diagnostico"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted transition-colors hover:text-apex-400"
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Diagnóstico</span>
          </Link>
        </div>

        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <button
            type="button"
            onClick={() => setSelectedCategoryId(null)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              selectedCategoryId === null
                ? 'border-apex-500 bg-apex-500/15 text-apex-400'
                : 'border-border-subtle bg-surface-elevated text-text-secondary hover:border-border-strong hover:text-text-primary'
            }`}
          >
            Todas
          </button>

          {categories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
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

        {/* Product Grid: 2 cols mobile, 4 cols desktop */}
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
                {selectedCategoryId !== null
                  ? 'Prueba otra categoría o sé el primero en publicar en esta sección.'
                  : 'Sé el primero en subir fotos y un video corto en APEX Pro.'}
              </p>
            </div>
            <Link
              to="/publicar"
              className="mt-1 inline-flex h-10 items-center gap-2 rounded-xl bg-apex-500 px-4 text-xs font-semibold text-surface-base transition-colors hover:bg-apex-600"
            >
              <PlusSquare className="h-4 w-4" aria-hidden="true" />
              Publicar ahora
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {products.map((product) => {
              const firstImage = product.product_media.find(
                (m) => m.media_type === 'image',
              );
              const firstMedia = firstImage ?? product.product_media[0];
              const hasVideo = product.product_media.some(
                (m) => m.media_type === 'video',
              );
              const rawThumb =
                firstMedia?.media_type === 'video'
                  ? (firstMedia.poster_url ?? firstMedia.thumb_url)
                  : (firstMedia?.thumb_url ?? firstMedia?.full_url);
              const thumbSrc = isSafeUrl(rawThumb) ? rawThumb : null;
              const sellerHandle = formatUsernameHandle(product.profiles?.username);

              return (
                <article
                  key={product.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated transition-colors hover:border-border-strong"
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden bg-surface-muted">
                    {thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt={product.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-text-muted">
                        <Package className="h-8 w-8" aria-hidden="true" />
                      </div>
                    )}

                    {/* Condition badge */}
                    <span className="absolute top-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                      {CONDITION_LABELS[product.condition]}
                    </span>

                    {/* Video indicator */}
                    {hasVideo && (
                      <span
                        title="Incluye video"
                        className="absolute top-2 right-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-apex-400 backdrop-blur-sm"
                      >
                        <Film className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                    <div>
                      <p className="font-display text-base font-extrabold tabular-nums text-apex-400 sm:text-lg">
                        {formatMinorCurrency(product.price_minor, product.currency_code)}
                      </p>
                      <h3 className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug text-text-primary sm:text-sm">
                        {product.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border-subtle/70 pt-2 text-[11px] text-text-muted">
                      <span className="truncate font-medium text-text-secondary">
                        {sellerHandle || '@usuario'}
                      </span>
                      {product.city && (
                        <span className="inline-flex min-w-0 items-center gap-0.5 truncate">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{product.city}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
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
    </div>
  );
}
