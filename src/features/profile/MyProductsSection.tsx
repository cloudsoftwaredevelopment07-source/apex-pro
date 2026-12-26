import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Archive,
  Edit3,
  Film,
  Loader2,
  Package,
  PlusSquare,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { formatMinorCurrency } from '../../lib/money';
import { isSafeUrl } from '../../lib/sanitize';
import {
  useDeleteProductMutation,
  useMyProductsQuery,
  useUpdateProductStatusMutation,
  type SellerProductItem,
} from '../publish/queries';
import { CONDITION_LABELS } from '../publish/schemas';

type FilterTab = 'active' | 'draft' | 'archived';

const TABS: readonly { key: FilterTab; label: string }[] = [
  { key: 'active', label: 'Activos' },
  { key: 'draft', label: 'Borradores' },
  { key: 'archived', label: 'Archivados' },
];

export function MyProductsSection({ userId }: { userId: string }) {
  const [activeTab, setActiveTab] = useState<FilterTab>('active');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const productsQuery = useMyProductsQuery(userId);
  const statusMutation = useUpdateProductStatusMutation(userId);
  const deleteMutation = useDeleteProductMutation(userId);

  const allProducts = productsQuery.data ?? [];
  const counts: Record<FilterTab, number> = {
    active: allProducts.filter((p) => p.status === 'active').length,
    draft: allProducts.filter((p) => p.status === 'draft').length,
    archived: allProducts.filter((p) => p.status === 'archived').length,
  };

  const filtered = allProducts.filter((p) => p.status === activeTab);

  async function handleStatusChange(
    product: SellerProductItem,
    nextStatus: 'active' | 'archived',
  ) {
    setActionError(null);
    if (
      nextStatus === 'active' &&
      !product.product_media.some((m) => m.media_type === 'image')
    ) {
      setActionError(
        'Agrega al menos una foto en "Editar" antes de activar este borrador.',
      );
      return;
    }
    try {
      await statusMutation.mutateAsync({ productId: product.id, status: nextStatus });
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo actualizar el estado.',
      );
    }
  }

  async function handleDelete(product: SellerProductItem) {
    setActionError(null);
    try {
      await deleteMutation.mutateAsync({
        productId: product.id,
        mediaRows: product.product_media,
      });
      setConfirmDeleteId(null);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo eliminar la publicación.',
      );
    }
  }

  const isMutating = statusMutation.isPending || deleteMutation.isPending;

  return (
    <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-text-primary">
            Mis productos
          </h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            Administra tus artículos activos, borradores guardados y publicaciones
            archivadas.
          </p>
        </div>

        <Link
          to="/publicar"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-apex-500 px-3.5 text-xs font-semibold text-surface-base transition-colors hover:bg-apex-600"
        >
          <PlusSquare className="h-4 w-4" aria-hidden="true" />
          Publicar artículo
        </Link>
      </div>

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filtrar mis productos"
        className="mb-5 grid grid-cols-3 rounded-xl bg-surface-base p-1"
      >
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            onClick={() => {
              setActiveTab(key);
              setConfirmDeleteId(null);
              setActionError(null);
            }}
            className={`rounded-lg px-2 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === key
                ? 'bg-surface-muted text-text-primary shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {label}{' '}
            <span className="ml-1 font-mono text-[11px] text-text-muted">
              {counts[key]}
            </span>
          </button>
        ))}
      </div>

      {actionError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {productsQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-text-secondary">
          <Loader2 className="h-5 w-5 animate-spin text-apex-400" aria-hidden="true" />
          <span>Cargando tus productos...</span>
        </div>
      ) : productsQuery.isError ? (
        <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-4 text-xs text-red-200">
          {productsQuery.error instanceof Error
            ? productsQuery.error.message
            : 'No se pudieron cargar tus publicaciones.'}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong bg-surface-base px-4 py-10 text-center">
          <Package className="h-8 w-8 text-text-muted" aria-hidden="true" />
          <p className="text-sm font-medium text-text-primary">
            No tienes productos en «{TABS.find((t) => t.key === activeTab)?.label}».
          </p>
          <Link
            to="/publicar"
            className="mt-1 text-xs font-semibold text-apex-400 hover:underline"
          >
            Crear mi primera publicación
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((product) => {
            const cover = product.product_media.find((m) => m.media_type === 'image')
              ?? product.product_media[0];
            const hasVideo = product.product_media.some((m) => m.media_type === 'video');
            const rawThumb =
              cover?.media_type === 'video'
                ? (cover.poster_url ?? cover.thumb_url)
                : (cover?.thumb_url ?? cover?.full_url);
            const thumbSrc = isSafeUrl(rawThumb) ? rawThumb : null;
            const canDelete =
              product.status === 'draft' || product.status === 'archived';

            return (
              <li
                key={product.id}
                className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-base p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border-subtle bg-surface-muted">
                    {thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt={product.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-text-muted">
                        <Package className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                    {hasVideo && (
                      <span
                        title="Incluye video corto"
                        className="absolute right-1 bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-apex-400"
                      >
                        <Film className="h-3 w-3" aria-hidden="true" />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-text-primary">
                      {product.title}
                    </h3>
                    <p className="mt-0.5 font-mono text-sm font-bold text-apex-400">
                      {formatMinorCurrency(product.price_minor, product.currency_code)}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-text-muted">
                      {CONDITION_LABELS[product.condition]}
                      {product.categories?.name ? ` · ${product.categories.name}` : ''}
                      {product.city ? ` · ${product.city}` : ''}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                  <Link
                    to={`/editar/${product.id}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-surface-muted px-3 text-xs font-semibold text-text-primary transition-colors hover:bg-surface-hover"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Editar
                  </Link>

                  {product.status === 'active' ? (
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() => void handleStatusChange(product, 'archived')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-elevated px-3 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary disabled:opacity-50"
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      Archivar
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() => void handleStatusChange(product, 'active')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-apex-500/35 bg-apex-500/10 px-3 text-xs font-semibold text-apex-400 transition-colors hover:bg-apex-500/20 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reactivar
                    </button>
                  )}

                  {canDelete && (
                    confirmDeleteId === product.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => void handleDelete(product)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => setConfirmDeleteId(null)}
                          className="inline-flex h-8 items-center rounded-lg border border-border-subtle px-2.5 text-xs text-text-secondary hover:text-text-primary"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => setConfirmDeleteId(product.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Eliminar
                      </button>
                    )
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
