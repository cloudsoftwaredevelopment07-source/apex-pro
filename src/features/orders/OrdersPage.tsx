import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  FlaskConical,
  Loader2,
  MessageCircle,
  Package,
  QrCode,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatMinorCurrency } from '../../lib/money';
import { formatUsernameHandle, isSafeUrl } from '../../lib/sanitize';
import { useAuth } from '../auth/AuthProvider';
import { useGetOrCreateChatMutation } from '../chat/queries';
import { useConfirmSandboxPaymentMutation } from '../checkout/queries';
import { DisputeDetailDrawer } from '../disputes/DisputeDetailDrawer';
import { OpenDisputeModal } from '../disputes/OpenDisputeModal';
import {
  useMyDisputesByOrderQuery,
  type DisputeWithParties,
} from '../disputes/queries';
import {
  DISPUTE_RESOLUTION_LABELS,
  formatSlaRemaining,
} from '../disputes/sla';
import { useMyAuthoredReviewsQuery } from '../reviews/queries';
import { ReviewOrderModal } from '../reviews/ReviewOrderModal';
import { LedgerAuditModal } from './components/LedgerAuditModal';
import { PickupPinVerifier } from './components/PickupPinVerifier';
import { PickupQrPanel } from './components/PickupQrPanel';
import { ShippingDispatchForm } from './components/ShippingDispatchForm';
import { ShippingTrackingCard } from './components/ShippingTrackingCard';
import {
  ORDER_STATUS_META,
  useCancelPendingOrderMutation,
  useMyPurchasesQuery,
  useMySalesQuery,
  useSellerLedgerSummaryQuery,
  type OrderWithRelations,
} from './queries';

type OrdersTab = 'purchases' | 'sales';

const HELD_STATUSES = new Set(['paid_held', 'shipped', 'delivered_confirmed']);

