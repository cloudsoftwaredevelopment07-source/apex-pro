import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  Package,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import type {
  ChatImagePayload,
  DisputeResolution,
} from '../../../lib/database.types';
import { formatMinorCurrency, parseDollarsToMinor } from '../../../lib/money';
import { formatUsernameHandle, isSafeUrl } from '../../../lib/sanitize';
import { ChatImageBubble } from '../../chat/components/ChatImageBubble';
import { DisputeEvidenceThumb } from '../../disputes/DisputeEvidenceThumb';
import { useDisputeEvidenceQuery } from '../../disputes/queries';
import {
  DISPUTE_REASON_LABELS,
  DISPUTE_RESOLUTION_LABELS,
  DISPUTE_STATUS_META,
  formatSlaRemaining,
} from '../../disputes/sla';
import { LedgerAuditModal } from '../../orders/components/LedgerAuditModal';
import {
  useShippingProofSignedUrlQuery,
} from '../../orders/queries';
import {
  useAdminDisputesQuery,
  useAdminOrderChatMessagesQuery,
  useAdminResolveDisputeMutation,
  type AdminDisputeRecord,
  type AdminDisputesFilter,
} from '../queries';

const RESOLUTION_OPTIONS: readonly {
  value: DisputeResolution;
  title: string;
  desc: string;
}[] = [
  {
    value: 'release_to_seller',
    title: 'Liberar al vendedor',
    desc: 'Transfiere el neto al vendedor y registra comisión en Libro Mayor.',
  },
  {
    value: 'refund_buyer',
    title: 'Reembolsar 100 % al comprador',
    desc: 'Revierte el total pagado de Pago Protegido hacia clearing.',
  },
  {
    value: 'partial_refund',
    title: 'Reembolso parcial',
    desc: 'Divide el total retenido entre reembolso al comprador y pago al vendedor.',
  },
];

