import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  X,
} from 'lucide-react';
import { formatMinorCurrency } from '../../../lib/money';
import { useVerifyPickupPinMutation } from '../queries';

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect: (source: ImageBitmapSource) => Promise<BarcodeDetectorResult[]>;
}

type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorInstance;

function getBarcodeDetectorCtor(): BarcodeDetectorConstructor | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
    .BarcodeDetector;
  return typeof candidate === 'function' ? candidate : null;
}

interface PickupPinVerifierProps {
  orderId: string;
  currencyCode: string;
}

export function PickupPinVerifier({ orderId, currencyCode }: PickupPinVerifierProps) {
  const verifyMutation = useVerifyPickupPinMutation();

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMinor, setSuccessMinor] = useState<number | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const canScanQr =
    getBarcodeDetectorCtor() !== null &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (!scannerOpen) {
      stopCamera();
      return;
    }

    const DetectorCtor = getBarcodeDetectorCtor();
    if (!DetectorCtor || !navigator.mediaDevices?.getUserMedia) {
      setScannerError('Tu navegador no soporta escaneo QR con cámara.');
      return;
    }

    let cancelled = false;
    setScannerError(null);

    async function startScanner() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        const detector = new DetectorCtor!({ formats: ['qr_code'] });

        const scanFrame = () => {
          if (cancelled) return;
          const activeVideo = videoRef.current;
          if (!activeVideo || activeVideo.readyState < 2) {
            rafRef.current = requestAnimationFrame(scanFrame);
            return;
          }

          detector
            .detect(activeVideo)
            .then((results) => {
              if (cancelled) return;
              for (const item of results) {
                const raw = item.rawValue?.trim() ?? '';
                if (raw.startsWith('APEX-PICKUP:')) {
                  const parts = raw.split(':');
                  const qrOrderId = parts[1] ?? '';
                  const qrPin = parts[2] ?? '';
                  if (qrOrderId !== orderId) {
                    setScannerError(
                      'El código QR escaneado pertenece a otra orden distinta.',
                    );
                  } else if (/^[0-9]{6}$/.test(qrPin)) {
                    setPin(qrPin);
                    setErrorMsg(null);
                    setScannerOpen(false);
                    stopCamera();
                    return;
                  }
                }
              }
              rafRef.current = requestAnimationFrame(scanFrame);
            })
            .catch(() => {
              if (!cancelled) {
                rafRef.current = requestAnimationFrame(scanFrame);
              }
            });
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      } catch {
        if (!cancelled) {
          setScannerError(
            'No se pudo abrir la cámara. Verifica los permisos o ingresa el PIN manualmente.',
          );
        }
      }
    }

    void startScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [scannerOpen, orderId, stopCamera]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    const cleaned = pin.replace(/\D/g, '').slice(0, 6);
    if (!/^[0-9]{6}$/.test(cleaned)) {
      setErrorMsg('Ingresa los 6 dígitos numéricos del PIN del comprador.');
      return;
    }

    try {
      const result = await verifyMutation.mutateAsync({ orderId, pin: cleaned });
      setSuccessMinor(result.seller_net_minor);
      setPin('');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo verificar el PIN.',
      );
    }
  }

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

  return (
    <div className="rounded-xl border border-border-strong bg-surface-base p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
          <KeyRound className="h-4 w-4 text-apex-400" aria-hidden="true" />
          <span>Confirmar entrega presencial con PIN</span>
        </div>

        {canScanQr && (
          <button
            type="button"
            onClick={() => setScannerOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-apex-500/40 bg-apex-500/10 px-2.5 py-1 text-xs font-semibold text-apex-400 transition-colors hover:bg-apex-500/20"
          >
            {scannerOpen ? (
              <>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Cerrar cámara
              </>
            ) : (
              <>
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Escanear QR
              </>
            )}
          </button>
        )}
      </div>

      {scannerOpen && (
        <div className="mt-3 overflow-hidden rounded-xl border border-border-subtle bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            className="aspect-video w-full object-cover"
          />
          {scannerError && (
            <p className="p-2.5 text-xs text-amber-300">{scannerError}</p>
          )}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-3 flex flex-col gap-2.5 sm:flex-row">
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          disabled={verifyMutation.isPending}
          value={pin}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder="PIN de 6 dígitos"
          aria-label="PIN de 6 dígitos del comprador"
          className="h-11 flex-1 rounded-xl border border-border-subtle bg-surface-elevated px-4 font-mono text-base font-bold tracking-[0.25em] text-text-primary placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={verifyMutation.isPending || pin.length !== 6}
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

      {errorMsg && (
        <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs text-red-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {errorMsg}
        </p>
      )}
    </div>
  );
}
