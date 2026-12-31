import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Calendar,
  Loader2,
  Mail,
  MapPin,
  Package,
  Phone,
  Star,
  UserX,
} from 'lucide-react';
import type { VerifiedFlags } from '../../lib/database.types';
import { formatUsernameHandle, isSafeUrl } from '../../lib/sanitize';
import { GuestGateModal, useGuestGate } from '../../shared/components/GuestGateModal';
import { useAuth } from '../auth/AuthProvider';
import { ProductCard } from '../catalog/ProductCard';
import { useProductLikesQuery, useToggleLikeMutation } from '../catalog/queries';
import { useUserReceivedReviewsQuery } from '../reviews/queries';
import { ReviewsList } from '../reviews/ReviewsList';
import {
  usePublicProfileByUsernameQuery,
  useSellerActiveProductsQuery,
} from './queries';

const VERIFICATION_BADGES: readonly {
  key: keyof VerifiedFlags;
  label: string;
  icon: typeof BadgeCheck;
}[] = [
  { key: 'email', label: 'Correo verificado', icon: Mail },
  { key: 'phone', label: 'Teléfono verificado', icon: Phone },
  { key: 'identity', label: 'Identidad verificada', icon: BadgeCheck },
];

export function PublicProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user } = useAuth();
  const guestGate = useGuestGate();

  const profileQuery = usePublicProfileByUsernameQuery(username);
  const targetProfile = profileQuery.data;

  const productsQuery = useSellerActiveProductsQuery(targetProfile?.id);
  const reviewsQuery = useUserReceivedReviewsQuery(targetProfile?.id);
  const likesQuery = useProductLikesQuery(user?.id);
  const toggleLikeMutation = useToggleLikeMutation(user?.id);

  useEffect(() => {
    if (targetProfile?.username) {
      document.title = `@${targetProfile.username} • APEX Pro`;
    } else {
      document.title = 'Perfil público • APEX Pro';
    }
  }, [targetProfile?.username]);

  if (profileQuery.isLoading) {
    return (
      <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-text-secondary">
        <Loader2 className="h-6 w-6 animate-spin text-apex-500" aria-hidden="true" />
        <p className="text-sm font-medium">Cargando perfil...</p>
      </div>
    );
  }

  if (profileQuery.isError) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-xl rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-center text-sm text-red-200"
      >
        <AlertCircle className="mx-auto h-7 w-7 text-red-400" aria-hidden="true" />
        <h1 className="mt-3 font-display text-lg font-bold text-text-primary">
          Error al cargar el perfil
        </h1>
        <p className="mt-1 text-xs">{profileQuery.error.message}</p>
      </div>
    );
  }

  if (!targetProfile) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-border-subtle bg-surface-elevated p-8 text-center">
        <UserX className="mx-auto h-10 w-10 text-text-muted" aria-hidden="true" />
        <h1 className="mt-3 font-display text-xl font-bold text-text-primary">
          Usuario no encontrado
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          No encontramos ningún perfil público con ese nombre de usuario.
        </p>
        <Link
          to="/explorar"
          className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base hover:bg-apex-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Explorar catálogo
        </Link>
      </div>
    );
  }

  const avatarSrc = isSafeUrl(targetProfile.avatar_url)
    ? targetProfile.avatar_url
    : null;
  const handle = formatUsernameHandle(targetProfile.username) || '@usuario';
  const initials = (
    targetProfile.full_name?.trim().charAt(0) ||
    targetProfile.username?.trim().charAt(0) ||
    'U'
  ).toUpperCase();
  const activeBadges = VERIFICATION_BADGES.filter(
    (b) => targetProfile.verified_flags?.[b.key] === true,
  );
  const memberSince = new Date(targetProfile.created_at).toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
  });
  const ratingCount = Number(targetProfile.rating_count ?? 0);
  const ratingAvg = Number(targetProfile.rating_avg ?? 0);
  const activeProducts = productsQuery.data ?? [];
  const likedSet = likesQuery.data ?? new Set<string>();
  const isOwnProfile = Boolean(user && user.id === targetProfile.id);

  function handleToggleLike(
    productId: string,
    isCurrentlyLiked: boolean,
    categorySlug?: string | null,
  ) {
    if (!user) {
      guestGate.openGate('like');
      return;
    }
    toggleLikeMutation.mutate({ productId, isCurrentlyLiked, categorySlug });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/explorar"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary transition-colors hover:text-text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Volver al catálogo
        </Link>
        {isOwnProfile && (
          <Link
            to="/perfil"
            className="text-xs font-semibold text-apex-400 hover:underline"
          >
            Editar mi perfil
          </Link>
        )}
      </div>

      {/* Public Identity Header */}
      <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={targetProfile.full_name || handle}
                referrerPolicy="no-referrer"
                className="h-20 w-20 shrink-0 rounded-2xl border border-border-strong object-cover"
              />
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-apex-500/35 bg-apex-500/15 font-display text-3xl font-bold text-apex-400">
                {initials}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <h1 className="truncate font-display text-2xl font-bold text-text-primary">
                {targetProfile.full_name || handle}
              </h1>
              <p className="text-sm font-medium text-text-secondary">{handle}</p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-text-muted">
                {targetProfile.city && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                    {targetProfile.city}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  Miembro desde {memberSince}
                </span>
              </div>
            </div>
          </div>

          {/* Reputation Summary Pill */}
          <div className="shrink-0 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-center sm:min-w-[140px]">
            <div className="flex items-center justify-center gap-1.5 font-display text-2xl font-extrabold text-amber-300">
              <Star className="h-5 w-5 fill-amber-400 text-amber-400" aria-hidden="true" />
              <span className="tabular-nums">
                {ratingCount > 0 ? ratingAvg.toFixed(1) : '—'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] font-medium text-amber-100/80">
              {ratingCount > 0
                ? `${ratingCount} ${ratingCount === 1 ? 'reseña verificada' : 'reseñas verificadas'}`
                : 'Sin calificaciones aún'}
            </p>
          </div>
        </div>

        {targetProfile.bio && (
          <p className="mt-4 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-text-secondary">
            {targetProfile.bio}
          </p>
        )}

        {activeBadges.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {activeBadges.map(({ key, label, icon: Icon }) => (
              <span
                key={key}
                className="inline-flex items-center gap-1.5 rounded-full border border-apex-500/35 bg-apex-500/10 px-2.5 py-1 text-xs font-medium text-apex-400"
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Active Listings */}
      <section aria-labelledby="public-listings-heading" className="space-y-4">
        <h2
          id="public-listings-heading"
          className="font-display text-lg font-bold text-text-primary"
        >
          Publicaciones activas ({activeProducts.length})
        </h2>

        {productsQuery.isLoading ? (
          <div className="flex min-h-[160px] items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-elevated text-sm text-text-secondary">
            <Loader2 className="h-5 w-5 animate-spin text-apex-500" aria-hidden="true" />
            <span>Cargando artículos...</span>
          </div>
        ) : activeProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong bg-surface-elevated px-4 py-12 text-center">
            <Package className="h-7 w-7 text-text-muted" aria-hidden="true" />
            <p className="text-xs text-text-secondary">
              Este usuario no tiene artículos activos publicados por ahora.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {activeProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isLiked={likedSet.has(product.id)}
                onToggleLike={handleToggleLike}
                sellerRatingAvg={ratingAvg}
                sellerRatingCount={ratingCount}
              />
            ))}
          </div>
        )}
      </section>

      {/* Verified Reviews Received */}
      <section
        aria-labelledby="public-reviews-heading"
        className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="public-reviews-heading"
            className="font-display text-lg font-bold text-text-primary"
          >
            Reseñas verificadas ({reviewsQuery.data?.length ?? 0})
          </h2>
          {ratingCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
              {ratingAvg.toFixed(1)} / 5
            </span>
          )}
        </div>

        <ReviewsList
          reviews={reviewsQuery.data ?? []}
          isLoading={reviewsQuery.isLoading}
          isError={reviewsQuery.isError}
          errorMessage={
            reviewsQuery.error instanceof Error ? reviewsQuery.error.message : undefined
          }
          emptyMessage="Aún no tiene reseñas verificadas de compras o ventas finalizadas."
        />
      </section>

      <GuestGateModal action={guestGate.action} onClose={guestGate.closeGate} />
    </div>
  );
}
