import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ExternalLink,
  Film,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Pause,
  Play,
  Share2,
  ShoppingBag,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ReelFeedRow } from '../../lib/database.types';
import { formatMinorCurrency } from '../../lib/money';
import { formatUsernameHandle, isSafeUrl } from '../../lib/sanitize';
import { flushTelemetry, trackEvent } from '../../lib/telemetry';
import { GuestGateModal, useGuestGate } from '../../shared/components/GuestGateModal';
import { useAuth } from '../auth/AuthProvider';
import {
  useProductLikesQuery,
  useToggleLikeMutation,
} from '../catalog/queries';
import { useGetOrCreateChatMutation } from '../chat/queries';
import { useCart } from '../checkout/CartContext';
import { CONDITION_LABELS } from '../publish/schemas';
import { useReelsFeedInfiniteQuery } from './queries';

interface ReelSlideProps {
  reel: ReelFeedRow;
  index: number;
  isActive: boolean;
  shouldMountVideo: boolean;
  isMuted: boolean;
  isLiked: boolean;
  isOwner: boolean;
  onToggleLike: (productId: string, isCurrentlyLiked: boolean) => void;
  onShare: (reel: ReelFeedRow) => void;
  onChat: (reel: ReelFeedRow) => void;
  onBuy: (reel: ReelFeedRow) => void;
  shareCopiedId: string | null;
}

