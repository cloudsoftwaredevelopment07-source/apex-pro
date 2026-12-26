import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  PackageCheck,
  RefreshCw,
  Truck,
} from 'lucide-react';
import type { OrderWithRelations } from '../queries';
import {
  useConfirmDeliveryReleaseMutation,
  useMarkShippingDeliveredMutation,
  useShippingProofSignedUrlQuery,
} from '../queries';

function formatCountdown(targetIso: string | null, nowMs: number): string | null {
  if (!targetIso) return null;
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) return null;
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return 'Ventana vencida — próxima liberación automática';

  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h restantes`;
  return `${hours}h ${minutes}m restantes`;
}

interface ShippingTrackingCardProps {
  order: OrderWithRelations;
  role: 'buyer' | 'seller';
}

export function ShippingTrackingCard({ order, role }: ShippingTrackingCardProps) {
  const proofQuery = useShippingProofSignedUrlQuery(
    order.shipping_proof_path,
    Boolean(order.shipping_proof_path),
  );
  const markDeliveredMutation = useMarkShippingDeliveredMutation();
  const confirmReleaseMutation = useConfirmDeliveryReleaseMutation();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!order.auto_release_at) return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, [order.auto_release_at]);

  const countdown = formatCountdown(order.auto_release_at, nowMs);
  const isDeliveredStage = order.status === 'delivered_confirmed';

  async function handleMarkDelivered() {
    setActionError(null);
    try {
      await markDeliveredMutation.mutateAsync(order.id);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo actualizar el estado.',
      );
    }
  }

  async function handleConfirmReceipt() {
    setActionError(null);
    try {
      await confirmReleaseMutation.mutateAsync(order.id);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo confirmar la recepción.',
      );
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-indigo-300">
          <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Seguimiento de envío acordado</span>
        </div>

        {countdown && (
          <span className="inline-flex items-center gap-1 rounded-full border border-purple-500/35 bg-purple-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-purple-200">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {isDeliveredStage ? `48 h: ${countdown}` : `Auto-cierre: ${countdown}`}
          </span>
        )}
      </div>

      <dl className="grid gap-2 sm:grid-cols-2">
        <div>
          <dt className="text-text-muted">Empresa / mensajería</dt>
          <dd className="mt-0.5 font-semibold text-text-primary">
            {order.shipping_carrier || '—'}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Guía / referencia</dt>
          <dd className="mt-0.5 font-mono font-semibold text-text-primary">
            {order.shipping_tracking_code || '—'}
          </dd>
        </div>
      </dl>

      {/* Private sealed package photo via Signed URL */}
      {order.shipping_proof_path && (
        <div className="rounded-xl border border-border-subtle bg-surface-base p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-medium text-text-secondary">
              Foto del paquete sellado (URL firmada temporal)
            </span>
            <button
              type="button"
              onClick={() => void proofQuery.refetch()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-apex-400 hover:underline"
            >
              <RefreshCw
                className={`h-3 w-3 ${proofQuery.isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Renovar enlace
            </button>
          </div>

          {proofQuery.isLoading ? (
            <div className="flex items-center gap-2 py-3 text-text-muted">
              <Loader2 className="h-4 w-4 animate-spin text-apex-400" aria-hidden="true" />
              Generando enlace seguro...
            </div>
          ) : proofQuery.data ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <img
                src={proofQuery.data}
                alt="Evidencia del paquete sellado"
                loading="lazy"
                className="h-32 w-full rounded-lg border border-border-subtle object-cover sm:w-44"
              />
              <a
                href={proofQuery.data}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-apex-400 hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Abrir foto completa
              </a>
            </div>
          ) : (
            <p className="text-amber-300">
              No se pudo cargar la foto de empaque. Usa «Renovar enlace».
            </p>
          )}
        </div>
      )}

      {actionError && (
        <p role="alert" className="flex items-center gap-1.5 text-red-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {actionError}
        </p>
      )}

      {/* Role-specific actions */}
      {role === 'buyer' &&
        (order.status === 'shipped' || order.status === 'delivered_confirmed') && (
          <button
            type="button"
            disabled={confirmReleaseMutation.isPending}
            onClick={() => void handleConfirmReceipt()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-apex-500 px-4 text-xs font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:opacity-50"
          >
            {confirmReleaseMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Confirmar recepción y liberar pago</span>
          </button>
        )}

      {role === 'seller' && order.status === 'shipped' && (
        <button
          type="button"
          disabled={markDeliveredMutation.isPending}
          onClick={() => void handleMarkDelivered()}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-apex-500/40 bg-apex-500/15 px-4 text-xs font-semibold text-apex-400 transition-colors hover:bg-apex-500/25 disabled:opacity-50"
        >
          {markDeliveredMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <PackageCheck className="h-4 w-4" aria-hidden="true" />
          )}
          <span>Marcar paquete entregado (inicia ventana 48 h)</span>
        </button>
      )}
    </div>
  );
}
