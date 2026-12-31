import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CreditCard,
  FlaskConical,
  Loader2,
  Package,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import type {
  ChatOfferPayload,
  ChatOfferStatus,
  CreateOfferCheckoutResult,
  DeliveryMode,
  OrderDeliveryMode,
} from '../../../lib/database.types';
import {
  calculateApexFeePreview,
  formatMinorCurrency,
} from '../../../lib/money';
import { trackEvent } from '../../../lib/telemetry';
import { useConfirmSandboxPaymentMutation } from '../../checkout/queries';
import {
  useCreateOfferCheckoutMutation,
  useRespondChatOfferMutation,
} from '../queries';
import { MakeOfferModal } from './MakeOfferModal';

const OFFER_STATUS_META: Record<
  ChatOfferStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: 'Pendiente',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  accepted: {
    label: 'Aceptada',
    badgeClass: 'border-apex-500/40 bg-apex-500/15 text-apex-400',
  },
  rejected: {
    label: 'Rechazada',
    badgeClass: 'border-red-500/35 bg-red-500/10 text-red-300',
  },
  countered: {
    label: 'Contraoferta',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  },
  expired: {
    label: 'Expirada',
    badgeClass: 'border-zinc-500/40 bg-zinc-500/15 text-zinc-300',
  },
  converted: {
    label: 'Orden creada',
    badgeClass: 'border-apex-500/40 bg-apex-500/20 text-apex-400',
  },
};

interface OfferBubbleProps {
  chatId: string;
  messageId: string;
  currentUserId: string;
  buyerId: string;
  productId?: string;
  productTitle: string;
  productDeliveryMode: DeliveryMode;
  payload: ChatOfferPayload;
}

