import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { formatMinorCurrency } from '../../lib/money';
import { formatUsernameHandle } from '../../lib/sanitize';
import { DisputeEvidenceThumb } from './DisputeEvidenceThumb';
import {
  useAddDisputeEvidenceMutation,
  useDisputeEvidenceQuery,
  type DisputeWithParties,
} from './queries';
import {
  DISPUTE_REASON_LABELS,
  DISPUTE_RESOLUTION_LABELS,
  DISPUTE_STATUS_META,
  formatSlaRemaining,
} from './sla';

interface DisputeDetailDrawerProps {
  dispute: DisputeWithParties | null;
  orderNumber: string;
  currencyCode: string;
  currentUserId: string | undefined;
  onClose: () => void;
}

export function DisputeDetailDrawer({
  dispute,
  orderNumber,
  currencyCode,
  currentUserId,
  onClose,
}: DisputeDetailDrawerProps) {
  const isOpen = dispute !== null;
  const evidenceQuery = useDisputeEvidenceQuery(dispute?.id, isOpen);
  const addEvidenceMutation = useAddDisputeEvidenceMutation(currentUserId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [note, setNote] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  previewUrlRef.current = previewUrl;

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setNote('');
    setSelectedFile(null);
    setErrorMsg(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [isOpen, dispute?.id]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !addEvidenceMutation.isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, addEvidenceMutation.isPending, onClose]);

  if (!dispute) return null;

  const statusMeta = DISPUTE_STATUS_META[dispute.status];
  const sla = formatSlaRemaining(dispute.sla_due_at, nowMs);
  const openerHandle = formatUsernameHandle(dispute.opener?.username) || '@usuario';
  const resolverHandle = formatUsernameHandle(dispute.resolver?.username) || '@admin';
  const evidenceItems = evidenceQuery.data ?? [];

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Solo se permiten archivos de imagen.');
      return;
    }
    setErrorMsg(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setSelectedFile(file);
  }

  function handleClearFile() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
  }

  async function handleSubmitEvidence(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dispute) return;
    setErrorMsg(null);

    const trimmed = note.trim();
    if (!trimmed && !selectedFile) {
      setErrorMsg('Escribe un comentario o adjunta una foto.');
      return;
    }

    try {
      await addEvidenceMutation.mutateAsync({
        disputeId: dispute.id,
        orderId: dispute.order_id,
        note: trimmed,
        file: selectedFile,
      });
      setNote('');
      handleClearFile();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo enviar la evidencia.',
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispute-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !addEvidenceMutation.isPending) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-border-subtle bg-surface-elevated shadow-2xl">
        {/* Drawer Header */}
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border-subtle px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-text-muted">
                {orderNumber}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
              {dispute.status !== 'resolved' && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    sla.isOverdue
                      ? 'border-red-500/40 bg-red-500/15 text-red-300'
                      : sla.isUrgent
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        : 'border-sky-500/35 bg-sky-500/10 text-sky-300'
                  }`}
                >
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {sla.label}
                </span>
              )}
            </div>
            <h2
              id="dispute-drawer-title"
              className="font-display text-lg font-bold text-text-primary"
            >
              Disputa: {DISPUTE_REASON_LABELS[dispute.reason]}
            </h2>
          </div>

          <button
            type="button"
            disabled={addEvidenceMutation.isPending}
            onClick={onClose}
            aria-label="Cerrar panel de disputa"
            className="rounded-lg p-1.5 text-text-muted hover:bg-surface-muted hover:text-text-primary disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Initial Report */}
          <section className="rounded-2xl border border-border-subtle bg-surface-base p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
              <span>
                Abierta por <strong className="text-text-primary">{openerHandle}</strong>
              </span>
              <span>
                {new Date(dispute.created_at).toLocaleString('es-NI', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
            </div>
            <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-text-secondary">
              {dispute.description}
            </p>
          </section>

          {/* Final Admin Resolution */}
          {dispute.status === 'resolved' && dispute.resolution && (
            <section className="rounded-2xl border border-apex-500/35 bg-apex-500/10 p-4">
              <div className="flex items-center gap-2 text-apex-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-text-primary">
                  Fallo final de administración
                </h3>
              </div>
              <p className="mt-2 text-sm font-semibold text-apex-400">
                {DISPUTE_RESOLUTION_LABELS[dispute.resolution]}
              </p>
              {dispute.refund_minor !== null && dispute.refund_minor > 0 && (
                <p className="mt-1 font-mono text-xs text-emerald-100">
                  Reembolso registrado:{' '}
                  {formatMinorCurrency(dispute.refund_minor, currencyCode)}
                </p>
              )}
              {dispute.resolution_notes && (
                <p className="mt-2 whitespace-pre-line rounded-xl border border-apex-500/20 bg-surface-base/70 p-3 text-xs leading-relaxed text-text-secondary">
                  {dispute.resolution_notes}
                </p>
              )}
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-text-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                Resuelta por {resolverHandle}
                {dispute.resolved_at
                  ? ` el ${new Date(dispute.resolved_at).toLocaleString('es-NI', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}`
                  : ''}
              </p>
            </section>
          )}

          {/* Evidence Timeline */}
          <section className="space-y-3">
            <h3 className="font-display text-sm font-bold text-text-primary">
              Historial de evidencias y descargos ({evidenceItems.length})
            </h3>

            {evidenceQuery.isLoading ? (
              <div className="flex min-h-[100px] items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-base text-xs text-text-secondary">
                <Loader2 className="h-4 w-4 animate-spin text-apex-400" aria-hidden="true" />
                <span>Cargando evidencias...</span>
              </div>
            ) : evidenceItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border-strong bg-surface-base px-4 py-6 text-center text-xs text-text-muted">
                Aún no se han adjuntado evidencias adicionales.
              </p>
            ) : (
              <ul className="space-y-3">
                {evidenceItems.map((ev) => {
                  const submitterHandle =
                    formatUsernameHandle(ev.submitter?.username) || '@usuario';
                  const roleTag =
                    ev.submitted_by === dispute.buyer_id
                      ? 'Comprador'
                      : ev.submitted_by === dispute.seller_id
                        ? 'Vendedor'
                        : 'Admin';
                  return (
                    <li
                      key={ev.id}
                      className="rounded-2xl border border-border-subtle bg-surface-base p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5">
                          <strong className="text-text-primary">{submitterHandle}</strong>
                          <span className="rounded-full border border-border-strong bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-text-secondary">
                            {roleTag}
                          </span>
                        </span>
                        <span className="text-text-muted">
                          {new Date(ev.created_at).toLocaleString('es-NI', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                      </div>
                      {ev.note && (
                        <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-text-secondary">
                          {ev.note}
                        </p>
                      )}
                      {ev.storage_path && (
                        <div className="mt-2.5 max-w-[260px]">
                          <DisputeEvidenceThumb
                            storagePath={ev.storage_path}
                            alt={`Evidencia de ${submitterHandle}`}
                            className="h-36 w-full object-cover"
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Add Evidence Form (when open or under review) */}
        {dispute.status !== 'resolved' && (
          <form
            onSubmit={(e) => void handleSubmitEvidence(e)}
            className="safe-bottom shrink-0 space-y-2.5 border-t border-border-subtle bg-surface-base p-4"
          >
            {previewUrl && (
              <div className="relative inline-block overflow-hidden rounded-xl border border-border-strong">
                <img
                  src={previewUrl}
                  alt="Vista previa de nueva evidencia"
                  className="h-20 w-20 object-cover"
                />
                <button
                  type="button"
                  onClick={handleClearFile}
                  aria-label="Quitar imagen adjunta"
                  className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/80 text-red-300"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            )}

            <textarea
              rows={2}
              maxLength={1000}
              disabled={addEvidenceMutation.isPending}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Agrega un descargo o comentario para el equipo de revisión..."
              className="w-full rounded-xl border border-border-subtle bg-surface-elevated px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:opacity-50"
            />

            {errorMsg && (
              <p role="alert" className="flex items-center gap-1.5 text-xs text-red-400">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={addEvidenceMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-surface-muted px-3 text-xs font-semibold text-text-primary hover:bg-surface-hover disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                Foto
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="submit"
                disabled={
                  addEvidenceMutation.isPending || (!note.trim() && !selectedFile)
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-apex-500 px-4 text-xs font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {addEvidenceMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Enviar evidencia
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
