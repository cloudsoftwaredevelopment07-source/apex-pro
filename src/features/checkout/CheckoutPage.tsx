import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FlaskConical,
  Loader2,
  Lock,
  Package,
  QrCode,
  ShieldCheck,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import type { CreateCheckoutAtomicResult } from '../../lib/database.types';
import {
  calculateApexFeePreview,
  formatMinorCurrency,
} from '../../lib/money';
import { formatUsernameHandle } from '../../lib/sanitize';
import { trackEvent } from '../../lib/telemetry';
import { useCart } from './CartContext';
import {
  useConfirmSandboxPaymentMutation,
  useCreateCheckoutAtomicMutation,
} from './queries';

export function CheckoutPage() {
  const navigate = useNavigate();
  const { items, groupedSubOrders, clearCart } = useCart();

  const createCheckoutMutation = useCreateCheckoutAtomicMutation();
  const confirmSandboxMutation = useConfirmSandboxPaymentMutation();

  const [createdCheckout, setCreatedCheckout] =
    useState<CreateCheckoutAtomicResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Checkout · Pago Protegido • APEX Pro';
  }, []);

  const previewTotals = groupedSubOrders.reduce(
    (acc, group) => {
      const preview = calculateApexFeePreview(group.subtotalMinor);
      return {
        subtotalMinor: acc.subtotalMinor + preview.priceMinor,
        protectionMinor: acc.protectionMinor + preview.buyerProtectionMinor,
        totalMinor: acc.totalMinor + preview.buyerTotalMinor,
      };
    },
    { subtotalMinor: 0, protectionMinor: 0, totalMinor: 0 },
  );

  async function handleCreateCheckout() {
    setErrorMessage(null);
    const payload = items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      delivery_mode: item.selectedDeliveryMode,
    }));

    try {
      const result = await createCheckoutMutation.mutateAsync(payload);
      const emittedProducts = new Set<string>();
      for (const item of items) {
        if (!emittedProducts.has(item.productId)) {
          emittedProducts.add(item.productId);
          trackEvent({ productId: item.productId, eventType: 'purchase' });
        }
      }
      setCreatedCheckout(result);
      clearCart();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'No se pudo reservar la orden. Intenta nuevamente.',
      );
    }
  }

  async function handleSimulateApprovedPayment() {
    if (!createdCheckout) return;
    setErrorMessage(null);

    try {
      await confirmSandboxMutation.mutateAsync(createdCheckout.checkout_group_id);
      navigate('/pedidos', {
        replace: true,
        state: {
          banner:
            'Pago Protegido confirmado en Modo Sandbox Beta. Tu orden ya está lista para entrega.',
        },
      });
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'No se pudo confirmar el pago simulado.',
      );
    }
  }

  // Step 2: Sandbox Beta Payment Simulator
  if (createdCheckout) {
    const isPaying = confirmSandboxMutation.isPending;

    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-2xl border border-apex-500/40 bg-surface-elevated p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              Modo Sandbox Beta
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-apex-400">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Stock reservado en servidor
            </span>
          </div>

          <h1 className="mt-4 font-display text-2xl font-bold text-text-primary">
            Confirmar Pago Protegido APEX
          </h1>
          <p className="mt-2 rounded-xl border border-border-subtle bg-surface-base p-3.5 text-xs leading-relaxed text-text-secondary">
            Simulador de Pago Protegido — entorno beta; en producción se conecta a
            pasarela bancaria vía webhook HMAC.
          </p>

          <dl className="mt-5 grid gap-3 rounded-xl border border-border-subtle bg-surface-base p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-text-muted">Órdenes creadas</dt>
              <dd className="mt-1 font-display text-lg font-bold text-text-primary">
                {createdCheckout.orders_count}{' '}
                {createdCheckout.orders_count === 1 ? 'orden' : 'órdenes'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-text-muted">
                Total oficial calculado por PostgreSQL
              </dt>
              <dd className="mt-1 font-display text-2xl font-extrabold tabular-nums text-apex-400">
                {formatMinorCurrency(createdCheckout.total_buyer_minor)}
              </dd>
            </div>
          </dl>

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-200"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              id="sandbox-approve-payment-btn"
              type="button"
              disabled={isPaying}
              onClick={() => void handleSimulateApprovedPayment()}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPaying ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CreditCard className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Simular pago aprobado</span>
            </button>

            <button
              id="sandbox-view-pending-btn"
              type="button"
              disabled={isPaying}
              onClick={() => navigate('/pedidos', { replace: true })}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface-muted px-5 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
            >
              <Package className="h-4 w-4" aria-hidden="true" />
              <span>Ver órdenes pendientes</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Empty cart fallback
  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-border-strong bg-surface-elevated px-6 py-14 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-text-muted">
          <ShoppingCart className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold text-text-primary">
          No hay artículos para procesar
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          Agrega uno o más productos a tu carrito para continuar al Pago Protegido.
        </p>
        <Link
          to="/explorar"
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base hover:bg-apex-600"
        >
          Explorar catálogo
        </Link>
      </div>
    );
  }

  const isCreating = createCheckoutMutation.isPending;

  // Step 1: Sub-order Review & Atomic Order Creation
  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/carrito"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary transition-colors hover:text-text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Volver al carrito
        </Link>
        <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
          Revisar compra · Pago Protegido APEX
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Verifica cada sub-orden antes de confirmar. Tu dinero queda protegido hasta que
          recibas y verifiques tu compra.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {groupedSubOrders.map((sub, idx) => {
            const feePreview = calculateApexFeePreview(sub.subtotalMinor);
            const handle = formatUsernameHandle(sub.sellerUsername) || '@vendedor';

            return (
              <section
                key={sub.key}
                className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated"
              >
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-muted/60 px-5 py-3">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="rounded-lg bg-apex-500/15 px-2 py-0.5 font-mono text-xs font-bold text-apex-400">
                      Orden {idx + 1}
                    </span>
                    <span className="font-semibold text-text-primary">{handle}</span>
                  </div>

                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface-base px-2.5 py-1 text-xs font-medium text-text-secondary">
                    {sub.deliveryMode === 'pickup' ? (
                      <>
                        <QrCode className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                        Presencial con QR
                      </>
                    ) : (
                      <>
                        <Truck className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                        Envío acordado
                      </>
                    )}
                  </span>
                </header>

                <ul className="divide-y divide-border-subtle px-5">
                  {sub.items.map((item) => (
                    <li
                      key={item.productId}
                      className="flex items-center justify-between gap-3 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-text-primary">
                          {item.title}
                        </p>
                        <p className="text-xs text-text-muted">
                          Cantidad: {item.quantity} ×{' '}
                          {formatMinorCurrency(item.priceMinor, item.currencyCode)}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono font-semibold text-text-primary">
                        {formatMinorCurrency(
                          item.priceMinor * item.quantity,
                          item.currencyCode,
                        )}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="border-t border-border-subtle bg-surface-base/60 px-5 py-3 text-xs">
                  <div className="flex justify-between text-text-secondary">
                    <span>Subtotal artículos</span>
                    <span className="font-mono text-text-primary">
                      {formatMinorCurrency(feePreview.priceMinor, sub.currencyCode)}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between text-text-secondary">
                    <span>
                      Protección de compra (5% + $0.50
                      {feePreview.buyerCapApplied ? ', tope $25' : ''})
                    </span>
                    <span className="font-mono text-text-primary">
                      {formatMinorCurrency(
                        feePreview.buyerProtectionMinor,
                        sub.currencyCode,
                      )}
                    </span>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-border-subtle pt-2 text-sm font-bold text-text-primary">
                    <span>Total estimado sub-orden</span>
                    <span className="font-mono text-apex-400">
                      {formatMinorCurrency(feePreview.buyerTotalMinor, sub.currencyCode)}
                    </span>
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        <aside className="lg:col-span-4">
          <div className="sticky top-20 space-y-4 rounded-2xl border border-apex-500/30 bg-surface-elevated p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-apex-400" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-text-primary">
                Total Pago Protegido
              </h2>
            </div>

            <dl className="space-y-2 text-sm">
              <div className="flex justify-between text-text-secondary">
                <dt>Sub-órdenes</dt>
                <dd className="font-mono font-semibold text-text-primary">
                  {groupedSubOrders.length}
                </dd>
              </div>
              <div className="flex justify-between text-text-secondary">
                <dt>Artículos</dt>
                <dd className="font-mono text-text-primary">
                  {formatMinorCurrency(previewTotals.subtotalMinor)}
                </dd>
              </div>
              <div className="flex justify-between text-text-secondary">
                <dt>Protección APEX (est.)</dt>
                <dd className="font-mono text-text-primary">
                  {formatMinorCurrency(previewTotals.protectionMinor)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-border-subtle pt-3 text-base font-bold text-text-primary">
                <dt>Total a pagar (est.)</dt>
                <dd className="font-mono text-apex-400">
                  {formatMinorCurrency(previewTotals.totalMinor)}
                </dd>
              </div>
            </dl>

            <p className="text-[11px] leading-relaxed text-text-muted">
              Al confirmar, PostgreSQL recalcula precios, stock y cargos de forma atómica
              en centavos enteros. En el siguiente paso completarás el pago en entorno
              Sandbox Beta.
            </p>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p>{errorMessage}</p>
                  <Link
                    to="/carrito"
                    className="inline-block font-semibold text-red-300 underline"
                  >
                    Revisar carrito
                  </Link>
                </div>
              </div>
            )}

            <button
              id="checkout-confirm-btn"
              type="button"
              disabled={isCreating}
              onClick={() => void handleCreateCheckout()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isCreating ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Lock className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Confirmar y pagar con Pago Protegido</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