export function OfferBubble({
  chatId,
  messageId,
  currentUserId,
  buyerId,
  productId,
  productTitle,
  productDeliveryMode,
  payload,
}: OfferBubbleProps) {
  const navigate = useNavigate();
  const respondMutation = useRespondChatOfferMutation(currentUserId);
  const createOfferCheckoutMutation = useCreateOfferCheckoutMutation();
  const confirmSandboxMutation = useConfirmSandboxPaymentMutation();

  const [counterOpen, setCounterOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<OrderDeliveryMode>(
    productDeliveryMode === 'shipping' ? 'shipping' : 'pickup',
  );
  const [createdOrder, setCreatedOrder] =
    useState<CreateOfferCheckoutResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const amountMinor = Math.trunc(Number(payload.amount_minor || 0));
  const originalMinor = Math.trunc(Number(payload.original_price_minor || 0));
  const currency = payload.currency_code || 'USD';
  const discountPct =
    originalMinor > 0 && amountMinor < originalMinor
      ? Math.round(((originalMinor - amountMinor) / originalMinor) * 100)
      : 0;

  const isExpired =
    payload.status === 'pending' &&
    Boolean(payload.expires_at) &&
    Date.parse(payload.expires_at) <= Date.now();
  const effectiveStatus: ChatOfferStatus = isExpired ? 'expired' : payload.status;
  const statusMeta = OFFER_STATUS_META[effectiveStatus] ?? OFFER_STATUS_META.pending;

  const isRecipient = payload.recipient_id === currentUserId;
  const isBuyer = buyerId === currentUserId;
  const feePreview = calculateApexFeePreview(amountMinor);

  async function handleRespond(
    action: 'accept' | 'reject' | 'counter',
    counterAmountMinor?: number,
  ) {
    setErrorMsg(null);
    try {
      await respondMutation.mutateAsync({
        chatId,
        offerId: payload.offer_id,
        action,
        counterAmountMinor,
        messageId,
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo procesar la respuesta.',
      );
    }
  }

  async function handleCreateOfferOrder() {
    setErrorMsg(null);
    try {
      const result = await createOfferCheckoutMutation.mutateAsync({
        chatId,
        offerId: payload.offer_id,
        deliveryMode,
        messageId,
      });
      if (productId) {
        trackEvent({ productId, eventType: 'purchase' });
      }
      setCreatedOrder(result);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo iniciar el Pago Protegido.',
      );
    }
  }

  async function handleSimulatePaid() {
    if (!createdOrder) return;
    setErrorMsg(null);
    try {
      await confirmSandboxMutation.mutateAsync(createdOrder.checkout_group_id);
      navigate('/pedidos', {
        state: {
          banner: `Pago Protegido confirmado para la orden negociada ${createdOrder.order_number}.`,
        },
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo confirmar el pago.',
      );
    }
  }

  return (
    <div className="w-full min-w-[232px] max-w-[300px] rounded-2xl border border-[#00A86B]/35 bg-[#162028] p-3.5 text-text-primary shadow-md sm:w-[300px]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-apex-400">
          <Tag className="h-3.5 w-3.5" aria-hidden="true" />
          {payload.is_counter ? 'Contraoferta' : 'Oferta estructurada'}
        </span>
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
        >
          {statusMeta.label}
        </span>
      </div>

      <div className="mt-2.5 flex items-baseline gap-2">
        <span className="font-display text-2xl font-extrabold tabular-nums text-apex-400">
          {formatMinorCurrency(amountMinor, currency)}
        </span>
        {originalMinor > amountMinor && (
          <span className="text-xs line-through text-text-muted tabular-nums">
            {formatMinorCurrency(originalMinor, currency)}
          </span>
        )}
        {discountPct > 0 && (
          <span className="rounded-md bg-apex-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-apex-400">
            -{discountPct}%
          </span>
        )}
      </div>

      {/* Recipient actions when pending */}
      {effectiveStatus === 'pending' && isRecipient && (
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={respondMutation.isPending}
            onClick={() => void handleRespond('accept')}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-apex-500 px-2 text-[11px] font-semibold text-surface-base hover:bg-apex-600 disabled:opacity-50"
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            Aceptar
          </button>
          <button
            type="button"
            disabled={respondMutation.isPending}
            onClick={() => setCounterOpen(true)}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-50"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Contra
          </button>
          <button
            type="button"
            disabled={respondMutation.isPending}
            onClick={() => void handleRespond('reject')}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-red-500/35 bg-red-500/10 px-2 text-[11px] font-semibold text-red-300 hover:bg-red-500/20 disabled:opacity-50"
          >
            <X className="h-3 w-3" aria-hidden="true" />
            Rechazar
          </button>
        </div>
      )}

      {/* Buyer checkout when accepted */}
      {effectiveStatus === 'accepted' && isBuyer && !createdOrder && (
        <div className="mt-3 space-y-2.5">
          {!checkoutOpen ? (
            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-apex-500 px-3 text-xs font-semibold text-surface-base hover:bg-apex-600"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Pagar oferta con Pago Protegido
            </button>
          ) : (
            <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-base p-2.5 text-[11px]">
              {productDeliveryMode === 'both' ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('pickup')}
                    className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg border font-medium ${
                      deliveryMode === 'pickup'
                        ? 'border-apex-500 bg-apex-500/15 text-apex-400'
                        : 'border-border-subtle text-text-secondary'
                    }`}
                  >
                    <QrCode className="h-3 w-3" aria-hidden="true" />
                    Presencial QR
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('shipping')}
                    className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg border font-medium ${
                      deliveryMode === 'shipping'
                        ? 'border-apex-500 bg-apex-500/15 text-apex-400'
                        : 'border-border-subtle text-text-secondary'
                    }`}
                  >
                    <Truck className="h-3 w-3" aria-hidden="true" />
                    Envío acordado
                  </button>
                </div>
              ) : (
                <p className="text-text-secondary">
                  Entrega:{' '}
                  <strong className="text-text-primary">
                    {deliveryMode === 'pickup' ? 'Presencial con QR' : 'Envío acordado'}
                  </strong>
                </p>
              )}

              <div className="flex justify-between text-text-secondary">
                <span>Total estimado (con protección)</span>
                <span className="font-mono font-bold text-apex-400">
                  {formatMinorCurrency(feePreview.buyerTotalMinor, currency)}
                </span>
              </div>

              <button
                type="button"
                disabled={createOfferCheckoutMutation.isPending}
                onClick={() => void handleCreateOfferOrder()}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-apex-500 px-3 font-semibold text-surface-base hover:bg-apex-600 disabled:opacity-50"
              >
                {createOfferCheckoutMutation.isPending && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                Confirmar orden negociada
              </button>
            </div>
          )}
        </div>
      )}

      {/* Sandbox payment step after creating offer order */}
      {createdOrder && (
        <div className="mt-3 space-y-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px]">
          <p className="flex items-center gap-1 font-semibold text-amber-300">
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            Modo Sandbox Beta · {createdOrder.order_number}
          </p>
          <p className="text-amber-100/90">
            Total servidor:{' '}
            <strong className="font-mono">
              {formatMinorCurrency(createdOrder.total_buyer_minor, currency)}
            </strong>
          </p>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={confirmSandboxMutation.isPending}
              onClick={() => void handleSimulatePaid()}
              className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-apex-500 px-2 font-semibold text-surface-base hover:bg-apex-600 disabled:opacity-50"
            >
              {confirmSandboxMutation.isPending ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <CreditCard className="h-3 w-3" aria-hidden="true" />
              )}
              Simular pago
            </button>
            <Link
              to="/pedidos"
              className="inline-flex h-8 items-center justify-center rounded-lg border border-border-strong bg-surface-elevated px-2.5 font-semibold text-text-primary hover:bg-surface-hover"
            >
              Pedidos
            </Link>
          </div>
        </div>
      )}

      {effectiveStatus === 'converted' && !createdOrder && (
        <Link
          to="/pedidos"
          className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-apex-500/40 bg-apex-500/10 text-[11px] font-semibold text-apex-400 hover:bg-apex-500/20"
        >
          <Package className="h-3.5 w-3.5" aria-hidden="true" />
          Ver orden en Pedidos
        </Link>
      )}

      {effectiveStatus === 'accepted' && !isBuyer && (
        <p className="mt-2.5 flex items-center gap-1 text-[11px] text-apex-400">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Esperando que el comprador complete el Pago Protegido.
        </p>
      )}

      {errorMsg && (
        <p role="alert" className="mt-2 flex items-center gap-1 text-[11px] text-red-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {errorMsg}
        </p>
      )}

      <MakeOfferModal
        isOpen={counterOpen}
        mode="counter"
        productId={productId}
        productTitle={productTitle}
        originalPriceMinor={originalMinor}
        currencyCode={currency}
        isSubmitting={respondMutation.isPending}
        onSubmit={(amt) => handleRespond('counter', amt)}
        onClose={() => setCounterOpen(false)}
      />
    </div>
  );
}
