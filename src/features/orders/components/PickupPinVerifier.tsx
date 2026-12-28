import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
} from 'lucide-react';
import { formatMinorCurrency } from '../../../lib/money';
import { useVerifyPickupPinMutation } from '../queries';
import { QrScannerModal } from './QrScannerModal';

const MAX_PIN_ATTEMPTS = 5;

function formatLockCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes} min ${String(seconds).padStart(2, '0')} s`;
}

interface PickupPinVerifierProps {
  orderId: string;
  orderNumber: string;
  currencyCode: string;
  pickupPinAttempts: number;
  pickupPinLockedUntil: string | null;
}

export function PickupPinVerifier({
  orderId,
  orderNumber,
  currencyCode,
  pickupPinAttempts,
  pickupPinLockedUntil,
}: PickupPinVerifierProps) {
  const verifyMutation = useVerifyPickupPinMutation();
  const pinInputRef = useRef<HTMLInputElement | null>(null);

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMinor, setSuccessMinor] = useState<number | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [localLockedUntil, setLocalLockedUntil] = useState<string | null>(null);
  const [localRemainingAttempts, setLocalRemainingAttempts] = useState<number | null>(
    null,
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  const effectiveLockedUntil = (() => {
    const dbMs = pickupPinLockedUntil ? Date.parse(pickupPinLockedUntil) : 0;
    const locMs = localLockedUntil ? Date.parse(localLockedUntil) : 0;
    if (Number.isFinite(locMs) && locMs >= dbMs && locMs > 0) return localLockedUntil;
    if (Number.isFinite(dbMs) && dbMs > 0) return pickupPinLockedUntil;
    return null;
  })();

  const lockedUntilMs = effectiveLockedUntil ? Date.parse(effectiveLockedUntil) : 0;
  const lockedRemainingMs =
    Number.isFinite(lockedUntilMs) && lockedUntilMs > nowMs
      ? lockedUntilMs - nowMs
      : 0;
  const isLocked = lockedRemainingMs > 0;

  useEffect(() => {
    if (!isLocked) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [isLocked]);

  const remainingAttempts =
    localRemainingAttempts !== null
      ? localRemainingAttempts
      : Math.max(0, MAX_PIN_ATTEMPTS - pickupPinAttempts);
  const attemptsUsed = Math.max(0, MAX_PIN_ATTEMPTS - remainingAttempts);

  const submitPin = useCallback(
    async (rawPin: string) => {
      setErrorMsg(null);
      if (isLocked) {
        setErrorMsg(
          'Demasiados intentos fallidos. Espera a que termine el bloqueo para volver a intentar.',
        );
        return;
      }

      const cleaned = rawPin.replace(/\D/g, '').slice(0, 6);
      if (!/^[0-9]{6}$/.test(cleaned)) {
        setErrorMsg('Ingresa los 6 dígitos numéricos del PIN del comprador.');
        return;
      }

      try {
        const data = await verifyMutation.mutateAsync({ orderId, pin: cleaned });

        if (!data || data.ok !== true) {
          setErrorMsg(data?.error ?? 'No se pudo verificar el PIN.');
          if (data?.locked_until) {
            setLocalLockedUntil(data.locked_until);
            setNowMs(Date.now());
          }
          if (typeof data?.remaining_attempts === 'number') {
            setLocalRemainingAttempts(data.remaining_attempts);
          }
          return;
        }

        setLocalLockedUntil(null);
        setLocalRemainingAttempts(null);
        setSuccessMinor(data.seller_net_minor);
        setPin('');
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : 'No se pudo verificar el PIN.',
        );
      }
    },
    [isLocked, orderId, verifyMutation],
  );

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submitPin(pin);
  }

  const handleDetectedPin = useCallback(
    (detectedPin: string) => {
      setScannerOpen(false);
      setPin(detectedPin);
      void submitPin(detectedPin);
    },
    [submitPin],
  );

  const handleFallbackToManual = useCallback(() => {
    setScannerOpen(false);
    window.setTimeout(() => {
      pinInputRef.current?.focus();
    }, 50);
  }, []);

  if (successMinor !== null) {
    return (
      <div
        role="status"
        className="flex items-start gap-2.5 rounded-xl border border-apex-500/40 bg-apex-500/10 p-4 text-sm text-emerald-100"
      >
        <CheckCircle2
          className="mt-0.5 h-5 w-5 shrink-0 text-apex-400"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold text-apex-400">
            Entrega verificada y fondos liberados
          </p>
          <p className="mt-0.5 text-xs text-emerald-100/90">
            Se acreditaron{' '}
            <strong>{formatMinorCurrency(successMinor, currencyCode)}</strong> netos en tu
            balance del libro mayor.
          </p>
        </div>
      </div>
    );
  }

  const controlsDisabled = verifyMutation.isPending || isLocked;

  return (
    <div className="rounded-xl border border-border-strong bg-surface-base p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
          <KeyRound className="h-4 w-4 text-apex-400" aria-hidden="true" />
          <span>Confirmar entrega presencial con QR o PIN</span>
        </div>

        <button
          type="button"
          disabled={controlsDisabled}
          onClick={() => setScannerOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-apex-500/40 bg-apex-500/10 px-3 py-1.5 text-xs font-semibold text-apex-400 transition-colors hover:bg-apex-500/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
          Escanear QR
        </button>
      </div>

      {isLocked && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <div>
            <p className="font-semibold text-red-300">
              Verificación bloqueada por seguridad
            </p>
            <p className="mt-0.5">
              Se alcanzó el límite de 5 intentos fallidos. Podrás volver a intentar en{' '}
              <strong className="font-mono">
                {formatLockCountdown(lockedRemainingMs)}
              </strong>
              .
            </p>
          </div>
        </div>
      )}

      {!isLocked && attemptsUsed > 0 && (
        <p className="mt-2 text-[11px] font-medium text-amber-300">
          Intentos restantes: {remainingAttempts} de {MAX_PIN_ATTEMPTS} antes del bloqueo
          de 15 minutos.
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-2.5 sm:flex-row">
        <input
          ref={pinInputRef}
          type="text"
          inputMode="numeric"
          maxLength={6}
          disabled={controlsDisabled}
          value={pin}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder="PIN de 6 dígitos"
          aria-label="PIN de 6 dígitos del comprador"
          className="h-11 flex-1 rounded-xl border border-border-subtle bg-surface-elevated px-4 font-mono text-base font-bold tracking-[0.25em] text-text-primary placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={controlsDisabled || pin.length !== 6}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {verifyMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          )}
          <span>Verificar PIN y liberar pago</span>
        </button>
      </form>

      {errorMsg && !isLocked && (
        <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs text-red-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {errorMsg}
        </p>
      )}

      <QrScannerModal
        isOpen={scannerOpen}
        orderId={orderId}
        orderNumber={orderNumber}
        onDetectedPin={handleDetectedPin}
        onClose={() => setScannerOpen(false)}
        onFallbackToManual={handleFallbackToManual}
      />
    </div>
  );
}
