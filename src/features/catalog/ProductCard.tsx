import { Link } from 'react-router-dom';
import { Film, Heart, MapPin, Package, Sparkles, Star } from 'lucide-react';
import type { FeedReason, ProductCondition } from '../../lib/database.types';
import { formatMinorCurrency } from '../../lib/money';
import { formatUsernameHandle, isSafeUrl } from '../../lib/sanitize';
import { CONDITION_LABELS } from '../publish/schemas';

export interface ProductCardItem {
  id: string;
  slug: string;
  title: string;
  price_minor: number;
  currency_code: string;
  condition: ProductCondition;
  city: string;
  likes_count: number;
  seller_username: string;
  category_slug?: string | null;
  cover_thumb_url: string | null;
  cover_full_url: string | null;
  has_video: boolean;
}

const FEED_REASON_BADGES: Record<
  Exclude<FeedReason, 'trending'>,
  { label: string; className: string }
> = {
  for_you: {
    label: 'Para ti',
    className: 'border border-apex-500/40 bg-black/75 text-apex-400',
  },
  similar: {
    label: 'Similar',
    className: 'border border-sky-400/40 bg-black/75 text-sky-300',
  },
  new_explore: {
    label: 'Nuevo',
    className: 'border border-amber-400/40 bg-black/75 text-amber-300',
  },
};

interface ProductCardProps {
  product: ProductCardItem;
  isLiked: boolean;
  onToggleLike: (
    productId: string,
    isCurrentlyLiked: boolean,
    categorySlug?: string | null,
  ) => void;
  feedReason?: FeedReason | null;
  sellerRatingAvg?: number | null;
  sellerRatingCount?: number | null;
}

export function ProductCard({
  product,
  isLiked,
  onToggleLike,
  feedReason,
  sellerRatingAvg,
  sellerRatingCount,
}: ProductCardProps) {
  const rawThumb = product.cover_thumb_url ?? product.cover_full_url;
  const thumbSrc = isSafeUrl(rawThumb) ? rawThumb : null;
  const sellerHandle = formatUsernameHandle(product.seller_username);
  const ratingCount = Number(sellerRatingCount ?? 0);
  const ratingAvg = Number(sellerRatingAvg ?? 0);
  const reasonBadge =
    feedReason && feedReason !== 'trending'
      ? FEED_REASON_BADGES[feedReason]
      : null;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated transition-colors hover:border-border-strong">
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-surface-muted">
        <Link
          to={`/p/${product.slug}`}
          className="block h-full w-full"
          aria-label={`Ver ${product.title}`}
        >
          {thumbSrc ? (
            <img
              src={thumbSrc}
              alt={product.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-text-muted">
              <Package className="h-8 w-8" aria-hidden="true" />
            </div>
          )}
        </Link>

        {/* Condition badge */}
        <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
          {CONDITION_LABELS[product.condition]}
        </span>

        {/* Recommendation reason badge */}
        {reasonBadge && (
          <span
            className={`pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur-sm ${reasonBadge.className}`}
          >
            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
            {reasonBadge.label}
          </span>
        )}

        {/* Video badge */}
        {product.has_video && (
          <span
            title="Incluye video corto"
            className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-apex-400 backdrop-blur-sm"
          >
            <Film className="h-3 w-3" aria-hidden="true" />
            Video
          </span>
        )}

        {/* Like button */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleLike(product.id, isLiked, product.category_slug);
          }}
          aria-label={isLiked ? 'Quitar de favoritos' : 'Guardar en favoritos'}
          aria-pressed={isLiked}
          className={`absolute top-2 right-2 inline-flex h-8 items-center gap-1 rounded-full px-2 text-[11px] font-semibold backdrop-blur-sm transition-colors ${
            isLiked
              ? 'bg-red-500/90 text-white'
              : 'bg-black/65 text-white hover:bg-black/85'
          }`}
        >
          <Heart
            className={`h-3.5 w-3.5 ${isLiked ? 'fill-current' : ''}`}
            aria-hidden="true"
          />
          {product.likes_count > 0 && (
            <span className="tabular-nums">{product.likes_count}</span>
          )}
        </button>
      </div>

      <Link
        to={`/p/${product.slug}`}
        className="flex flex-1 flex-col justify-between gap-2 p-3"
      >
        <div>
          <p className="font-display text-base font-extrabold tabular-nums text-apex-400 sm:text-lg">
            {formatMinorCurrency(product.price_minor, product.currency_code)}
          </p>
          <h3 className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug text-text-primary transition-colors group-hover:text-apex-400 sm:text-sm">
            {product.title}
          </h3>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border-subtle/70 pt-2 text-[11px] text-text-muted">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className="truncate font-medium text-text-secondary">
              {sellerHandle || '@usuario'}
            </span>
            {ratingCount > 0 && (
              <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold tabular-nums text-amber-300">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                {ratingAvg.toFixed(1)}
              </span>
            )}
          </span>
          {product.city && (
            <span className="inline-flex min-w-0 items-center gap-0.5 truncate">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{product.city}</span>
            </span>
          )}
        </div>
      </Link>
    </article>
  );
}
