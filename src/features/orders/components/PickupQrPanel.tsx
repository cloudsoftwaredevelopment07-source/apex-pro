import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Loader2, QrCode, ShieldAlert } from 'lucide-react';
import { usePickupSecretQuery } from '../queries';

interface PickupQrPanelProps {
  orderId: string;
}

export function PickupQrPanel({ orderId }: PickupQrPanelProps) {
  const secretQuery = usePickupSecretQuery(orderId, true);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const secret = secretQuery.data;

  useEffect(() => {
    if (!secret?.qr_payload) {
      setQrDataUrl(null);
      return;
    }

    let cancelled = false;
    setQrError(null);

    QRCode.toDataURL(secret.qr_payload, {
      width: 220,
      margin: 2,
      color: {
        dark: '#09090b',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setQrError('No se pudo generar el código QR local. Usa el PIN de 6 dígitos.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [secret?.qr_payload]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopyPin() {
    if (!secret?.pin_code) return;
    try {
      await navigator.clipboard.writeText(secret.pin_code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (secretQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-base p-4 text-xs text-text-secondary">
        <Loader2 className="h-4 w-4 animate-spin text-apex-400" aria-hidden="true" />
        Cargando código de entrega presencial...
      </div>
    );
  }

  if (secretQuery.isError || !secret) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200"
      >
        {secretQuery.error instanceof Error
          ? secretQuery.error.message
          : 'No se encontró el código QR/PIN para esta orden.'}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-apex-500/30 bg-apex-500/5 p-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-apex-400">
        <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Código de verificación presencial (solo visible para ti)</span>
      </div>

      <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <div className="shrink-0 overflow-hidden rounded-xl border border-border-strong bg-white p-2">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Código QR de entrega para PIN ${secret.pin_code}`}
              className="h-40 w-40 object-contain"
            />
          ) : qrError ? (
            <div className="flex h-40 w-40 items-center justify-center p-2 text-center text-[11px] text-zinc-700">
              {qrError}
            </div>
          ) : (
            <div className="flex h-40 w-40 items-center justify-center text-zinc-500">
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="flex-1 space-y-3 text-center sm:text-left">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
              PIN de 6 dígitos
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="rounded-xl border border-border-strong bg-surface-base px-4 py-2 font-mono text-2xl font-extrabold tracking-[0.28em] text-text-primary tabular-nums">
                {secret.pin_code}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyPin()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-subtle bg-surface-muted px-3 text-xs font-semibold text-text-secondary transition-colors hover:text-text-primary"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copiar
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-left text-xs text-amber-100">
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
              aria-hidden="true"
            />
            <span>
              Muestra este código al vendedor únicamente cuando hayas revisado el artículo
              en persona.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