export function OrdersPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const navBanner = (location.state as { banner?: string } | null)?.banner ?? null;

  const [tab, setTab] = useState<OrdersTab>('purchases');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    navBanner ? { type: 'ok', text: navBanner } : null,
  );
  const [auditTarget, setAuditTarget] = useState<{
    id: string;
    orderNumber: string;
  } | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    orderId: string;
    orderNumber: string;
    counterpartyUsername: string;
    counterpartyRoleLabel: string;
  } | null>(null);
  const [openDisputeTarget, setOpenDisputeTarget] = useState<{
    orderId: string;
    orderNumber: string;
  } | null>(null);
  const [viewDisputeTarget, setViewDisputeTarget] = useState<{
    dispute: DisputeWithParties;
    orderNumber: string;
    currencyCode: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const purchasesQuery = useMyPurchasesQuery(user?.id);
  const salesQuery = useMySalesQuery(user?.id);
  const ledgerQuery = useSellerLedgerSummaryQuery(user?.id);
  const authoredReviewsQuery = useMyAuthoredReviewsQuery(user?.id);
  const myDisputesQuery = useMyDisputesByOrderQuery(user?.id);

  const confirmPaymentMutation = useConfirmSandboxPaymentMutation();
  const cancelOrderMutation = useCancelPendingOrderMutation();
  const getOrCreateChatMutation = useGetOrCreateChatMutation();

  useEffect(() => {
    document.title = 'Pedidos • APEX Pro';
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const purchases = purchasesQuery.data ?? [];
  const sales = salesQuery.data ?? [];

  const heldSellerMinor = useMemo(
    () =>
      sales
        .filter((o) => HELD_STATUSES.has(o.status))
        .reduce((acc, o) => acc + Math.trunc(Number(o.seller_net_minor)), 0),
    [sales],
  );

  const releasedBalanceMinor = ledgerQuery.data?.releasedBalanceMinor ?? 0;

  async function handleCompleteSandboxPayment(order: OrderWithRelations) {
    setFeedback(null);
    try {
      await confirmPaymentMutation.mutateAsync(order.checkout_group_id);
      setFeedback({
        type: 'ok',
        text: `Pago Protegido confirmado (Modo Sandbox Beta) para la orden ${order.order_number}.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo confirmar el pago simulado.',
      });
    }
  }

  async function handleCancelOrder(order: OrderWithRelations) {
    setFeedback(null);
    try {
      await cancelOrderMutation.mutateAsync(order.id);
      setFeedback({
        type: 'ok',
        text: `Orden ${order.order_number} cancelada. El stock fue restaurado.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error ? err.message : 'No se pudo cancelar la orden.',
      });
    }
  }

  async function handleOpenOrderChat(order: OrderWithRelations) {
    setFeedback(null);
    try {
      const firstProductId = order.order_items[0]?.product_id ?? null;
      const result = await getOrCreateChatMutation.mutateAsync({
        productId: firstProductId,
        orderId: order.id,
      });
      navigate(`/chats/${result.chat_id}`);
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo abrir el chat de la orden.',
      });
    }
  }

  const activeQuery = tab === 'purchases' ? purchasesQuery : salesQuery;
  const activeList = tab === 'purchases' ? purchases : sales;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-apex-400">
          Centro de órdenes · Pago Protegido APEX
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
          Mis pedidos y libro mayor
        </h1>
      </div>

      {/* Seller Ledger Balance Summary Card */}
      <section
        aria-label="Balance en Libro Mayor"
        className="rounded-2xl border border-apex-500/30 bg-surface-elevated p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-apex-400">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-text-primary">
              Balance en Libro Mayor (Vendedor)
            </h2>
          </div>
          {ledgerQuery.data?.accountCode && (
            <code className="rounded-lg border border-border-subtle bg-surface-base px-2.5 py-1 font-mono text-[11px] text-text-muted">
              {ledgerQuery.data.accountCode}
            </code>
          )}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border-subtle bg-surface-base p-4">
            <p className="text-xs text-text-muted">
              Saldo liberado (disponible en libro mayor)
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-apex-400">
              {ledgerQuery.isLoading
                ? '—'
                : formatMinorCurrency(
                    releasedBalanceMinor,
                    ledgerQuery.data?.currencyCode ?? 'USD',
                  )}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              Calculado desde {ledgerQuery.data?.postingsCount ?? 0} movimientos contables
              inmutables.
            </p>
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface-base p-4">
            <p className="text-xs text-text-muted">
              En Pago Protegido (pendiente de liberación)
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-sky-300">
              {salesQuery.isLoading ? '—' : formatMinorCurrency(heldSellerMinor)}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              Neto a recibir tras confirmar entrega presencial (QR/PIN) o envío (48 h).
            </p>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
            feedback.type === 'ok'
              ? 'border-apex-500/40 bg-apex-500/10 text-emerald-100'
              : 'border-red-500/40 bg-red-500/10 text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-apex-400"
              aria-hidden="true"
            />
          ) : (
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
              aria-hidden="true"
            />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Tipo de órdenes"
        className="flex gap-2 rounded-2xl border border-border-subtle bg-surface-elevated p-1.5"
      >
        <button
          id="orders-tab-purchases"
          type="button"
          role="tab"
          aria-selected={tab === 'purchases'}
          onClick={() => setTab('purchases')}
          className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors ${
            tab === 'purchases'
              ? 'bg-apex-500 text-surface-base'
              : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
          }`}
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          <span>Mis compras ({purchases.length})</span>
        </button>

        <button
          id="orders-tab-sales"
          type="button"
          role="tab"
          aria-selected={tab === 'sales'}
          onClick={() => setTab('sales')}
          className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors ${
            tab === 'sales'
              ? 'bg-apex-500 text-surface-base'
              : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
          }`}
        >
          <Store className="h-4 w-4" aria-hidden="true" />
          <span>Mis ventas ({sales.length})</span>
        </button>
      </div>

      {/* Orders List */}
      {activeQuery.isLoading ? (
        <div className="flex min-h-[200px] items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-elevated text-sm text-text-secondary">
          <Loader2 className="h-5 w-5 animate-spin text-apex-500" aria-hidden="true" />
          <span>Cargando órdenes...</span>
        </div>
      ) : activeQuery.isError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/40 bg-red-500/10 p-5 text-sm text-red-200"
        >
          {activeQuery.error.message}
        </div>
      ) : activeList.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-strong bg-surface-elevated px-6 py-14 text-center">
          <Package className="h-9 w-9 text-text-muted" aria-hidden="true" />
          <h3 className="font-display text-base font-bold text-text-primary">
            {tab === 'purchases'
              ? 'Todavía no tienes compras'
              : 'Todavía no tienes ventas'}
          </h3>
          <p className="max-w-sm text-xs text-text-secondary">
            {tab === 'purchases'
              ? 'Cuando compres un artículo con Pago Protegido aparecerá aquí con su código QR o guía de envío.'
              : 'Cuando un comprador adquiera tus publicaciones verás sus órdenes aquí para entregar y liberar tus fondos.'}
          </p>
          <Link
            to={tab === 'purchases' ? '/explorar' : '/publicar'}
            className="mt-1 inline-flex h-10 items-center rounded-xl bg-apex-500 px-5 text-xs font-semibold text-surface-base hover:bg-apex-600"
          >
            {tab === 'purchases' ? 'Explorar catálogo' : 'Publicar artículo'}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {activeList.map((order) => {
            const statusMeta = ORDER_STATUS_META[order.status];
            const counterparty = tab === 'purchases' ? order.seller : order.buyer;
            const counterpartyHandle =
              formatUsernameHandle(counterparty?.username) || '@usuario';
            const isBusyGroup =
              confirmPaymentMutation.isPending &&
              confirmPaymentMutation.variables === order.checkout_group_id;
            const isBusyCancel =
              cancelOrderMutation.isPending &&
              cancelOrderMutation.variables === order.id;

            return (
              <article
                key={order.id}
                className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated"
              >
                {/* Header */}
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface-muted/50 px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span className="font-mono text-sm font-bold text-text-primary">
                      {order.order_number}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-base px-2.5 py-0.5 text-[11px] text-text-secondary">
                      {order.delivery_mode === 'pickup' ? (
                        <>
                          <QrCode className="h-3 w-3 text-apex-400" aria-hidden="true" />
                          Presencial QR
                        </>
                      ) : (
                        <>
                          <Truck className="h-3 w-3 text-apex-400" aria-hidden="true" />
                          Envío acordado
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={getOrCreateChatMutation.isPending}
                      onClick={() => void handleOpenOrderChat(order)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-apex-500/35 bg-apex-500/10 px-2.5 py-1 text-[11px] font-semibold text-apex-400 transition-colors hover:bg-apex-500/20 disabled:opacity-50"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Chat de la orden
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setAuditTarget({
                          id: order.id,
                          orderNumber: order.order_number,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-base px-2.5 py-1 text-[11px] font-semibold text-text-secondary transition-colors hover:border-apex-500/40 hover:text-apex-400"
                    >
                      <BookOpenCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Ver asiento contable
                    </button>
                  </div>
                </header>

                <div className="space-y-4 p-5">
                  {/* Counterparty + Date */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
                    <span>
                      {tab === 'purchases' ? 'Vendedor:' : 'Comprador:'}{' '}
                      {counterparty?.username ? (
                        <Link
                          to={`/u/${encodeURIComponent(counterparty.username)}`}
                          className="font-semibold text-text-primary hover:text-apex-400 hover:underline"
                        >
                          {counterpartyHandle}
                        </Link>
                      ) : (
                        <strong className="text-text-primary">{counterpartyHandle}</strong>
                      )}
                      {counterparty?.city ? ` · ${counterparty.city}` : ''}
                    </span>
                    <span>
                      {new Date(order.created_at).toLocaleString('es-NI', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>

                  {/* Frozen snapshot items */}
                  <ul className="divide-y divide-border-subtle/70 rounded-xl border border-border-subtle bg-surface-base px-4">
                    {order.order_items.map((item) => {
                      const snap = item.product_snapshot;
                      const thumb = isSafeUrl(snap?.cover_thumb_url)
                        ? snap.cover_thumb_url
                        : null;
                      return (
                        <li
                          key={item.id}
                          className="flex items-center gap-3 py-3 text-sm"
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={snap?.title || 'Producto'}
                              loading="lazy"
                              className="h-14 w-14 shrink-0 rounded-lg border border-border-subtle object-cover"
                            />
                          ) : (
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-text-muted">
                              <Package className="h-5 w-5" aria-hidden="true" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            {snap?.slug ? (
                              <Link
                                to={`/p/${snap.slug}`}
                                className="line-clamp-1 font-display font-semibold text-text-primary hover:text-apex-400"
                              >
                                {snap.title}
                              </Link>
                            ) : (
                              <p className="truncate font-semibold text-text-primary">
                                {snap?.title || 'Artículo'}
                              </p>
                            )}
                            <p className="text-xs text-text-muted">
                              Cantidad: {item.quantity} ×{' '}
                              {formatMinorCurrency(
                                item.unit_price_minor,
                                order.currency_code,
                              )}
                            </p>
                          </div>

                          <span className="shrink-0 font-mono text-sm font-semibold text-text-primary">
                            {formatMinorCurrency(
                              item.line_total_minor,
                              order.currency_code,
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Financial Breakdown */}
                  <dl className="grid gap-2 rounded-xl border border-border-subtle bg-surface-base/70 p-3.5 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-text-muted">Subtotal artículos</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-text-primary">
                        {formatMinorCurrency(order.subtotal_minor, order.currency_code)}
                      </dd>
                    </div>
                    {tab === 'purchases' ? (
                      <>
                        <div>
                          <dt className="text-text-muted">Protección de compra</dt>
                          <dd className="mt-0.5 font-mono font-semibold text-text-primary">
                            {formatMinorCurrency(
                              order.buyer_fee_minor,
                              order.currency_code,
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-text-muted">Total pagado</dt>
                          <dd className="mt-0.5 font-mono text-sm font-bold text-apex-400">
                            {formatMinorCurrency(
                              order.total_buyer_minor,
                              order.currency_code,
                            )}
                          </dd>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <dt className="text-text-muted">Comisión vendedor (6%)</dt>
                          <dd className="mt-0.5 font-mono font-semibold text-text-primary">
                            -{formatMinorCurrency(
                              order.seller_fee_minor,
                              order.currency_code,
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-text-muted">Neto para ti</dt>
                          <dd className="mt-0.5 font-mono text-sm font-bold text-apex-400">
                            {formatMinorCurrency(
                              order.seller_net_minor,
                              order.currency_code,
                            )}
                          </dd>
                        </div>
                      </>
                    )}
                  </dl>

                  {/* Buyer Pending Payment Actions */}
                  {tab === 'purchases' && order.status === 'pending_payment' && (
                    <div className="space-y-2.5 rounded-xl border border-amber-500/35 bg-amber-500/5 p-4">
                      <p className="flex items-center gap-1.5 text-xs text-amber-200">
                        <FlaskConical
                          className="h-3.5 w-3.5 shrink-0 text-amber-400"
                          aria-hidden="true"
                        />
                        <span>
                          Orden reservada. Completa el pago en Modo Sandbox Beta (aplica
                          a todas las órdenes del mismo grupo de checkout) o cancela para
                          liberar el stock.
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          disabled={isBusyGroup || isBusyCancel}
                          onClick={() => void handleCompleteSandboxPayment(order)}
                          className="inline-flex h-10 items-center gap-2 rounded-xl bg-apex-500 px-4 text-xs font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:opacity-50"
                        >
                          {isBusyGroup ? (
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <CreditCard className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>Completar pago (Sandbox)</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusyGroup || isBusyCancel}
                          onClick={() => void handleCancelOrder(order)}
                          className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                        >
                          {isBusyCancel ? (
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>Cancelar orden</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Buyer Pickup QR + PIN */}
                  {tab === 'purchases' &&
                    order.status === 'paid_held' &&
                    order.delivery_mode === 'pickup' && (
                      <PickupQrPanel orderId={order.id} />
                    )}

                  {/* Seller Pickup PIN Verifier */}
                  {tab === 'sales' &&
                    order.status === 'paid_held' &&
                    order.delivery_mode === 'pickup' && (
                      <PickupPinVerifier
                        orderId={order.id}
                        orderNumber={order.order_number}
                        currencyCode={order.currency_code}
                        pickupPinAttempts={order.pickup_pin_attempts}
                        pickupPinLockedUntil={order.pickup_pin_locked_until}
                      />
                    )}

                  {/* Seller Shipping Dispatch Form */}
                  {tab === 'sales' &&
                    order.status === 'paid_held' &&
                    order.delivery_mode === 'shipping' &&
                    user && (
                      <ShippingDispatchForm orderId={order.id} sellerId={user.id} />
                    )}

                  {/* Shipping Tracking + Signed Proof + 48h Window */}
                  {order.delivery_mode === 'shipping' &&
                    (order.status === 'shipped' ||
                      order.status === 'delivered_confirmed') && (
                      <ShippingTrackingCard
                        order={order}
                        role={tab === 'purchases' ? 'buyer' : 'seller'}
                      />
                    )}

                  {/* Verified Post-Order Review CTA / Badge */}
                  {order.status === 'released' && (() => {
                    const existingReview = authoredReviewsQuery.data?.get(order.id);
                    if (existingReview) {
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                            <Star
                              className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                              aria-hidden="true"
                            />
                            Calificada (★ {existingReview.rating})
                          </span>
                          {counterparty?.username && (
                            <Link
                              to={`/u/${encodeURIComponent(counterparty.username)}`}
                              className="text-[11px] font-medium text-amber-200 hover:underline"
                            >
                              Ver reputación de {counterpartyHandle}
                            </Link>
                          )}
                        </div>
                      );
                    }
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-apex-500/30 bg-apex-500/5 px-4 py-3 text-xs">
                        <span className="text-text-secondary">
                          Esta orden fue completada. Comparte tu experiencia con{' '}
                          <strong className="text-text-primary">{counterpartyHandle}</strong>.
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setReviewTarget({
                              orderId: order.id,
                              orderNumber: order.order_number,
                              counterpartyUsername: counterparty?.username ?? 'usuario',
                              counterpartyRoleLabel:
                                tab === 'purchases' ? 'vendedor' : 'comprador',
                            })
                          }
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-apex-500 px-3.5 text-xs font-semibold text-surface-base transition-colors hover:bg-apex-600"
                        >
                          <Star className="h-3.5 w-3.5" aria-hidden="true" />
                          Calificar experiencia
                        </button>
                      </div>
                    );
                  })()}

                  {/* Dispute Status / Report Problem */}
                  {(() => {
                    const orderDispute = myDisputesQuery.data?.get(order.id);
                    if (orderDispute) {
                      const sla = formatSlaRemaining(orderDispute.sla_due_at, nowMs);
                      const isResolved = orderDispute.status === 'resolved';
                      return (
                        <div
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                            isResolved
                              ? 'border-apex-500/30 bg-apex-500/5'
                              : sla.isOverdue
                                ? 'border-red-500/45 bg-red-500/10'
                                : 'border-orange-500/40 bg-orange-500/10'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 font-semibold ${
                                isResolved
                                  ? 'text-apex-400'
                                  : sla.isOverdue
                                    ? 'text-red-300'
                                    : 'text-orange-300'
                              }`}
                            >
                              {isResolved ? (
                                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {isResolved && orderDispute.resolution
                                ? DISPUTE_RESOLUTION_LABELS[orderDispute.resolution]
                                : `Disputa en revisión · ${sla.label}`}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setViewDisputeTarget({
                                dispute: orderDispute,
                                orderNumber: order.order_number,
                                currencyCode: order.currency_code,
                              })
                            }
                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border-strong bg-surface-base px-3 text-[11px] font-semibold text-text-primary hover:border-apex-500/50 hover:text-apex-400"
                          >
                            <Scale className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                            Ver disputa y evidencias
                          </button>
                        </div>
                      );
                    }

                    if (HELD_STATUSES.has(order.status)) {
                      return (
                        <div className="flex justify-end border-t border-border-subtle/60 pt-2">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenDisputeTarget({
                                orderId: order.id,
                                orderNumber: order.order_number,
                              })
                            }
                            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-text-muted transition-colors hover:text-orange-300"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            Reportar problema
                          </button>
                        </div>
                      );
                    }

                    return null;
                  })()}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <LedgerAuditModal
        orderId={auditTarget?.id ?? null}
        orderNumber={auditTarget?.orderNumber ?? ''}
        onClose={() => setAuditTarget(null)}
      />

      {reviewTarget && (
        <ReviewOrderModal
          isOpen={true}
          currentUserId={user?.id}
          orderId={reviewTarget.orderId}
          orderNumber={reviewTarget.orderNumber}
          counterpartyUsername={reviewTarget.counterpartyUsername}
          counterpartyRoleLabel={reviewTarget.counterpartyRoleLabel}
          onSuccess={(rating) => {
            setFeedback({
              type: 'ok',
              text: `Reseña verificada registrada (★ ${rating}) para la orden ${reviewTarget.orderNumber}.`,
            });
          }}
          onClose={() => setReviewTarget(null)}
        />
      )}

      {openDisputeTarget && (
        <OpenDisputeModal
          isOpen={true}
          currentUserId={user?.id}
          orderId={openDisputeTarget.orderId}
          orderNumber={openDisputeTarget.orderNumber}
          onSuccess={() => {
            setFeedback({
              type: 'ok',
              text: `Disputa abierta para la orden ${openDisputeTarget.orderNumber}. Pago Protegido en pausa (SLA 48 h).`,
            });
          }}
          onClose={() => setOpenDisputeTarget(null)}
        />
      )}

      <DisputeDetailDrawer
        dispute={
          viewDisputeTarget
            ? (myDisputesQuery.data?.get(viewDisputeTarget.dispute.order_id) ??
              viewDisputeTarget.dispute)
            : null
        }
        orderNumber={viewDisputeTarget?.orderNumber ?? ''}
        currencyCode={viewDisputeTarget?.currencyCode ?? 'USD'}
        currentUserId={user?.id}
        onClose={() => setViewDisputeTarget(null)}
      />
    </div>
  );
}
