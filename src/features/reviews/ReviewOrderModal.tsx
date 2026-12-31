import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, ShieldCheck, Star, X } from 'lucide-react';
import { formatUsernameHandle } from '../../lib/sanitize';
import {
  createOrderReviewSchema,
  useCreateOrderReviewMutation,
} from './queries';

const RATING_LABELS: Record<number, string> = {
  1: 'Muy mala experiencia',
  2: 'Por debajo de lo esperado',
  3: 'Experiencia aceptable',
  4: 'Buena experiencia',
  5: 'Excelente transacción',
};

interface ReviewOrderModalProps {
  isOpen: boolean;
  currentUserId: string | undefined;
  orderId: string;
  orderNumber: string;
  counterpartyUsername: string;
  counterpartyRoleLabel: string;
  onSuccess?: (rating: number) => void;
  onClose: () => void;
}

export function ReviewOrderModal({
  isOpen,
  currentUserId,
  orderId,
  orderNumber,
  counterpartyUsername,
  counterpartyRoleLabel,
  onSuccess,
  onClose,
}: ReviewOrderModalProps) {
  const createReviewMutation = useCreateOrderReviewMutation(currentUserId);

  const [rating, setRating] = useState<number>(5);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRating(5);
    setHoveredRating(0);
    setComment('');
    setErrorMsg(null);
  }, [isOpen, orderId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !createReviewMutation.isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, createReviewMutation.isPending, onClose]);

  if (!isOpen) return null;

  const displayRating = hoveredRating > 0 ? hoveredRating : rating;
  const counterpartyHandle = formatUsernameHandle(counterpartyUsername) || '@usuario';

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = createOrderReviewSchema.safeParse({
      orderId,
      rating,
      comment,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Revisa tu calificación.');
      return;
    }

    try {
      const result = await createReviewMutation.mutateAsync(parsed.data);
      onSuccess?.(result.rating);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar tu reseña. Inténtalo nuevamente.',
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-order-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !createReviewMutation.isPending) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="relative w-full max-w-md space-y-5 rounded-2xl border border-border-subtle bg-surface-elevated p-5 shadow-2xl shadow-black/60 sm:p-6"
      >
        <button
          type="button"
          disabled={createReviewMutation.isPending}
          onClick={onClose}
          aria-label="Cerrar modal de reseña"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-text-muted hover:bg-surface-muted hover:text-text-primary disabled:opacity-50"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="space-y-1 pr-8">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-apex-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Reseña verificada · {orderNumber}
          </p>
          <h2
            id="review-order-modal-title"
            className="font-display text-xl font-bold text-text-primary"
          >
            Calificar experiencia
          </h2>
          <p className="text-xs text-text-secondary">
            ¿Cómo fue tu transacción con{' '}
            <strong className="text-text-primary">{counterpartyHandle}</strong> (
            {counterpartyRoleLabel})?
          </p>
        </div>

        <fieldset className="space-y-2 rounded-xl border border-border-subtle bg-surface-base p-4 text-center">
          <legend className="sr-only">Selecciona tu calificación de 1 a 5 estrellas</legend>
          <div
            className="flex items-center justify-center gap-2"
            onMouseLeave={() => setHoveredRating(0)}
          >
            {[1, 2, 3, 4, 5].map((value) => {
              const active = value <= displayRating;
              return (
                <button
                  key={value}
                  type="button"
                  disabled={createReviewMutation.isPending}
                  onMouseEnter={() => setHoveredRating(value)}
                  onFocus={() => setHoveredRating(value)}
                  onBlur={() => setHoveredRating(0)}
                  onClick={() => setRating(value)}
                  aria-label={`${value} ${value === 1 ? 'estrella' : 'estrellas'}`}
                  aria-pressed={rating === value}
                  className="rounded-lg p-1.5 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-apex-500 disabled:opacity-50"
                >
                  <Star
                    className={`h-8 w-8 transition-colors ${
                      active
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-text-muted/60 hover:text-amber-300'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
          <p className="text-xs font-semibold text-amber-300">
            {displayRating} / 5 · {RATING_LABELS[displayRating] ?? ''}
          </p>
        </fieldset>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="review-comment"
              className="text-xs font-medium text-text-secondary"
            >
              Comentario (opcional)
            </label>
            <span className="text-[11px] tabular-nums text-text-muted">
              {comment.length}/600
            </span>
          </div>
          <textarea
            id="review-comment"
            rows={4}
            maxLength={600}
            disabled={createReviewMutation.isPending}
            value={comment}
            onChange={(e) => {
              setComment(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="Cuéntale a la comunidad sobre la puntualidad, estado del artículo o comunicación..."
            className="w-full rounded-xl border border-border-subtle bg-surface-base px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:opacity-50"
          />
        </div>

        {errorMsg && (
          <p role="alert" className="flex items-start gap-2 text-xs text-red-400">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </p>
        )}

        <div className="flex gap-2.5">
          <button
            type="button"
            disabled={createReviewMutation.isPending}
            onClick={onClose}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border-strong bg-surface-muted text-sm font-medium text-text-primary hover:bg-surface-hover disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={createReviewMutation.isPending}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-apex-500 text-sm font-semibold text-surface-base hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {createReviewMutation.isPending && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>Publicar reseña</span>
          </button>
        </div>
      </form>
    </div>
  );
}