function ReelSlide({
  reel,
  index,
  isActive,
  shouldMountVideo,
  isMuted,
  isLiked,
  isOwner,
  onToggleLike,
  onShare,
  onChat,
  onBuy,
  shareCopiedId,
}: ReelSlideProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const [userPaused, setUserPaused] = useState(false);

  const safeVideoUrl = isSafeUrl(reel.video_url) ? reel.video_url : null;
  const safePosterUrl = isSafeUrl(reel.poster_url)
    ? reel.poster_url
    : isSafeUrl(reel.cover_full_url)
      ? reel.cover_full_url
      : isSafeUrl(reel.cover_thumb_url)
        ? reel.cover_thumb_url
        : null;
  const safeCoverImage = isSafeUrl(reel.cover_full_url)
    ? reel.cover_full_url
    : isSafeUrl(reel.cover_thumb_url)
      ? reel.cover_thumb_url
      : safePosterUrl;

  const hasVideo = Boolean(safeVideoUrl);
  const sellerHandle = formatUsernameHandle(reel.seller_username);

  // Sync play/pause strictly with active slide state and RAM window
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = isMuted;

    if (isActive && !userPaused) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Fallback to muted autoplay if browser blocked unmuted playback
          video.muted = true;
          video.play().catch(() => {});
        });
      }
    } else {
      video.pause();
      if (!isActive) {
        setUserPaused(false);
        video.currentTime = 0;
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = 'scaleX(0)';
        }
      }
    }
  }, [isActive, isMuted, userPaused, shouldMountVideo]);

  // Explicit video cleanup when leaving [activeIndex - 1, activeIndex + 1]
  useEffect(() => {
    return () => {
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [shouldMountVideo]);

  function handleTimeUpdate() {
    const video = videoRef.current;
    const bar = progressBarRef.current;
    if (!video || !bar || !video.duration || !Number.isFinite(video.duration)) {
      return;
    }
    const ratio = Math.max(0, Math.min(1, video.currentTime / video.duration));
    bar.style.transform = `scaleX(${ratio})`;
  }

  function handleTapToggle() {
    if (!hasVideo || !shouldMountVideo) return;
    setUserPaused((prev) => !prev);
  }

  return (
    <article
      data-index={index}
      className="relative h-[100dvh] w-full shrink-0 overflow-hidden bg-black"
      style={{
        scrollSnapAlign: 'start',
        scrollSnapStop: 'always',
        contentVisibility: 'auto',
        containIntrinsicSize: 'auto 100dvh',
      }}
    >
      {/* Media layer: keep video mounted ONLY inside [activeIndex - 1, activeIndex + 1] */}
      <div
        onClick={handleTapToggle}
        className="relative flex h-full w-full items-center justify-center bg-black"
      >
        {hasVideo && shouldMountVideo && safeVideoUrl ? (
          <video
            ref={videoRef}
            src={safeVideoUrl}
            poster={safePosterUrl ?? undefined}
            loop
            playsInline
            muted={isMuted}
            preload={isActive ? 'auto' : 'metadata'}
            onTimeUpdate={handleTimeUpdate}
            className="h-full w-full object-contain sm:object-cover lg:object-contain"
          />
        ) : safeCoverImage ? (
          <img
            src={safeCoverImage}
            alt={reel.title}
            loading={index <= 1 ? 'eager' : 'lazy'}
            className="h-full w-full object-contain sm:object-cover lg:object-contain"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-zinc-600">
            <Package className="h-12 w-12" aria-hidden="true" />
          </div>
        )}

        {/* Pause / Play tap indicator */}
        {hasVideo && userPaused && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm"
          >
            <Play className="ml-0.5 h-8 w-8 fill-current" />
          </span>
        )}
      </div>

      {/* Bottom gradient scrim for readable metadata */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/90 via-black/45 to-transparent"
      />

      {/* Top subtle scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 to-transparent"
      />

      {/* Bottom product info */}
      <div className="safe-bottom absolute right-20 bottom-6 left-4 z-10 max-w-md space-y-1.5 sm:bottom-8 sm:left-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
            {CONDITION_LABELS[reel.condition]}
          </span>
          {hasVideo && (
            <span className="inline-flex items-center gap-1 rounded-full bg-apex-500/25 px-2 py-0.5 text-[10px] font-semibold text-apex-400 backdrop-blur-sm">
              <Film className="h-3 w-3" aria-hidden="true" />
              {reel.video_duration_sec ? `${Math.round(reel.video_duration_sec)}s` : 'Video'}
            </span>
          )}
        </div>

        <p className="font-display text-2xl font-extrabold tabular-nums text-apex-400 drop-shadow">
          {formatMinorCurrency(reel.price_minor, reel.currency_code)}
        </p>

        <Link
          to={`/p/${reel.slug}`}
          className="block font-display text-base font-bold leading-snug text-white drop-shadow hover:underline sm:text-lg"
        >
          {reel.title}
        </Link>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-zinc-200">
          <span className="font-semibold text-white">
            {sellerHandle || '@usuario'}
          </span>
          {reel.city && (
            <span className="inline-flex items-center gap-1 text-zinc-300">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {reel.city}
            </span>
          )}
        </div>
      </div>

      {/* Right thumb-reachable action rail */}
      <div className="safe-bottom absolute right-3 bottom-8 z-10 flex flex-col items-center gap-4 sm:right-5">
        <button
          type="button"
          onClick={() => onToggleLike(reel.id, isLiked)}
          aria-label={isLiked ? 'Quitar de favoritos' : 'Me gusta'}
          aria-pressed={isLiked}
          className="flex flex-col items-center gap-1 text-white"
        >
          <span
            className={`flex h-12 w-12 items-center justify-center rounded-full backdrop-blur-md transition-colors ${
              isLiked
                ? 'bg-red-500/90 text-white'
                : 'bg-black/55 text-white hover:bg-black/75'
            }`}
          >
            <Heart
              className={`h-6 w-6 ${isLiked ? 'fill-current' : ''}`}
              aria-hidden="true"
            />
          </span>
          <span className="text-[11px] font-semibold tabular-nums drop-shadow">
            {reel.likes_count}
          </span>
        </button>

        <Link
          to={`/p/${reel.slug}`}
          aria-label="Ver ficha del producto"
          className="flex flex-col items-center gap-1 text-white"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/75">
            <ExternalLink className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-medium drop-shadow">Ficha</span>
        </Link>

        <button
          type="button"
          onClick={() => onShare(reel)}
          aria-label="Compartir"
          className="flex flex-col items-center gap-1 text-white"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/75">
            {shareCopiedId === reel.id ? (
              <Check className="h-5 w-5 text-apex-400" aria-hidden="true" />
            ) : (
              <Share2 className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <span className="text-[11px] font-medium drop-shadow">
            {shareCopiedId === reel.id ? 'Copiado' : 'Compartir'}
          </span>
        </button>

        {!isOwner && (
          <button
            type="button"
            onClick={() => onChat(reel)}
            aria-label="Chatear con el vendedor"
            className="flex flex-col items-center gap-1 text-white"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/75">
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium drop-shadow">Chat</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onBuy(reel)}
          aria-label={isOwner ? 'Editar publicación' : 'Comprar seguro'}
          className="flex flex-col items-center gap-1 text-white"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-apex-500 text-surface-base shadow-lg transition-colors hover:bg-apex-600">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-semibold drop-shadow">
            {isOwner ? 'Editar' : 'Comprar'}
          </span>
        </button>

        {hasVideo && (
          <button
            type="button"
            onClick={handleTapToggle}
            aria-label={userPaused ? 'Reproducir' : 'Pausar'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white/90 backdrop-blur-sm hover:bg-black/70"
          >
            {userPaused ? (
              <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
            ) : (
              <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* GPU-composited lightweight progress bar */}
      {hasVideo && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-1 bg-white/15">
          <div
            ref={progressBarRef}
            className="h-full origin-left bg-apex-500 will-change-transform"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>
      )}
    </article>
  );
}

export function ReelsPage() {
  const { user } = useAuth();
  const { addItem } = useCart();
  const navigate = useNavigate();
  const guestGate = useGuestGate();
  const getOrCreateChatMutation = useGetOrCreateChatMutation();

  const [onlyVideos, setOnlyVideos] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [shareCopiedId, setShareCopiedId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const impressedIdsRef = useRef<Set<string>>(new Set());
  const activeSlideTrackRef = useRef<{
    productId: string;
    categorySlug: string;
    enteredAt: number;
    dwellReported: boolean;
  } | null>(null);

  const reelsQuery = useReelsFeedInfiniteQuery(onlyVideos);
  const likesQuery = useProductLikesQuery(user?.id);
  const toggleLikeMutation = useToggleLikeMutation(user?.id);

  const slides = reelsQuery.data?.pages.flat() ?? [];
  const likedSet = likesQuery.data ?? new Set<string>();
  const activeReel = slides[activeIndex];

  useEffect(() => {
    document.title = 'Reels • APEX Pro';
  }, []);

  useEffect(() => {
    if (!shareCopiedId) return;
    const timer = window.setTimeout(() => setShareCopiedId(null), 2200);
    return () => window.clearTimeout(timer);
  }, [shareCopiedId]);

  // Reset to top when switching Todos / Solo videos filter
  useEffect(() => {
    setActiveIndex(0);
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  }, [onlyVideos]);

  // Track impression, dwell (>=3000ms), and quick_skip (<1000ms) per active slide
  useEffect(() => {
    if (!activeReel) return;

    if (!impressedIdsRef.current.has(activeReel.id)) {
      impressedIdsRef.current.add(activeReel.id);
      trackEvent({
        productId: activeReel.id,
        eventType: 'impression',
        categorySlug: activeReel.category_slug,
      });
    }

    const enteredAt = performance.now();
    const record = {
      productId: activeReel.id,
      categorySlug: activeReel.category_slug,
      enteredAt,
      dwellReported: false,
    };
    activeSlideTrackRef.current = record;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') return;
      const current = activeSlideTrackRef.current;
      if (!current || current.dwellReported) return;
      const elapsedMs = performance.now() - current.enteredAt;
      if (elapsedMs >= 3000) {
        current.dwellReported = true;
        trackEvent({
          productId: current.productId,
          eventType: 'dwell',
          categorySlug: current.categorySlug,
          dwellMs: elapsedMs,
        });
        flushTelemetry('keepalive');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (record.dwellReported) return;
      const elapsedMs = performance.now() - record.enteredAt;
      if (elapsedMs >= 3000) {
        record.dwellReported = true;
        trackEvent({
          productId: record.productId,
          eventType: 'dwell',
          categorySlug: record.categorySlug,
          dwellMs: elapsedMs,
        });
      } else if (elapsedMs > 0 && elapsedMs < 1000) {
        trackEvent({
          productId: record.productId,
          eventType: 'quick_skip',
          categorySlug: record.categorySlug,
          dwellMs: elapsedMs,
        });
      }
    };
  }, [activeReel?.id, activeReel?.category_slug]);

  // Single IntersectionObserver (threshold: 0.65) tracking active slide
  useEffect(() => {
    const container = containerRef.current;
    if (!container || slides.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            const idxAttr = (entry.target as HTMLElement).dataset.index;
            const parsed = idxAttr !== undefined ? Number(idxAttr) : NaN;
            if (Number.isInteger(parsed)) {
              setActiveIndex(parsed);
            }
          }
        }
      },
      {
        root: container,
        threshold: [0.65],
      },
    );

    const children = container.querySelectorAll('article[data-index]');
    children.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
    };
  }, [slides.length]);

  // Preload next page when 3 slides remain
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = reelsQuery;
  useEffect(() => {
    if (
      slides.length > 0 &&
      activeIndex >= slides.length - 3 &&
      hasNextPage &&
      !isFetchingNextPage
    ) {
      void fetchNextPage();
    }
  }, [activeIndex, slides.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  function handleToggleLike(productId: string, isCurrentlyLiked: boolean) {
    if (!user) {
      guestGate.openGate('like');
      return;
    }
    const targetReel = slides.find((s) => s.id === productId);
    toggleLikeMutation.mutate({
      productId,
      isCurrentlyLiked,
      categorySlug: targetReel?.category_slug,
    });
  }

  async function handleShare(reel: ReelFeedRow) {
    const url = `${window.location.origin}/p/${reel.slug}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: reel.title,
          text: `${reel.title} — ${formatMinorCurrency(
            reel.price_minor,
            reel.currency_code,
          )} en APEX Pro`,
          url,
        });
        return;
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setShareCopiedId(reel.id);
    } catch {
      setShareCopiedId(reel.id);
    }
  }

  async function handleChat(reel: ReelFeedRow) {
    if (user && user.id === reel.seller_id) {
      return;
    }
    if (!user) {
      guestGate.openGate('chat');
      return;
    }
    try {
      const result = await getOrCreateChatMutation.mutateAsync({
        productId: reel.id,
      });
      trackEvent({
        productId: reel.id,
        eventType: 'chat_start',
        categorySlug: reel.category_slug,
      });
      navigate(`/chats/${result.chat_id}`);
    } catch {
      navigate(`/p/${reel.slug}`);
    }
  }

  function handleBuy(reel: ReelFeedRow) {
    if (user && user.id === reel.seller_id) {
      navigate(`/editar/${reel.id}`);
      return;
    }
    if (!user) {
      guestGate.openGate('buy');
      return;
    }
    addItem({
      productId: reel.id,
      slug: reel.slug,
      title: reel.title,
      priceMinor: reel.price_minor,
      currencyCode: reel.currency_code,
      stockQty: 1,
      sellerId: reel.seller_id,
      sellerUsername: reel.seller_username,
      coverThumbUrl: reel.cover_thumb_url ?? reel.poster_url ?? reel.cover_full_url,
      productDeliveryMode: reel.delivery_mode,
      quantity: 1,
    });
    navigate('/checkout');
  }

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black">
      {/* Floating top controls */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 pt-4 sm:px-5">
        <Link
          to="/"
          aria-label="Volver al inicio"
          className="pointer-events-auto inline-flex h-10 items-center gap-1.5 rounded-full bg-black/55 px-3.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/75"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Inicio</span>
        </Link>

        {/* Filter toggle: Todos / Solo videos */}
        <div
          role="tablist"
          aria-label="Filtrar feed"
          className="pointer-events-auto flex items-center rounded-full bg-black/55 p-1 text-xs backdrop-blur-md"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!onlyVideos}
            onClick={() => setOnlyVideos(false)}
            className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
              !onlyVideos
                ? 'bg-white text-black'
                : 'text-zinc-200 hover:text-white'
            }`}
          >
            Todos
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={onlyVideos}
            onClick={() => setOnlyVideos(true)}
            className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
              onlyVideos
                ? 'bg-apex-500 text-surface-base'
                : 'text-zinc-200 hover:text-white'
            }`}
          >
            Solo videos
          </button>
        </div>

        <button
          type="button"
          onClick={() => setIsMuted((prev) => !prev)}
          aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/75"
        >
          {isMuted ? (
            <VolumeX className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Volume2 className="h-5 w-5 text-apex-400" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Feed container */}
      {reelsQuery.isLoading ? (
        <div className="flex h-[100dvh] flex-col items-center justify-center gap-3 text-zinc-300">
          <Loader2 className="h-7 w-7 animate-spin text-apex-500" aria-hidden="true" />
          <p className="text-sm font-medium">Cargando Reels...</p>
        </div>
      ) : reelsQuery.isError ? (
        <div className="flex h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center text-red-200">
          <AlertCircle className="h-8 w-8 text-red-400" aria-hidden="true" />
          <p className="text-sm font-semibold">No se pudo cargar el feed</p>
          <p className="text-xs text-zinc-400">{reelsQuery.error.message}</p>
          <Link
            to="/"
            className="mt-2 inline-flex h-10 items-center rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base"
          >
            Volver al inicio
          </Link>
        </div>
      ) : slides.length === 0 ? (
        <div className="flex h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center text-zinc-300">
          <Film className="h-10 w-10 text-zinc-500" aria-hidden="true" />
          <h1 className="font-display text-lg font-bold text-white">
            {onlyVideos ? 'Aún no hay reels en video' : 'No hay publicaciones activas'}
          </h1>
          <p className="max-w-xs text-xs text-zinc-400">
            {onlyVideos
              ? 'Cambia a «Todos» para recorrer también las publicaciones con foto.'
              : 'Sé el primero en publicar un artículo con fotos o video corto.'}
          </p>
          <div className="mt-2 flex gap-2.5">
            {onlyVideos && (
              <button
                type="button"
                onClick={() => setOnlyVideos(false)}
                className="inline-flex h-10 items-center rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/20"
              >
                Ver todos
              </button>
            )}
            <Link
              to="/explorar"
              className="inline-flex h-10 items-center rounded-xl bg-apex-500 px-4 text-xs font-semibold text-surface-base hover:bg-apex-600"
            >
              Explorar catálogo
            </Link>
          </div>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="h-[100dvh] w-full overflow-y-scroll bg-black [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{
            scrollSnapType: 'y mandatory',
            overscrollBehaviorY: 'contain',
          }}
        >
          {slides.map((reel, index) => (
            <ReelSlide
              key={reel.id}
              reel={reel}
              index={index}
              isActive={index === activeIndex}
              shouldMountVideo={Math.abs(index - activeIndex) <= 1}
              isMuted={isMuted}
              isLiked={likedSet.has(reel.id)}
              isOwner={Boolean(user && user.id === reel.seller_id)}
              onToggleLike={handleToggleLike}
              onShare={(r) => void handleShare(r)}
              onChat={(r) => void handleChat(r)}
              onBuy={handleBuy}
              shareCopiedId={shareCopiedId}
            />
          ))}
        </div>
      )}

      <GuestGateModal
        action={guestGate.action}
        onClose={guestGate.closeGate}
        returnToOverride={
          activeReel && guestGate.action === 'buy'
            ? `/p/${activeReel.slug}`
            : '/reels'
        }
      />
    </div>
  );
}
