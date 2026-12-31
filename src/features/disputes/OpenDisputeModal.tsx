import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import type { DisputeReason } from '../../lib/database.types';
import {
  MAX_INITIAL_EVIDENCE_FILES,
  openDisputeSchema,
  useOpenDisputeMutation,
} from './queries';
import { DISPUTE_REASONS, DISPUTE_REASON_LABELS } from './sla';

interface StagedEvidenceFile {
  id: string;
  file: File;
  previewUrl: string;
}

interface OpenDisputeModalProps {
  isOpen: boolean;
  currentUserId: string | undefined;
  orderId: string;
  orderNumber: string;
  onSuccess?: () => void;
  onClose: () => void;
}

export function OpenDisputeModal({
  isOpen,
  currentUserId,
  orderId,
  orderNumber,
  onSuccess,
  onClose,
}: OpenDisputeModalProps) {
  const openDisputeMutation = useOpenDisputeMutation(currentUserId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stagedRef = useRef<StagedEvidenceFile[]>([]);

  const [reason, setReason] = useState<DisputeReason>('not_as_described');
  const [description, setDescription] = useState('');
  const [stagedFiles, setStagedFiles] = useState<StagedEvidenceFile[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  stagedRef.current = stagedFiles;

  function revokeAll(items: StagedEvidenceFile[]) {
    for (const item of items) {
      URL.revokeObjectURL(item.previewUrl);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    setReason('not_as_described');
    setDescription('');
    setErrorMsg(null);
    setStagedFiles((prev) => {
      revokeAll(prev);
      return [];
    });
  }, [isOpen, orderId]);

  useEffect(() => {
    return () => {
      revokeAll(stagedRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !openDisputeMutation.isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, openDisputeMutation.isPending, onClose]);

  if (!isOpen) return null;

  function handleFilePick(e: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selected.length === 0) return;

    setErrorMsg(null);
    const remaining = MAX_INITIAL_EVIDENCE_FILES - stagedFiles.length;
    if (remaining <= 0) {
      setErrorMsg(`Puedes adjuntar máximo ${MAX_INITIAL_EVIDENCE_FILES} fotos iniciales.`);
      return;
    }

    const accepted: StagedEvidenceFile[] = [];
    for (const file of selected.slice(0, remaining)) {
      if (!file.type.startsWith('image/')) {
        setErrorMsg('Solo se permiten imágenes (JPEG, PNG o WebP).');
        continue;
      }
      accepted.push({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (accepted.length > 0) {
      setStagedFiles((prev) => [...prev, ...accepted]);
    }
  }

  function handleRemoveFile(id: string) {
    setStagedFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = openDisputeSchema.safeParse({
      orderId,
      reason,
      description,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Revisa el formulario.');
      return;
    }

    try {
      await openDisputeMutation.mutateAsync({
        orderId: parsed.data.orderId,
        reason: parsed.data.reason,
        description: parsed.data.description,
        files: stagedFiles.map((s) => s.file),
      });
      revokeAll(stagedFiles);
      setStagedFiles([]);
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo abrir la disputa. Intenta nuevamente.',
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="open-dispute-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !openDisputeMutation.isPending) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="relative max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-border-subtle bg-surface-elevated p-5 shadow-2xl shadow-black/60 sm:p-6"
      >
        <button
          type="button"
          disabled={openDisputeMutation.isPending}
          onClick={onClose}
          aria-label="Cerrar reporte de problema"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-text-muted hover:bg-surface-muted hover:text-text-primary disabled:opacity-50"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="space-y-1 pr-8">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-orange-300">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Protección de compra · {orderNumber}
          </p>
          <h2
            id="open-dispute-title"
            className="font-display text-xl font-bold text-text-primary"
          >
            Reportar un problema
          </h2>
          <p className="text-xs leading-relaxed text-text-secondary">
            Al abrir una disputa, el Pago Protegido queda retenido en pausa y un
            administrador revisará el caso en un SLA máximo de 48 horas.
          </p>
        </div>

        <div>
          <label
            htmlFor="dispute-reason"
            className="mb-1.5 block text-xs font-medium text-text-secondary"
          >
            Motivo del reporte
          </label>
          <select
            id="dispute-reason"
            disabled={openDisputeMutation.isPending}
            value={reason}
            onChange={(e) => setReason(e.target.value as DisputeReason)}
            className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base px-3.5 text-sm text-text-primary focus:border-apex-500 focus:outline-none disabled:opacity-50"
          >
            {DISPUTE_REASONS.map((key) => (
              <option key={key} value={key}>
                {DISPUTE_REASON_LABELS[key]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="dispute-description"
              className="text-xs font-medium text-text-secondary"
            >
              Describe lo sucedido
            </label>
            <span className="text-[11px] tabular-nums text-text-muted">
              {description.length}/2000
            </span>
          </div>
          <textarea
            id="dispute-description"
            rows={4}
            maxLength={2000}
            required
            disabled={openDisputeMutation.isPending}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="Explica claramente qué ocurrió (mín. 10 caracteres). Ejemplo: estado del paquete, diferencia respecto a las fotos o falta de entrega..."
            className="w-full rounded-xl border border-border-subtle bg-surface-base px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:opacity-50"
          />
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-text-secondary">
              Evidencias fotográficas (opcional, máx. {MAX_INITIAL_EVIDENCE_FILES})
            </span>
            <button
              type="button"
              disabled={
                openDisputeMutation.isPending ||
                stagedFiles.length >= MAX_INITIAL_EVIDENCE_FILES
              }
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-surface-muted px-3 text-xs font-semibold text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
              Adjuntar foto
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleFilePick}
              className="hidden"
            />
          </div>

          <p className="text-[11px] text-text-muted">
            Las fotos se comprimen a WebP sin metadatos EXIF y se guardan en un bucket
            privado accesible solo a las partes y administradores.
          </p>

          {stagedFiles.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {stagedFiles.map((item) => (
                <div
                  key={item.id}
                  className="relative overflow-hidden rounded-xl border border-border-subtle bg-black"
                >
                  <img
                    src={item.previewUrl}
                    alt="Evidencia adjunta"
                    className="h-24 w-full object-cover"
                  />
                  <button
                    type="button"
                    disabled={openDisputeMutation.isPending}
                    onClick={() => handleRemoveFile(item.id)}
                    aria-label="Quitar foto"
                    className="absolute top-1.5 right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-red-300 hover:bg-red-500/80 hover:text-white"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {errorMsg && (
          <p role="alert" className="flex items-start gap-2 text-xs text-red-400">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </p>
        )}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            disabled={openDisputeMutation.isPending}
            onClick={onClose}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border-strong bg-surface-muted text-sm font-medium text-text-primary hover:bg-surface-hover disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={
              openDisputeMutation.isPending || description.trim().length < 10
            }
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-orange-500 text-sm font-semibold text-surface-base transition-colors hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {openDisputeMutation.isPending && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>Abrir disputa</span>
          </button>
        </div>
      </form>
    </div>
  );
}
