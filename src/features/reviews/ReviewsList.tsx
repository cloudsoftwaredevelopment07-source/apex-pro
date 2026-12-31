import { Link } from 'react-router-dom';
import { BadgeCheck, Loader2, MessageSquareText, Star } from 'lucide-react';
import { formatUsernameHandle, isSafeUrl } from '../../lib/sanitize';
import { REVIEWER_ROLE_LABELS, type ReviewWithParties } from './queries';

interface ReviewsListProps {
  reviews: ReviewWithParties[];
  isLoading: boolean;
  isError?: boolean;
  errorMessage?: string;
  emptyMessage?: string;
}

export function ReviewsList({
  reviews,
  isLoading,
  isError = false,
  errorMessage,
  emptyMessage = 'Aún no hay reseñas verificadas registradas.',
}: ReviewsListProps) {
  if (isLoading) {
    return (
      <div className="flex min-h-[120px] items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-base text-xs text-text-secondary">
        <Loader2 className="h-4 w-4 animate-spin text-apex-500" aria-hidden="true" />
        <span>Cargando reseñas...</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-500/35 bg-red-500/10 p-4 text-xs text-red-200"
      >
        {errorMessage ?? 'No se pudieron cargar las reseñas.'}
      </div>
    );
  }

  if (reviews.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong bg-surface-base px-4 py-10 text-center">
        <MessageSquareText className="h-6 w-6 text-text-muted" aria-hidden="true" />
        <p className="text-xs text-text-secondary">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {reviews.map((review) => {
        const reviewer = review.reviewer;
        const handle = formatUsernameHandle(reviewer?.username) || '@usuario';
        const avatar = isSafeUrl(reviewer?.avatar_url) ? reviewer?.avatar_url : null;
        const initial = (
          reviewer?.full_name?.trim().charAt(0) ||
          reviewer?.username?.trim().charAt(0) ||
          'U'
        ).toUpperCase();
        const roleLabel =
          REVIEWER_ROLE_LABELS[review.reviewer_role] ?? 'Participante verificado';
        const createdLabel = new Date(review.created_at).toLocaleDateString('es-ES', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        });

        return (
          <li
            key={review.id}
            className="rounded-2xl border border-border-subtle bg-surface-base p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                {avatar ? (
                  <img
                    src={avatar}
                    alt={handle}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 shrink-0 rounded-full border border-border-strong object-cover"
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-apex-500/15 font-display text-xs font-bold text-apex-400">
                    {initial}
                  </span>
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {reviewer?.username ? (
                      <Link
                        to={`/u/${encodeURIComponent(reviewer.username)}`}
                        className="truncate text-sm font-semibold text-text-primary hover:text-apex-400"
                      >
                        {handle}
                      </Link>
                    ) : (
                      <span className="truncate text-sm font-semibold text-text-primary">
                        {handle}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-full border border-apex-500/30 bg-apex-500/10 px-2 py-0.5 text-[10px] font-medium text-apex-400">
                      <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                      {roleLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-text-muted">{createdLabel}</p>
                </div>
              </div>

              <div
                aria-label={`Calificación: ${review.rating} de 5 estrellas`}
                className="flex shrink-0 items-center gap-0.5"
              >
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`h-3.5 w-3.5 ${
                      star <= review.rating
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-text-muted/35'
                    }`}
                    aria-hidden="true"
                  />
                ))}
              </div>
            </div>

            {review.comment && (
              <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-text-secondary sm:text-sm">
                {review.comment}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
