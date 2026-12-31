import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Archive,
  Ban,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Package,
  Search,
  X,
} from 'lucide-react';
import type { ProductStatus } from '../../../lib/database.types';
import { formatMinorCurrency } from '../../../lib/money';
import { formatUsernameHandle, isSafeUrl } from '../../../lib/sanitize';
import { STATUS_LABELS } from '../../publish/schemas';
import {
  useAdminModerateProductMutation,
  useAdminProductsQuery,
  type AdminProductRecord,
} from '../queries';

type ModerateTargetStatus = 'active' | 'archived' | 'removed';

const STATUS_BADGE_CLASSES: Record<ProductStatus, string> = {
  draft: 'border-zinc-500/35 bg-zinc-500/15 text-zinc-300',
  active: 'border-apex-500/40 bg-apex-500/15 text-apex-400',
  reserved: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  sold: 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300',
  archived: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  removed: 'border-red-500/40 bg-red-500/15 text-red-300',
};

const MODERATE_ACTION_LABEL: Record<ModerateTargetStatus, string> = {
  active: 'Reactivar',
  archived: 'Archivar',
  removed: 'Retirar',
};

export function AdminModerationTab({ enabled }: { enabled: boolean }) {
  const productsQuery = useAdminProductsQuery(enabled);
  const moderateMutation = useAdminModerateProductMutation();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductStatus>('all');
  const [target, setTarget] = useState<{
    product: AdminProductRecord;
    newStatus: ModerateTargetStatus;
  } | null>(null);
  const [reason, setReason] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setReason('');
    setModalError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !moderateMutation.isPending) setTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, moderateMutation.isPending]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (productsQuery.data ?? []).filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.seller?.username ?? '').toLowerCase().includes(q) ||
        (p.categories?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [productsQuery.data, search, statusFilter]);

  async function handleConfirmModeration(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!target) return;
    setModalError(null);
    setFeedback(null);

    if (reason.trim().length < 5) {
      setModalError('Escribe un motivo de al menos 5 caracteres.');
      return;
    }

    try {
      await moderateMutation.mutateAsync({
        productId: target.product.id,
        newStatus: target.newStatus,
        reason: reason.trim(),
      });
      setFeedback(
        `Publicación «${target.product.title}» actualizada a ${STATUS_LABELS[target.newStatus]}.`,
      );
      setTarget(null);
    } catch (err: unknown) {
      setModalError(
        err instanceof Error ? err.message : 'No se pudo moderar el producto.',
      );
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título, @vendedor o categoría..."
            className="h-10 w-full rounded-xl border border-border-subtle bg-surface-elevated pr-4 pl-10 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none"
          />
        </div>
        <select
          aria-label="Filtrar por estado"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ProductStatus)}
          className="h-10 rounded-xl border border-border-subtle bg-surface-elevated px-3 text-sm text-text-primary focus:border-apex-500 focus:outline-none"
        >
          <option value="all">Todos los estados</option>
          <option value="active">Activos</option>
          <option value="draft">Borradores</option>
          <option value="reserved">Reservados</option>
          <option value="sold">Vendidos</option>
          <option value="archived">Archivados</option>
          <option value="removed">Retirados</option>
        </select>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-apex-500/40 bg-apex-500/10 px-4 py-3 text-xs font-medium text-emerald-100"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-apex-400" aria-hidden="true" />
          {feedback}
        </div>
      )}

      {productsQuery.isLoading ? (
        <div className="flex min-h-[200px] items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-elevated text-sm text-text-secondary">
          <Loader2 className="h-5 w-5 animate-spin text-apex-400" aria-hidden="true" />
          <span>Cargando catálogo...</span>
        </div>
      ) : productsQuery.isError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/40 bg-red-500/10 p-5 text-sm text-red-200"
        >
          {productsQuery.error.message}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border-strong bg-surface-elevated p-10 text-center text-xs text-text-muted">
          No hay publicaciones que coincidan con los filtros.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-border-subtle bg-surface-muted/60 text-[11px] uppercase tracking-wider text-text-muted">
                <tr>
                  <th className="px-4 py-3">Publicación</th>
                  <th className="px-4 py-3">Vendedor</th>
                  <th className="px-4 py-3">Precio</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/70">
                {filtered.map((product) => {
                  const sorted = [...(product.product_media ?? [])].sort(
                    (a, b) => a.sort_order - b.sort_order,
                  );
                  const cover = sorted.find((m) => m.media_type === 'image') ?? sorted[0];
                  const thumb = isSafeUrl(cover?.thumb_url ?? cover?.full_url)
                    ? (cover?.thumb_url ?? cover?.full_url ?? null)
                    : null;

                  return (
                    <tr key={product.id} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt=""
                              className="h-10 w-10 shrink-0 rounded-lg border border-border-subtle object-cover"
                            />
                          ) : (
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-text-muted">
                              <Package className="h-4 w-4" aria-hidden="true" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="max-w-[220px] truncate font-semibold text-text-primary">
                              {product.title}
                            </p>
                            <p className="text-[11px] text-text-muted">
                              {product.categories?.name ?? 'Sin categoría'} · Stock:{' '}
                              {product.stock_qty}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-text-secondary">
                        {formatUsernameHandle(product.seller?.username) || '@usuario'}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-apex-400">
                        {formatMinorCurrency(product.price_minor, product.currency_code)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE_CLASSES[product.status]}`}
                        >
                          {STATUS_LABELS[product.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/p/${product.slug}`}
                            aria-label={`Ver ${product.title}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface-base text-text-secondary hover:text-text-primary"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>

                          {product.status !== 'active' && (
                            <button
                              type="button"
                              onClick={() => setTarget({ product, newStatus: 'active' })}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-apex-500/35 bg-apex-500/10 px-2.5 text-[11px] font-semibold text-apex-400 hover:bg-apex-500/20"
                            >
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              Reactivar
                            </button>
                          )}

                          {product.status !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => setTarget({ product, newStatus: 'archived' })}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
                            >
                              <Archive className="h-3 w-3" aria-hidden="true" />
                              Archivar
                            </button>
                          )}

                          {product.status !== 'removed' && (
                            <button
                              type="button"
                              onClick={() => setTarget({ product, newStatus: 'removed' })}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 text-[11px] font-semibold text-red-300 hover:bg-red-500/20"
                            >
                              <Ban className="h-3 w-3" aria-hidden="true" />
                              Retirar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Moderation Reason Modal */}
      {target && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="moderate-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !moderateMutation.isPending) {
              setTarget(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
        >
          <form
            onSubmit={(e) => void handleConfirmModeration(e)}
            className="relative w-full max-w-md space-y-4 rounded-2xl border border-border-subtle bg-surface-elevated p-5 shadow-2xl sm:p-6"
          >
            <button
              type="button"
              disabled={moderateMutation.isPending}
              onClick={() => setTarget(null)}
              aria-label="Cerrar"
              className="absolute top-4 right-4 rounded-lg p-1.5 text-text-muted hover:bg-surface-muted hover:text-text-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="pr-7">
              <h3
                id="moderate-modal-title"
                className="font-display text-lg font-bold text-text-primary"
              >
                {MODERATE_ACTION_LABEL[target.newStatus]} publicación
              </h3>
              <p className="mt-1 text-xs text-text-secondary">
                «{target.product.title}» pasará de{' '}
                <strong>{STATUS_LABELS[target.product.status]}</strong> a{' '}
                <strong>{STATUS_LABELS[target.newStatus]}</strong>. Esta acción quedará
                registrada en la bitácora inmutable.
              </p>
            </div>

            <div>
              <label
                htmlFor="moderate-reason"
                className="mb-1.5 block text-xs font-medium text-text-secondary"
              >
                Motivo obligatorio (mín. 5 caracteres)
              </label>
              <textarea
                id="moderate-reason"
                rows={3}
                maxLength={1000}
                required
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (modalError) setModalError(null);
                }}
                placeholder="Ej. Artículo prohibido, fotos engañosas o reactivado tras verificación..."
                className="w-full rounded-xl border border-border-subtle bg-surface-base px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none"
              />
            </div>

            {modalError && (
              <p role="alert" className="flex items-center gap-1.5 text-xs text-red-400">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {modalError}
              </p>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={moderateMutation.isPending}
                onClick={() => setTarget(null)}
                className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-border-strong bg-surface-muted text-xs font-semibold text-text-primary hover:bg-surface-hover"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={moderateMutation.isPending || reason.trim().length < 5}
                className={`inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold disabled:opacity-50 ${
                  target.newStatus === 'removed'
                    ? 'bg-red-500 text-white hover:bg-red-400'
                    : target.newStatus === 'archived'
                      ? 'bg-amber-500 text-surface-base hover:bg-amber-400'
                      : 'bg-apex-500 text-surface-base hover:bg-apex-600'
                }`}
              >
                {moderateMutation.isPending && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                Confirmar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
