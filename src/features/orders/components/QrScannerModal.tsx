import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  KeyRound,
  Loader2,
  QrCode,
  X,
} from 'lucide-react';

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect: (source: ImageBitmapSource) => Promise<BarcodeDetectorResult[]>;
}

type BarcodeDetectorConstructor = {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
};

type JsQrFn = typeof import('jsqr').default;

const APEX_PICKUP_REGEX = /^APEX-PICKUP:([0-9a-fA-F-]{36}):([0-9]{6})$/;
const MIN_SCAN_INTERVAL_MS = 140; // ~7 fps para evitar sobrecalentamiento móvil
const MAX_CANVAS_WIDTH = 640;

function getBarcodeDetectorCtor(): BarcodeDetectorConstructor | null {
  if (typeof window === 'undefined') return null;
  const candidate = (
    window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
  ).BarcodeDetector;
  return typeof candidate === 'function' ? candidate : null;
}

async function resolveNativeQrDetector(): Promise<BarcodeDetectorInstance | null> {
  const Ctor = getBarcodeDetectorCtor();
  if (!Ctor) return null;
  try {
    if (typeof Ctor.getSupportedFormats === 'function') {
      const formats = await Ctor.getSupportedFormats();
      if (!formats.includes('qr_code')) return null;
    }
    return new Ctor({ formats: ['qr_code'] });
  } catch {
    return null;
  }
}

function mapCameraError(err: unknown): string {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name: unknown }).name)
      : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Permiso de cámara denegado. Habilítalo en tu navegador o ingresa el PIN de 6 dígitos manualmente.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No se detectó una cámara disponible en este dispositivo. Usa el campo de PIN manual.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'La cámara está ocupada por otra aplicación. Ciérrala o ingresa el PIN manualmente.';
  }
  return 'No se pudo iniciar la cámara. Ingresa el PIN de 6 dígitos manualmente.';
}

interface QrScannerModalProps {
  isOpen: boolean;
  orderId: string;
  orderNumber: string;
  onDetectedPin: (pin: string) => void;
  onClose: () => void;
  onFallbackToManual: () => void;
}

