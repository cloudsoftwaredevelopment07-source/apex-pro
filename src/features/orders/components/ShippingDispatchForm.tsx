import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  Loader2,
  PackageCheck,
  Truck,
  X,
} from 'lucide-react';
import { useMarkOrderShippedMutation } from '../queries';

interface ShippingDispatchFormProps {
  orderId: string;
  sellerId: string;
}

export function ShippingDispatchForm({
  orderId,
  sellerId,
}: ShippingDispatchFormProps) {
  const shipMutation = useMarkOrderShippedMutation();

  const [carrier, setCarrier] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function handleFileSelected(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecciona una imagen válida del paquete sellado.');
      return;
    }
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setProofFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setErrorMsg(null);
  }

  function handleClearFile() {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setProofFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    if (carrier.trim().length < 2) {
      setErrorMsg('Indica la empresa de envío o mensajería.');
      return;
    }
    if (trackingCode.trim().length < 3) {
      setErrorMsg('Indica un número de guía o referencia válida.');
      return;
    }
    if (!proofFile) {
      setErrorMsg('Sube la foto obligatoria del paquete sellado antes de despachar.');
      return;
    }

    try {
      await shipMutation.mutateAsync({
        orderId,
        userId: sellerId,
        carrier: carrier.trim(),
        trackingCode: trackingCode.trim(),
        proofFile,
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo registrar el envío.',
      );
    }
  }

  const isBusy = shipMutation.isPending;

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-3 rounded-xl border border-border-strong bg-surface-base p-4"
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
        <Truck className="h-4 w-4 text-apex-400" aria-hidden="true" />
        <span>Registrar despacho y foto de empaque sellado</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`carrier-${orderId}`}
            className="mb-1 block text-[11px] font-medium text-text-secondary"
          >
            Empresa / mensajería *
          </label>
          <input
            id={`carrier-${orderId}`}
            type="text"
            maxLength={60}
            disabled={isBusy}
            value={carrier}
            onChange={(e) => setCarrier(e.target.value)}
            placeholder="Ej. CargoTrans, DHL, Motorizado"
            className="h-10 w-full rounded-xl border border-border-subtle bg-surface-elevated px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor={`tracking-${orderId}`}
            className="mb-1 block text-[11px] font-medium text-text-secondary"
          >
            Número de guía / referencia *
          </label>
          <input
            id={`tracking-${orderId}`}
            type="text"
            maxLength={80}
            disabled={isBusy}
            value={trackingCode}
            onChange={(e) => setTrackingCode(e.target.value)}
            placeholder="Ej. CT-948201"
            className="h-10 w-full rounded-xl border border-border-subtle bg-surface-elevated px-3 font-mono text-sm text-text-primary placeholder:font-sans placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:opacity-50"
          />
        </div>
      </div>

      {/* Sealed package proof upload */}
      <div>
        <span className="mb-1 block text-[11px] font-medium text-text-secondary">
          Foto obligatoria del paquete sellado *
        </span>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          disabled={isBusy}
          onChange={(e) => handleFileSelected(e.target.files?.[0])}
          className="hidden"
          id={`proof-file-${orderId}`}
        />

        {previewUrl ? (
          <div className="flex items-center gap-3 rounded-xl border border-apex-500/35 bg-surface-elevated p-2.5">
            <img
              src={previewUrl}
              alt="Vista previa del paquete sellado"
              className="h-16 w-16 rounded-lg object-cover"
            />
            <div className="min-w-0 flex-1 text-xs">
              <p className="truncate font-semibold text-text-primary">
                {proofFile?.name}
              </p>
              <p className="text-text-muted">
                Se comprimirá en WebP privado (bucket order-proofs) al enviar.
              </p>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleClearFile}
              aria-label="Quitar foto"
              className="rounded-lg p-1.5 text-text-muted hover:bg-surface-muted hover:text-text-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <label
            htmlFor={`proof-file-${orderId}`}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong bg-surface-elevated px-4 py-3 text-xs font-semibold text-text-secondary transition-colors hover:border-apex-500 hover:text-apex-400"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>Adjuntar foto del paquete sellado</span>
          </label>
        )}
      </div>

      {errorMsg && (
        <p role="alert" className="flex items-center gap-1.5 text-xs text-red-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {errorMsg}
        </p>
      )}

      <button
        type="submit"
        disabled={isBusy}
        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-4 text-xs font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
      >
        {isBusy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Comprimiendo foto y subiendo prueba...</span>
          </>
        ) : (
          <>
            <PackageCheck className="h-4 w-4" aria-hidden="true" />
            <span>Marcar como enviado</span>
          </>
        )}
      </button>
    </form>
  );
}