export function AdminDisputesWarRoom({ enabled }: { enabled: boolean }) {
  const [filter, setFilter] = useState<AdminDisputesFilter>('open');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [resolution, setResolution] = useState<DisputeResolution>('release_to_seller');
  const [partialRefundText, setPartialRefundText] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [auditTarget, setAuditTarget] = useState<{
    orderId: string;
    orderNumber: string;
  } | null>(null);

  const disputesQuery = useAdminDisputesQuery(filter, enabled);
  const resolveMutation = useAdminResolveDisputeMutation();

  const disputes = disputesQuery.data ?? [];
  const selectedDispute: AdminDisputeRecord | null = useMemo(() => {
    if (disputes.length === 0) return null;
    if (selectedId) {
      const found = disputes.find((d) => d.id === selectedId);
      if (found) return found;
    }
    return disputes[0] ?? null;
  }, [disputes, selectedId]);

  const evidenceQuery = useDisputeEvidenceQuery(
    selectedDispute?.id,
    enabled && Boolean(selectedDispute),
  );
  const orderChatQuery = useAdminOrderChatMessagesQuery(
    selectedDispute?.order ?? null,
    enabled && Boolean(selectedDispute?.order),
  );
  const proofUrlQuery = useShippingProofSignedUrlQuery(
    selectedDispute?.order?.shipping_proof_path ?? null,
    enabled && Boolean(selectedDispute?.order?.shipping_proof_path),
  );

  useEffect(() => {
    if (!enabled) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [enabled]);

  useEffect(() => {
    setFormError(null);
    setPartialRefundText('');
    setResolutionNotes('');
    setResolution('release_to_seller');
  }, [selectedDispute?.id]);

  const selectedOrder = selectedDispute?.order ?? null;
  const totalBuyerMinor = selectedOrder
    ? Math.trunc(Number(selectedOrder.total_buyer_minor))
    : 0;
  const currencyCode = selectedOrder?.currency_code ?? 'USD';

  const parsedPartialMinor =
    resolution === 'partial_refund' ? parseDollarsToMinor(partialRefundText) : null;
  const partialError =
    resolution === 'partial_refund' && partialRefundText.trim() !== ''
      ? parsedPartialMinor === null
        ? 'Ingresa un monto válido mayor a $0.00.'
        : parsedPartialMinor >= totalBuyerMinor
          ? `Debe ser menor al total pagado (${formatMinorCurrency(totalBuyerMinor, currencyCode)}).`
          : null
      : null;

  const sellerSharePreviewMinor =
    resolution === 'partial_refund' &&
    parsedPartialMinor !== null &&
    parsedPartialMinor < totalBuyerMinor
      ? totalBuyerMinor - parsedPartialMinor
      : 0;

  async function handleResolveSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedDispute || !selectedOrder) return;
    setFormError(null);
    setFeedback(null);

    if (resolutionNotes.trim().length < 8) {
      setFormError('Redacta una justificación de al menos 8 caracteres.');
      return;
    }

    if (resolution === 'partial_refund') {
      if (parsedPartialMinor === null || parsedPartialMinor >= totalBuyerMinor) {
        setFormError(
          `El reembolso parcial debe estar entre $0.01 y menos de ${formatMinorCurrency(totalBuyerMinor, currencyCode)}.`,
        );
        return;
      }
    }

    try {
      const result = await resolveMutation.mutateAsync({
        disputeId: selectedDispute.id,
        resolution,
        resolutionNotes: resolutionNotes.trim(),
        refundMinor: resolution === 'partial_refund' ? parsedPartialMinor : null,
      });
      setFeedback(
        `Disputa de orden ${selectedOrder.order_number} resuelta: ${DISPUTE_RESOLUTION_LABELS[result.resolution]}. Asiento contable inmutable registrado.`,
      );
      setResolutionNotes('');
      setPartialRefundText('');
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo emitir la resolución.',
      );
    }
  }

  return (
    <div className="space-y-4">
      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filtrar disputas"
          className="inline-flex rounded-xl border border-border-subtle bg-surface-elevated p-1"
        >
          {(
            [
              { id: 'open', label: 'Abiertas' },
              { id: 'resolved', label: 'Resueltas' },
              { id: 'all', label: 'Todas' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={`h-8 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                filter === item.id
                  ? 'bg-apex-500 text-surface-base'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-text-muted">
          {disputes.length} {disputes.length === 1 ? 'disputa' : 'disputas'} en vista
        </span>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-apex-500/40 bg-apex-500/10 p-3.5 text-xs font-medium text-emerald-100"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-apex-400" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Horizontal / Wrap Selector Strip */}
      {disputesQuery.isLoading ? (
        <div className="flex min-h-[220px] items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-elevated text-sm text-text-secondary">
          <Loader2 className="h-5 w-5 animate-spin text-apex-400" aria-hidden="true" />
          <span>Cargando sala de disputas...</span>
        </div>
      ) : disputesQuery.isError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/40 bg-red-500/10 p-5 text-sm text-red-200"
        >
          {disputesQuery.error.message}
        </div>
      ) : disputes.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong bg-surface-elevated px-4 py-14 text-center">
          <Scale className="h-8 w-8 text-text-muted" aria-hidden="true" />
          <p className="text-sm font-semibold text-text-primary">
            {filter === 'open'
              ? 'No hay disputas abiertas'
              : 'No hay disputas en este filtro'}
          </p>
          <p className="max-w-sm text-xs text-text-secondary">
            Las nuevas disputas aparecerán aquí en tiempo real mediante el canal privado
            admin:live.
          </p>
        </div>
      ) : (
        <>
          <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
            {disputes.map((d) => {
              const isSelected = selectedDispute?.id === d.id;
              const sla = formatSlaRemaining(d.sla_due_at, nowMs);
              const isOverdueOpen = d.status !== 'resolved' && sla.isOverdue;

              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedId(d.id)}
                  className={`flex min-w-[230px] shrink-0 flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors ${
                    isSelected
                      ? isOverdueOpen
                        ? 'border-red-500 bg-red-500/15'
                        : 'border-apex-500 bg-apex-500/10'
                      : isOverdueOpen
                        ? 'border-red-500/45 bg-red-500/5 hover:border-red-400'
                        : 'border-border-subtle bg-surface-elevated hover:border-border-strong'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-text-primary">
                      {d.order?.order_number ?? d.order_id.slice(0, 8)}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${DISPUTE_STATUS_META[d.status].badgeClass}`}
                    >
                      {DISPUTE_STATUS_META[d.status].label}
                    </span>
                  </div>
                  <p className="truncate text-xs font-medium text-text-secondary">
                    {DISPUTE_REASON_LABELS[d.reason]}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="truncate text-text-muted">
                      {formatUsernameHandle(d.buyer?.username)} vs{' '}
                      {formatUsernameHandle(d.seller?.username)}
                    </span>
                    {d.status !== 'resolved' ? (
                      <span
                        className={`shrink-0 font-semibold ${
                          sla.isOverdue
                            ? 'text-red-400'
                            : sla.isUrgent
                              ? 'text-amber-300'
                              : 'text-sky-300'
                        }`}
                      >
                        {sla.label}
                      </span>
                    ) : (
                      <span className="shrink-0 font-semibold text-apex-400">
                        {d.resolution === 'refund_buyer'
                          ? 'Reembolso'
                          : d.resolution === 'partial_refund'
                            ? 'Parcial'
                            : 'Liberada'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 3-Panel War Room */}
          {selectedDispute && selectedOrder && (
            <div className="grid gap-4 xl:grid-cols-12">
              {/* PANEL 1: Orden y Evidencias */}
              <section
                aria-label="Orden y evidencias"
                className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-surface-elevated p-4 xl:col-span-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-3">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-text-primary">
                    <Package className="h-4 w-4 text-apex-400" aria-hidden="true" />
                    1. Orden y Evidencias
                  </h3>
                  <span className="font-mono text-xs font-semibold text-apex-400">
                    {selectedOrder.order_number}
                  </span>
                </div>

                {/* Frozen Order Snapshot */}
                <div className="space-y-2 rounded-xl border border-border-subtle bg-surface-base p-3 text-xs">
                  {selectedOrder.order_items.map((item) => {
                    const snap = item.product_snapshot;
                    const thumb = isSafeUrl(snap?.cover_thumb_url)
                      ? snap.cover_thumb_url
                      : null;
                    return (
                      <div key={item.id} className="flex items-center gap-2.5">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={snap?.title || 'Producto'}
                            className="h-11 w-11 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-text-muted">
                            <Package className="h-4 w-4" aria-hidden="true" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-text-primary">
                            {snap?.title || 'Artículo'}
                          </p>
                          <p className="text-[11px] text-text-muted">
                            {item.quantity} ×{' '}
                            {formatMinorCurrency(item.unit_price_minor, currencyCode)}
                          </p>
                        </div>
                      </div>
                    );
                  })}

                  <dl className="mt-2 space-y-1 border-t border-border-subtle pt-2 text-[11px]">
                    <div className="flex justify-between text-text-secondary">
                      <dt>Comprador</dt>
                      <dd className="font-semibold text-text-primary">
                        {formatUsernameHandle(selectedDispute.buyer?.username)}
                      </dd>
                    </div>
                    <div className="flex justify-between text-text-secondary">
                      <dt>Vendedor</dt>
                      <dd className="font-semibold text-text-primary">
                        {formatUsernameHandle(selectedDispute.seller?.username)}
                      </dd>
                    </div>
                    <div className="flex justify-between text-text-secondary">
                      <dt>Total pagado (retenido)</dt>
                      <dd className="font-mono font-bold text-apex-400">
                        {formatMinorCurrency(selectedOrder.total_buyer_minor, currencyCode)}
                      </dd>
                    </div>
                    <div className="flex justify-between text-text-secondary">
                      <dt>Neto vendedor (sin disputa)</dt>
                      <dd className="font-mono text-text-primary">
                        {formatMinorCurrency(selectedOrder.seller_net_minor, currencyCode)}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Initial Report */}
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/5 p-3 text-xs">
                  <p className="font-semibold text-orange-300">
                    {DISPUTE_REASON_LABELS[selectedDispute.reason]} ·{' '}
                    {formatUsernameHandle(selectedDispute.opener?.username)}
                  </p>
                  <p className="mt-1.5 whitespace-pre-line text-text-secondary">
                    {selectedDispute.description}
                  </p>
                </div>

                {/* Shipping Proof Photo (order-proofs) */}
                {selectedOrder.shipping_proof_path && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Foto de empaque (order-proofs)
                    </p>
                    {proofUrlQuery.isLoading ? (
                      <div className="flex h-28 items-center justify-center rounded-xl bg-surface-base">
                        <Loader2 className="h-4 w-4 animate-spin text-apex-400" aria-hidden="true" />
                      </div>
                    ) : proofUrlQuery.data ? (
                      <a
                        href={proofUrlQuery.data}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block overflow-hidden rounded-xl border border-border-subtle"
                      >
                        <img
                          src={proofUrlQuery.data}
                          alt="Foto de empaque del vendedor"
                          className="h-32 w-full object-cover"
                        />
                      </a>
                    ) : (
                      <p className="text-[11px] text-text-muted">No disponible.</p>
                    )}
                    {selectedOrder.shipping_carrier && (
                      <p className="text-[11px] text-text-muted">
                        {selectedOrder.shipping_carrier} · Guía:{' '}
                        <span className="font-mono text-text-secondary">
                          {selectedOrder.shipping_tracking_code}
                        </span>
                      </p>
                    )}
                  </div>
                )}

                {/* Dispute Evidence Gallery */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    Descargos y evidencias ({evidenceQuery.data?.length ?? 0})
                  </p>
                  {evidenceQuery.isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-apex-400" aria-hidden="true" />
                  ) : (evidenceQuery.data?.length ?? 0) === 0 ? (
                    <p className="rounded-xl border border-dashed border-border-strong p-3 text-center text-[11px] text-text-muted">
                      Sin evidencias adjuntas aún.
                    </p>
                  ) : (
                    <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                      {(evidenceQuery.data ?? []).map((ev) => (
                        <li
                          key={ev.id}
                          className="rounded-xl border border-border-subtle bg-surface-base p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <strong className="text-text-primary">
                              {formatUsernameHandle(ev.submitter?.username)} (
                              {ev.submitted_by === selectedDispute.buyer_id
                                ? 'Comprador'
                                : ev.submitted_by === selectedDispute.seller_id
                                  ? 'Vendedor'
                                  : 'Admin'}
                              )
                            </strong>
                            <span className="text-text-muted">
                              {new Date(ev.created_at).toLocaleDateString('es-NI')}
                            </span>
                          </div>
                          {ev.note && (
                            <p className="mt-1 whitespace-pre-line text-text-secondary">
                              {ev.note}
                            </p>
                          )}
                          {ev.storage_path && (
                            <div className="mt-2">
                              <DisputeEvidenceThumb
                                storagePath={ev.storage_path}
                                alt={`Evidencia de ${formatUsernameHandle(ev.submitter?.username)}`}
                              />
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              {/* PANEL 2: Chat de la Orden */}
              <section
                aria-label="Chat de la orden"
                className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface-elevated p-4 xl:col-span-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-3">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-text-primary">
                    <MessageCircle className="h-4 w-4 text-apex-400" aria-hidden="true" />
                    2. Chat de la Orden
                  </h3>
                  <span className="text-[11px] text-text-muted">
                    {orderChatQuery.data?.messages.length ?? 0} mensajes
                  </span>
                </div>

                {orderChatQuery.isLoading ? (
                  <div className="flex min-h-[240px] items-center justify-center gap-2 text-xs text-text-secondary">
                    <Loader2 className="h-4 w-4 animate-spin text-apex-400" aria-hidden="true" />
                    <span>Cargando conversación...</span>
                  </div>
                ) : orderChatQuery.isError ? (
                  <p className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200">
                    {orderChatQuery.error.message}
                  </p>
                ) : (orderChatQuery.data?.messages.length ?? 0) === 0 ? (
                  <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong bg-surface-base p-6 text-center text-xs text-text-muted">
                    <MessageCircle className="h-6 w-6" aria-hidden="true" />
                    <span>No hay mensajes registrados asociados a esta orden.</span>
                  </div>
                ) : (
                  <ul className="max-h-[540px] flex-1 space-y-2.5 overflow-y-auto pr-1">
                    {(orderChatQuery.data?.messages ?? []).map((msg) => {
                      const isBuyerMsg = msg.sender_id === selectedDispute.buyer_id;
                      const imgPayload = msg.payload as ChatImagePayload;
                      return (
                        <li
                          key={msg.id}
                          className={`rounded-xl border p-3 text-xs ${
                            msg.flagged_risk
                              ? 'border-amber-500/60 bg-amber-500/15'
                              : isBuyerMsg
                                ? 'border-sky-500/25 bg-sky-500/5'
                                : 'border-apex-500/25 bg-apex-500/5'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-text-primary">
                              {formatUsernameHandle(msg.sender?.username) || '@usuario'}
                              <span className="rounded bg-surface-base/80 px-1.5 py-0.5 text-[9px] uppercase text-text-muted">
                                {isBuyerMsg ? 'Comprador' : 'Vendedor'}
                              </span>
                            </span>
                            <span className="font-mono text-text-muted">
                              #{msg.seq} ·{' '}
                              {new Date(msg.created_at).toLocaleString('es-NI', {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              })}
                            </span>
                          </div>

                          {msg.flagged_risk && (
                            <p className="mt-1.5 inline-flex items-center gap-1 rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-200">
                              <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                              Mensaje marcado por escudo anti-phishing
                            </p>
                          )}

                          {msg.message_type === 'image' && imgPayload.storage_path && (
                            <div className="mt-2">
                              <ChatImageBubble
                                storagePath={imgPayload.storage_path}
                                alt={msg.body || 'Imagen adjunta en chat'}
                              />
                            </div>
                          )}

                          {msg.body && (
                            <p className="mt-1.5 whitespace-pre-line leading-relaxed text-text-secondary">
                              {msg.body}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* PANEL 3: Resolución Contable */}
              <section
                aria-label="Resolución contable"
                className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-surface-elevated p-4 xl:col-span-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-3">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-text-primary">
                    <Scale className="h-4 w-4 text-apex-400" aria-hidden="true" />
                    3. Resolución Contable
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setAuditTarget({
                        orderId: selectedOrder.id,
                        orderNumber: selectedOrder.order_number,
                      })
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border-subtle bg-surface-base px-2.5 text-[11px] font-semibold text-text-secondary hover:border-apex-500/40 hover:text-apex-400"
                  >
                    <BookOpenCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Auditar asiento ($0.00)
                  </button>
                </div>

                {/* SLA Status */}
                {(() => {
                  const sla = formatSlaRemaining(selectedDispute.sla_due_at, nowMs);
                  if (selectedDispute.status === 'resolved' && selectedDispute.resolution) {
                    return (
                      <div className="space-y-3 rounded-xl border border-apex-500/40 bg-apex-500/10 p-4 text-xs">
                        <p className="flex items-center gap-2 font-display text-sm font-bold text-apex-400">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Caso resuelto
                        </p>
                        <p className="font-semibold text-text-primary">
                          {DISPUTE_RESOLUTION_LABELS[selectedDispute.resolution]}
                        </p>
                        {selectedDispute.refund_minor !== null &&
                          selectedDispute.refund_minor > 0 && (
                            <p className="font-mono text-emerald-100">
                              Reembolso:{' '}
                              {formatMinorCurrency(
                                selectedDispute.refund_minor,
                                currencyCode,
                              )}
                            </p>
                          )}
                        <p className="whitespace-pre-line rounded-lg border border-apex-500/20 bg-surface-base/80 p-3 text-text-secondary">
                          {selectedDispute.resolution_notes}
                        </p>
                        <p className="flex items-center gap-1.5 text-[11px] text-text-muted">
                          <ShieldCheck className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                          Por {formatUsernameHandle(selectedDispute.resolver?.username)}
                          {selectedDispute.resolved_at
                            ? ` · ${new Date(selectedDispute.resolved_at).toLocaleString('es-NI')}`
                            : ''}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <>
                      <div
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                          sla.isOverdue
                            ? 'border-red-500/45 bg-red-500/15 text-red-300'
                            : sla.isUrgent
                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                              : 'border-sky-500/35 bg-sky-500/10 text-sky-300'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-4 w-4" aria-hidden="true" />
                          {sla.label}
                        </span>
                        <span className="font-mono text-[10px] opacity-80">
                          Vence{' '}
                          {new Date(selectedDispute.sla_due_at).toLocaleString('es-NI', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                      </div>

                      <form
                        onSubmit={(e) => void handleResolveSubmit(e)}
                        className="space-y-4"
                      >
                        <fieldset className="space-y-2">
                          <legend className="mb-1 text-xs font-semibold text-text-secondary">
                            Selecciona el fallo definitivo
                          </legend>
                          {RESOLUTION_OPTIONS.map((opt) => (
                            <label
                              key={opt.value}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                                resolution === opt.value
                                  ? 'border-apex-500 bg-apex-500/10'
                                  : 'border-border-subtle bg-surface-base hover:border-border-strong'
                              }`}
                            >
                              <input
                                type="radio"
                                name="dispute-resolution"
                                value={opt.value}
                                checked={resolution === opt.value}
                                onChange={() => {
                                  setResolution(opt.value);
                                  setFormError(null);
                                }}
                                className="mt-0.5 accent-[#00A86B]"
                              />
                              <span>
                                <strong className="block text-text-primary">
                                  {opt.title}
                                </strong>
                                <span className="text-[11px] text-text-muted">
                                  {opt.desc}
                                </span>
                              </span>
                            </label>
                          ))}
                        </fieldset>

                        {resolution === 'partial_refund' && (
                          <div className="space-y-2 rounded-xl border border-amber-500/30 bg-surface-base p-3.5 text-xs">
                            <label
                              htmlFor="partial-refund-input"
                              className="block font-semibold text-text-secondary"
                            >
                              Monto a reembolsar al comprador ({currencyCode})
                            </label>
                            <input
                              id="partial-refund-input"
                              type="text"
                              inputMode="decimal"
                              value={partialRefundText}
                              onKeyDown={(e) => {
                                if (
                                  e.key === '-' ||
                                  e.key === '+' ||
                                  e.key === 'e' ||
                                  e.key === 'E'
                                ) {
                                  e.preventDefault();
                                }
                              }}
                              onChange={(e) => {
                                setPartialRefundText(
                                  e.target.value.replace(/[-+eE]/g, ''),
                                );
                                if (formError) setFormError(null);
                              }}
                              placeholder={`Menor a ${formatMinorCurrency(totalBuyerMinor, currencyCode)}`}
                              className="h-10 w-full rounded-xl border border-border-subtle bg-surface-elevated px-3 font-mono text-sm text-text-primary focus:border-apex-500 focus:outline-none"
                            />
                            {partialError ? (
                              <p className="text-[11px] text-red-400">{partialError}</p>
                            ) : (
                              parsedPartialMinor !== null && (
                                <dl className="space-y-1 border-t border-border-subtle pt-2 text-[11px]">
                                  <div className="flex justify-between">
                                    <dt className="text-text-muted">
                                      Reembolso comprador
                                    </dt>
                                    <dd className="font-mono font-bold text-amber-300">
                                      {formatMinorCurrency(
                                        parsedPartialMinor,
                                        currencyCode,
                                      )}
                                    </dd>
                                  </div>
                                  <div className="flex justify-between">
                                    <dt className="text-text-muted">
                                      Pago vendedor (clearing balanceado)
                                    </dt>
                                    <dd className="font-mono font-bold text-apex-400">
                                      {formatMinorCurrency(
                                        sellerSharePreviewMinor,
                                        currencyCode,
                                      )}
                                    </dd>
                                  </div>
                                </dl>
                              )
                            )}
                          </div>
                        )}

                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-xs">
                            <label
                              htmlFor="resolution-notes"
                              className="font-medium text-text-secondary"
                            >
                              Justificación oficial (mín. 8 caracteres)
                            </label>
                            <span className="tabular-nums text-[11px] text-text-muted">
                              {resolutionNotes.length}/2000
                            </span>
                          </div>
                          <textarea
                            id="resolution-notes"
                            rows={4}
                            maxLength={2000}
                            required
                            value={resolutionNotes}
                            onChange={(e) => {
                              setResolutionNotes(e.target.value);
                              if (formError) setFormError(null);
                            }}
                            placeholder="Redacta el fundamento del fallo basándote en las evidencias y el historial del chat..."
                            className="w-full rounded-xl border border-border-subtle bg-surface-base px-3.5 py-2.5 text-xs text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none"
                          />
                        </div>

                        {formError && (
                          <p
                            role="alert"
                            className="flex items-start gap-1.5 text-xs text-red-400"
                          >
                            <AlertCircle
                              className="mt-0.5 h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{formError}</span>
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={
                            resolveMutation.isPending ||
                            resolutionNotes.trim().length < 8 ||
                            Boolean(partialError) ||
                            (resolution === 'partial_refund' &&
                              parsedPartialMinor === null)
                          }
                          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-4 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {resolveMutation.isPending && (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          )}
                          Emitir fallo y registrar asiento
                        </button>
                      </form>
                    </>
                  );
                })()}
              </section>
            </div>
          )}
        </>
      )}

      <LedgerAuditModal
        orderId={auditTarget?.orderId ?? null}
        orderNumber={auditTarget?.orderNumber ?? ''}
        onClose={() => setAuditTarget(null)}
      />
    </div>
  );
}
