import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Compass,
  Film,
  Minus,
  Package,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  calculateApexFeePreview,
  formatMinorCurrency,
} from '../../lib/money';
import { formatUsernameHandle, isSafeUrl } from '../../lib/sanitize';
import { GuestGateModal, useGuestGate } from '../../shared/components/GuestGateModal';
import { useAuth } from '../auth/AuthProvider';
import { useCart } from './CartContext';

export function CartPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const guestGate = useGuestGate();
  const {
    items,
    totalCount,
    groupedBySeller,
    groupedSubOrders,
    updateQuantity,
    updateDeliveryMode,
    removeItem,
    clearCart,
  } = useCart();

  useEffect(() => {
    document.title = 'Carrito • APEX Pro';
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

  function handleProceedToCheckout() {
    if (!user) {
      guestGate.openGate('buy');
      return;
    }
    navigate('/checkout');
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-border-strong bg-surface-elevated px-6 py-14 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-text-muted">
          <ShoppingCart className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold text-text-primary">
          Tu carrito está vacío
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          Explora artículos reales y agrégalos para comprar con Pago Protegido APEX.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/explorar"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            Explorar catálogo
          </Link>
          <Link
            to="/reels"
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-border-strong bg-surface-muted px-5 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover"
          >
            <Film className="h-4 w-4 text-apex-400" aria-hidden="true" />
            Ver Reels
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-apex-400">
            Carrito multi-vendedor
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Tu carrito ({totalCount})
          </h1>
        </div>

        <button
          type="button"
          onClick={clearCart}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-surface-elevated px-3.5 py-2 text-xs font-medium text-text-secondary transition-colors hover:border-red-500/40 hover:text-red-300"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Vaciar carrito
        </button>
      </div>

      {groupedSubOrders.length > 1 && (
        <div
          role="note"
          className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-100"
        >
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-400"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">
              Se generarán {groupedSubOrders.length} órdenes independientes con Pago
              Protegido (1 por cada vendedor y modalidad)
            </p>
            <p className="mt-0.5 text-xs text-amber-200/80">
              Cada orden tiene su propio código de verificación presencial (QR/PIN) o
              guía de envío independiente.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Seller Groups */}
        <div className="space-y-4 lg:col-span-8">
          {groupedBySeller.map((sellerGroup) => (
            <section
              key={sellerGroup.sellerId}
              className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated"
            >
              <header className="flex items-center justify-between border-b border-border-subtle bg-surface-muted/60 px-5 py-3">
                <div className="flex items-center gap-2 text-sm">
                  <Package className="h-4 w-4 text-apex-400" aria-hidden="true" />
                  <span className="text-text-secondary">Vendedor:</span>
                  <span className="font-semibold text-text-primary">
                    {formatUsernameHandle(sellerGroup.sellerUsername) || '@vendedor'}
                  </span>
                </div>
                <span className="text-xs text-text-muted">
                  {sellerGroup.items.length}{' '}
                  {sellerGroup.items.length === 1 ? 'artículo' : 'artículos'}
                </span>
              </header>

              <ul className="divide-y divide-border-subtle">
                {sellerGroup.items.map((item) => {
                  const thumb = isSafeUrl(item.coverThumbUrl) ? item.coverThumbUrl : null;
                  const linePreviewMinor = item.priceMinor * item.quantity;

                  return (
                    <li
                      key={item.productId}
                      className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5"
                    >
                      <Link
                        to={`/p/${item.slug}`}
                        className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-border-subtle bg-surface-muted"
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={item.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-text-muted">
                            <Package className="h-6 w-6" aria-hidden="true" />
                          </div>
                        )}
                      </Link>

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link
                              to={`/p/${item.slug}`}
                              className="line-clamp-2 font-display text-sm font-bold text-text-primary hover:text-apex-400"
                            >
                              {item.title}
                            </Link>
                            <p className="mt-0.5 text-xs text-text-muted">
                              {formatMinorCurrency(item.priceMinor, item.currencyCode)} c/u
                              · Stock ref.: {item.stockQty}
                            </p>
                          </div>

                          <p className="shrink-0 font-display text-base font-bold tabular-nums text-apex-400">
                            {formatMinorCurrency(linePreviewMinor, item.currencyCode)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          {/* Quantity stepper */}
                          <div className="inline-flex items-center rounded-xl border border-border-subtle bg-surface-base p-0.5">
                            <button
                              type="button"
                              aria-label={`Disminuir cantidad de ${item.title}`}
                              disabled={item.quantity <= 1}
                              onClick={() =>
                                updateQuantity(item.productId, item.quantity - 1)
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary disabled:opacity-40"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="min-w-[2.25rem] text-center font-mono text-sm font-semibold tabular-nums text-text-primary">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Aumentar cantidad de ${item.title}`}
                              disabled={item.quantity >= item.stockQty}
                              onClick={() =>
                                updateQuantity(item.productId, item.quantity + 1)
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary disabled:opacity-40"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          {/* Delivery Mode selector */}
                          <div className="flex flex-wrap items-center gap-2">
                            {item.productDeliveryMode === 'both' ? (
                              <div
                                role="group"
                                aria-label="Modalidad de entrega"
                                className="inline-flex rounded-xl border border-border-subtle bg-surface-base p-0.5 text-xs"
                              >
                                <button
                                  type="button"
                                  aria-pressed={item.selectedDeliveryMode === 'pickup'}
                                  onClick={() =>
                                    updateDeliveryMode(item.productId, 'pickup')
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                                    item.selectedDeliveryMode === 'pickup'
                                      ? 'bg-apex-500/20 text-apex-400'
                                      : 'text-text-muted hover:text-text-primary'
                                  }`}
                                >
                                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                                  Presencial con QR
                                </button>
                                <button
                                  type="button"
                                  aria-pressed={item.selectedDeliveryMode === 'shipping'}
                                  onClick={() =>
                                    updateDeliveryMode(item.productId, 'shipping')
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                                    item.selectedDeliveryMode === 'shipping'
                                      ? 'bg-apex-500/20 text-apex-400'
                                      : 'text-text-muted hover:text-text-primary'
                                  }`}
                                >
                                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                                  Envío acordado
                                </button>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-base px-2.5 py-1.5 text-xs font-medium text-text-secondary">
                                {item.selectedDeliveryMode === 'pickup' ? (
                                  <>
                                    <QrCode
                                      className="h-3.5 w-3.5 text-apex-400"
                                      aria-hidden="true"
                                    />
                                    Presencial con QR
                                  </>
                                ) : (
                                  <>
                                    <Truck
                                      className="h-3.5 w-3.5 text-apex-400"
                                      aria-hidden="true"
                                    />
                                    Envío acordado
                                  </>
                                )}
                              </span>
                            )}

                            <button
                              type="button"
                              aria-label={`Eliminar ${item.title} del carrito`}
                              onClick={() => removeItem(item.productId)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle text-text-muted transition-colors hover:border-red-500/40 hover:text-red-300"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        {/* Summary Column */}
        <aside className="lg:col-span-4">
          <div className="sticky top-20 space-y-4 rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6">
            <div className="flex items-center gap-2 text-apex-400">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-text-primary">
                Resumen · Pago Protegido
              </h2>
            </div>

            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between text-text-secondary">
                <dt>Órdenes a generar</dt>
                <dd className="font-mono font-semibold text-text-primary">
                  {groupedSubOrders.length}
                </dd>
              </div>
              <div className="flex justify-between text-text-secondary">
                <dt>Subtotal artículos</dt>
                <dd className="font-mono text-text-primary">
                  {formatMinorCurrency(previewTotals.subtotalMinor)}
                </dd>
              </div>
              <div className="flex justify-between text-text-secondary">
                <dt>Protección de compra (est.)</dt>
                <dd className="font-mono text-text-primary">
                  {formatMinorCurrency(previewTotals.protectionMinor)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-border-subtle pt-3 text-base font-bold text-text-primary">
                <dt>Total estimado</dt>
                <dd className="font-mono text-apex-400">
                  {formatMinorCurrency(previewTotals.totalMinor)}
                </dd>
              </div>
            </dl>

            <p className="text-[11px] leading-relaxed text-text-muted">
              Vista previa informativa. El importe final y la reserva de stock se
              calculan de forma atómica en PostgreSQL al confirmar tu compra.
            </p>

            <button
              id="cart-proceed-checkout-btn"
              type="button"
              onClick={handleProceedToCheckout}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
            >
              <span>Continuar al Pago Protegido</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </aside>
      </div>

      <GuestGateModal
        action={guestGate.action}
        onClose={guestGate.closeGate}
        returnToOverride="/checkout"
      />
    </div>
  );
}