export function QrScannerModal({
  isOpen,
  orderId,
  orderNumber,
  onDetectedPin,
  onClose,
  onFallbackToManual,
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanMsRef = useRef<number>(0);
  const handledRef = useRef<boolean>(false);

  const [status, setStatus] = useState<'initializing' | 'scanning' | 'error'>(
    'initializing',
  );
  const [engineLabel, setEngineLabel] = useState<'BarcodeDetector' | 'jsQR' | null>(
    null,
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
  }, []);

  const handleClose = useCallback(() => {
    stopCamera();
    onClose();
  }, [onClose, stopCamera]);

  const handleManualFallback = useCallback(() => {
    stopCamera();
    onFallbackToManual();
  }, [onFallbackToManual, stopCamera]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, handleClose]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    handledRef.current = false;
    lastScanMsRef.current = 0;
    setStatus('initializing');
    setCameraError(null);
    setScanNotice(null);
    setEngineLabel(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setCameraError(
        'Este navegador o conexión no permite acceder a la cámara. Ingresa el PIN de 6 dígitos manualmente.',
      );
      return;
    }

    let cancelled = false;
    let isDecoding = false;

    const handleRawValue = (rawValue: string): boolean => {
      const trimmed = rawValue.trim();
      if (!trimmed) return false;

      const match = APEX_PICKUP_REGEX.exec(trimmed);
      if (!match) {
        if (trimmed.startsWith('APEX-PICKUP:')) {
          setScanNotice('Código QR incompleto o inválido para entrega APEX Pro.');
        } else {
          setScanNotice('Este código QR no corresponde a una entrega de APEX Pro.');
        }
        return false;
      }

      const scannedOrderId = match[1]!;
      const scannedPin = match[2]!;

      if (scannedOrderId.toLowerCase() !== orderId.toLowerCase()) {
        setScanNotice('Este QR pertenece a otra orden.');
        return false;
      }

      handledRef.current = true;
      stopCamera();
      onDetectedPin(scannedPin);
      return true;
    };

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        // Atributos explícitos requeridos para reproducción en línea en iOS Safari
        video.setAttribute('playsinline', 'true');
        video.muted = true;
        video.srcObject = stream;
        await video.play();

        if (cancelled) {
          stopCamera();
          return;
        }

        let nativeDetector: BarcodeDetectorInstance | null =
          await resolveNativeQrDetector();
        let jsQrDecoder: JsQrFn | null = null;

        if (!nativeDetector) {
          const mod = await import('jsqr');
          jsQrDecoder = mod.default;
          if (cancelled) {
            stopCamera();
            return;
          }
          setEngineLabel('jsQR');
        } else {
          setEngineLabel('BarcodeDetector');
        }

        setStatus('scanning');

        const scanLoop = (timestamp: number) => {
          if (cancelled || handledRef.current) return;

          if (timestamp - lastScanMsRef.current < MIN_SCAN_INTERVAL_MS || isDecoding) {
            rafRef.current = requestAnimationFrame(scanLoop);
            return;
          }

          const activeVideo = videoRef.current;
          if (
            !activeVideo ||
            activeVideo.readyState < 2 ||
            activeVideo.videoWidth === 0 ||
            activeVideo.videoHeight === 0
          ) {
            rafRef.current = requestAnimationFrame(scanLoop);
            return;
          }

          lastScanMsRef.current = timestamp;

          if (nativeDetector) {
            isDecoding = true;
            nativeDetector
              .detect(activeVideo)
              .then((results) => {
                if (cancelled || handledRef.current) return;
                for (const item of results) {
                  if (item.rawValue && handleRawValue(item.rawValue)) {
                    return;
                  }
                }
              })
              .catch(async () => {
                // Fallback en caliente a jsQR si BarcodeDetector falla en runtime
                if (cancelled || handledRef.current) return;
                try {
                  const mod = await import('jsqr');
                  nativeDetector = null;
                  jsQrDecoder = mod.default;
                  if (!cancelled) setEngineLabel('jsQR');
                } catch {
                  // Ignorar si no se pudo cargar el fallback
                }
              })
              .finally(() => {
                isDecoding = false;
                if (!cancelled && !handledRef.current) {
                  rafRef.current = requestAnimationFrame(scanLoop);
                }
              });
            return;
          }

          if (jsQrDecoder) {
            const canvas = canvasRef.current;
            if (canvas) {
              const scale =
                activeVideo.videoWidth > MAX_CANVAS_WIDTH
                  ? MAX_CANVAS_WIDTH / activeVideo.videoWidth
                  : 1;
              const width = Math.max(1, Math.round(activeVideo.videoWidth * scale));
              const height = Math.max(1, Math.round(activeVideo.videoHeight * scale));

              if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
              }

              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(activeVideo, 0, 0, width, height);
                const imageData = ctx.getImageData(0, 0, width, height);
                const decoded = jsQrDecoder(imageData.data, width, height, {
                  inversionAttempts: 'dontInvert',
                });
                if (decoded?.data && handleRawValue(decoded.data)) {
                  return;
                }
              }
            }
          }

          rafRef.current = requestAnimationFrame(scanLoop);
        };

        rafRef.current = requestAnimationFrame(scanLoop);
      } catch (err: unknown) {
        if (!cancelled) {
          stopCamera();
          setStatus('error');
          setCameraError(mapCameraError(err));
        }
      }
    }

    void start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, orderId, onDetectedPin, stopCamera]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 backdrop-blur-sm sm:items-center"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-border-subtle bg-surface-elevated p-5 shadow-2xl shadow-black/70 sm:p-6">
        <button
          type="button"
          onClick={handleClose}
          aria-label="Cerrar escáner QR"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5 pr-8">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-apex-500/15 text-apex-400">
            <QrCode className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="qr-scanner-modal-title"
              className="font-display text-lg font-bold text-text-primary"
            >
              Escanear QR · {orderNumber}
            </h2>
            <p className="text-xs text-text-secondary">
              Apunta la cámara al código del comprador para liberar el pago.
            </p>
          </div>
        </div>

        <div className="relative mt-4 overflow-hidden rounded-2xl border border-border-strong bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="aspect-square w-full object-cover"
          />
          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

          {status === 'scanning' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <div className="h-52 w-52 rounded-2xl border-2 border-apex-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
          )}

          {status === 'initializing' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 text-xs text-zinc-200">
              <Loader2 className="h-6 w-6 animate-spin text-apex-400" aria-hidden="true" />
              <span>Abriendo cámara...</span>
            </div>
          )}

          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface-base/95 p-5 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
                <Camera className="h-6 w-6" aria-hidden="true" />
              </span>
              <p className="text-sm font-semibold text-text-primary">
                Cámara no disponible
              </p>
              <p className="text-xs leading-relaxed text-text-secondary">
                {cameraError}
              </p>
            </div>
          )}
        </div>

        {scanNotice && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
              aria-hidden="true"
            />
            <span>{scanNotice}</span>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleManualFallback}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-4 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Ingresar PIN manualmente</span>
          </button>

          <div className="flex items-center justify-between text-[11px] text-text-muted">
            <span>
              {engineLabel === 'jsQR'
                ? 'Modo compatible universal (jsQR)'
                : engineLabel === 'BarcodeDetector'
                  ? 'Detección nativa acelerada'
                  : 'Compatible con iOS Safari, Android, Firefox y Desktop'}
            </span>
            <button
              type="button"
              onClick={handleClose}
              className="font-semibold text-text-secondary hover:text-text-primary"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
