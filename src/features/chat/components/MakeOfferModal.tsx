import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Calculator, DollarSign, Loader2, Tag, X } from 'lucide-react';
import {
  calculateApexFeePreview,
  formatMinorCurrency,
  parseDollarsToMinor,
} from '../../../lib/money';
import { trackEvent } from '../../../lib/telemetry';

interface MakeOfferModalProps {
  isOpen: boolean;
  mode: 'offer' | 'counter';
  productId?: string;
  productTitle: string;
  originalPriceMinor: number;
  currencyCode: string;
  isSubmitting: boolean;
  onSubmit: (amountMinor: number) => Promise<void>;
  onClose: () => void;
}

export function MakeOfferModal({
  isOpen,
  mode,
  productId,
  productTitle,
  originalPriceMinor,
  currencyCode,
  isSubmitting,
  onSubmit,
  onClose,
}: MakeOfferModalProps) {
  const [amountText, setAmountText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const minAllowedMinor = Math.max(100, Math.round(originalPriceMinor * 0.6));
  const maxAllowedMinor = Math.max(minAllowedMinor, originalPriceMinor - 1);

  useEffect(() => {
    if (!isOpen) return;
    setAmountText('');
    setErrorMsg(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const parsedMinor = parseDollarsToMinor(amountText);
  const feePreview = calculateApexFeePreview(parsedMinor ?? 0);

  let liveError: string | null = null;
  if (amountText.trim() !== '') {
    if (parsedMinor === null) {
      liveError = 'Ingresa un monto válido mayor a $0.00.';
    } else if (parsedMinor < minAllowedMinor) {
      liveError = `La oferta mínima es ${formatMinorCurrency(minAllowedMinor, currencyCode)} (60% del precio).`;
    } else if (parsedMinor >= originalPriceMinor) {
      liveError = 'Tu oferta debe ser menor al precio publicado.';
    }
  }

  async function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    if (parsedMinor === null) {
      setErrorMsg('Ingresa un monto válido.');
      return;
    }
    if (parsedMinor < minAllowedMinor) {
      setErrorMsg(
        `La oferta mínima permitida es ${formatMinorCurrency(minAllowedMinor, currencyCode)}.`,
      );
      return;
    }
    if (parsedMinor >= originalPriceMinor) {
      setErrorMsg('Tu oferta debe ser menor al precio publicado.');
      return;
    }

    try {
      await onSubmit(parsedMinor);
      if (productId) {
        trackEvent({ productId, eventType: 'offer' });
      }
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo enviar la oferta.',
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="make-offer-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
    >
      <form
        onSubmit={(e) => void handleFormSubmit(e)}
        className="relative w-full max-w-md space-y-4 rounded-2xl border border-border-subtle bg-surface-elevated p-5 shadow-2xl shadow-black/60 sm:p-6"
      >
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onClose}
          aria-label="Cerrar modal de oferta"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-text-muted hover:bg-surface-muted hover:text-text-primary disabled:opacity-50"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5 pr-8">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-apex-500/15 text-apex-400">
            <Tag className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="make-offer-modal-title"
              className="font-display text-lg font-bold text-text-primary"
            >
              {mode === 'counter' ? 'Enviar contraoferta' : 'Hacer oferta'}
            </h2>
            <p className="line-clamp-1 text-xs text-text-secondary">
              {productTitle} · Precio: {formatMinorCurrency(originalPriceMinor, currencyCode)}
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="chat-offer-amount"
            className="mb-1.5 block text-xs font-medium text-text-secondary"
          >
            Tu monto ofertado ({currencyCode})
          </label>
          <div className="relative">
            <DollarSign
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              id="chat-offer-amount"
              type="text"
              inputMode="decimal"
              disabled={isSubmitting}
              value={amountText}
              onKeyDown={(e) => {
                if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
                  e.preventDefault();
                }
              }}
              onChange={(e) => {
                setAmountText(e.target.value.replace(/[-+eE]/g, ''));
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={`Entre ${formatMinorCurrency(minAllowedMinor, currencyCode)} y ${formatMinorCurrency(maxAllowedMinor, currencyCode)}`}
              className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base pr-4 pl-10 font-mono text-sm text-text-primary placeholder:font-sans placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:opacity-50"
            />
          </div>
          <p className="mt-1.5 text-[11px] text-text-muted">
            Rango permitido: {formatMinorCurrency(minAllowedMinor, currencyCode)} (60%) —{' '}
            {formatMinorCurrency(maxAllowedMinor, currencyCode)} · Vigencia: 48 horas.
          </p>
        </div>

        {parsedMinor !== null && !liveError && (
          <div className="rounded-xl border border-apex-500/25 bg-apex-500/5 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-apex-400">
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Vista previa informativa</span>
            </div>
            <dl className="mt-2 space-y-1 text-text-secondary">
              <div className="flex justify-between">
                <dt>Ganancia neta vendedor (tras 6%):</dt>
                <dd className="font-mono font-semibold text-apex-400">
                  {formatMinorCurrency(feePreview.sellerNetMinor, currencyCode)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Total comprador (Pago Protegido):</dt>
                <dd className="font-mono font-semibold text-text-primary">
                  {formatMinorCurrency(feePreview.buyerTotalMinor, currencyCode)}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {(liveError || errorMsg) && (
          <p role="alert" className="flex items-center gap-1.5 text-xs text-red-400">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {errorMsg ?? liveError}
          </p>
        )}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border-strong bg-surface-muted text-sm font-medium text-text-primary hover:bg-surface-hover disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSubmitting || parsedMinor === null || Boolean(liveError)}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-apex-500 text-sm font-semibold text-surface-base hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>{mode === 'counter' ? 'Contraofertar' : 'Enviar oferta'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
