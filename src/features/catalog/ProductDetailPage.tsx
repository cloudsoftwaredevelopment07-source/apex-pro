import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Check,
  Edit3,
  Film,
  Heart,
  Info,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Share2,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Tag,
  Truck,
} from 'lucide-react';
import {
  calculateApexFeePreview,
  formatMinorCurrency,
} from '../../lib/money';
import { formatUsernameHandle, isSafeUrl } from '../../lib/sanitize';
import { trackEvent } from '../../lib/telemetry';
import { GuestGateModal, useGuestGate } from '../../shared/components/GuestGateModal';
import { useAuth } from '../auth/AuthProvider';
import { useGetOrCreateChatMutation } from '../chat/queries';
import { useCart } from '../checkout/CartContext';
import { CONDITION_LABELS, DELIVERY_LABELS, STATUS_LABELS } from '../publish/schemas';
import { useSimilarProductsQuery } from '../recommendations/queries';
import { ProductCard } from './ProductCard';
import {
  useProductBySlugQuery,
  useProductLikesQuery,
  useToggleLikeMutation,
} from './queries';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem } = useCart();
  const guestGate = useGuestGate();

  const productQuery = useProductBySlugQuery(slug);
  const likesQuery = useProductLikesQuery(user?.id);
  const toggleLikeMutation = useToggleLikeMutation(user?.id);
  const getOrCreateChatMutation = useGetOrCreateChatMutation();

  const [selectedMediaIdx, setSelectedMediaIdx] = useState(0);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [cartToast, setCartToast] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const lastTrackedProductIdRef = useRef<string | null>(null);

  const product = productQuery.data;
  const similarProductsQuery = useSimilarProductsQuery(product?.id, 6);

  useEffect(() => {
    setSelectedMediaIdx(0);
    setChatError(null);
    setCartToast(false);
  }, [slug]);

  useEffect(() => {
    if (!product?.id || product.status !== 'active') return;
    if (lastTrackedProductIdRef.current === product.id) return;
    lastTrackedProductIdRef.current = product.id;
    trackEvent({
      productId: product.id,
      eventType: 'detail_view',
      categorySlug: product.categories?.slug,
    });
  }, [product?.id, product?.status, product?.categories?.slug]);

  useEffect(() => {
    if (product?.title) {
      document.title = `${product.title} • APEX Pro`;
    } else {
      document.title = 'Producto • APEX Pro';
    }
  }, [product?.title]);

  useEffect(() => {
    if (!shareToast) return;
    const timer = window.setTimeout(() => setShareToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [shareToast]);

  useEffect(() => {
    if (!cartToast) return;
    const timer = window.setTimeout(() => setCartToast(false), 3800);
    return () => window.clearTimeout(timer);
  }, [cartToast]);

  if (productQuery.isLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-text-secondary">
        <Loader2 className="h-6 w-6 animate-spin text-apex-500" aria-hidden="true" />
        <p className="text-sm font-medium">Cargando publicación...</p>
      </div>
    );
  }

  if (productQuery.isError) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-xl rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-center text-sm text-red-200"
      >
        <AlertCircle className="mx-auto h-7 w-7 text-red-400" aria-hidden="true" />
        <h1 className="mt-3 font-display text-lg font-bold text-text-primary">
          Error al cargar el producto
        </h1>
        <p className="mt-1 text-xs">{productQuery.error.message}</p>
        <Link
          to="/explorar"
          className="mt-5 inline-flex h-10 items-center rounded-xl bg-apex-500 px-4 text-xs font-semibold text-surface-base hover:bg-apex-600"
        >
          Explorar catálogo
        </Link>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-border-subtle bg-surface-elevated p-8 text-center">
        <Package className="mx-auto h-9 w-9 text-text-muted" aria-hidden="true" />
        <h1 className="mt-3 font-display text-xl font-bold text-text-primary">
          Publicación no encontrada
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          Es posible que el vendedor haya archivado o eliminado este artículo.
        </p>
        <Link
          to="/explorar"
          className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base hover:bg-apex-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Volver al catálogo
        </Link>
      </div>
    );
  }

  const mediaList = product.product_media;
  const activeMedia = mediaList[selectedMediaIdx] ?? mediaList[0] ?? null;
  const activeFullUrl = isSafeUrl(activeMedia?.full_url) ? activeMedia?.full_url : null;
  const activePosterUrl = isSafeUrl(activeMedia?.poster_url)
    ? (activeMedia?.poster_url ?? undefined)
    : undefined;

  const isLiked = likesQuery.data?.has(product.id) ?? false;
  const isOwner = Boolean(user && user.id === product.seller_id);
  const feePreview = calculateApexFeePreview(product.price_minor);

  const seller = product.profiles;
  const sellerAvatar = isSafeUrl(seller?.avatar_url) ? seller?.avatar_url : null;
  const sellerHandle = formatUsernameHandle(seller?.username);
  const sellerInitial = (
    seller?.full_name?.trim().charAt(0) ||
    seller?.username?.trim().charAt(0) ||
    'V'
  ).toUpperCase();

  function handleToggleLike() {
    if (!user) {
      guestGate.openGate('like');
      return;
    }
    toggleLikeMutation.mutate({
      productId: product!.id,
      isCurrentlyLiked: isLiked,
      categorySlug: product!.categories?.slug,
    });
  }

  async function handleShare() {
    const shareUrl = `${window.location.origin}/p/${product!.slug}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: product!.title,
          text: `${product!.title} — ${formatMinorCurrency(
            product!.price_minor,
            product!.currency_code,
          )} en APEX Pro`,
          url: shareUrl,
        });
        return;
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareToast('Enlace copiado al portapapeles');
    } catch {
      setShareToast('Copia el enlace desde la barra del navegador');
    }
  }

  function addProductToCart() {
    const coverMedia =
      mediaList.find((m) => m.media_type === 'image') ?? mediaList[0] ?? null;
    addItem({
      productId: product!.id,
      slug: product!.slug,
      title: product!.title,
      priceMinor: product!.price_minor,
      currencyCode: product!.currency_code,
      stockQty: Math.max(1, product!.stock_qty),
      sellerId: product!.seller_id,
      sellerUsername: seller?.username || 'vendedor',
      coverThumbUrl:
        coverMedia?.thumb_url ?? coverMedia?.poster_url ?? coverMedia?.full_url ?? null,
      productDeliveryMode: product!.delivery_mode,
      quantity: 1,
    });
  }

  function handleBuyClick() {
    if (!user) {
      guestGate.openGate('buy');
      return;
    }
    if (product!.status !== 'active' || product!.stock_qty < 1) return;
    addProductToCart();
    navigate('/checkout');
  }

  function handleAddToCartClick() {
    if (!user) {
      guestGate.openGate('buy');
      return;
    }
    if (product!.status !== 'active' || product!.stock_qty < 1) return;
    addProductToCart();
    setCartToast(true);
  }

  async function handleChatClick() {
    if (!user) {
      guestGate.openGate('chat');
      return;
    }
    setChatError(null);
    try {
      const result = await getOrCreateChatMutation.mutateAsync({
        productId: product!.id,
      });
      trackEvent({
        productId: product!.id,
        eventType: 'chat_start',
        categorySlug: product!.categories?.slug,
      });
      navigate(`/chats/${result.chat_id}`);
    } catch (err: unknown) {
      setChatError(
        err instanceof Error ? err.message : 'No se pudo abrir la conversación.',
      );
    }
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb / Back */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/explorar"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary transition-colors hover:text-text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Volver a explorar
        </Link>

        {product.categories && (
          <Link
            to={`/explorar?cat=${encodeURIComponent(product.categories.slug)}`}
            className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-elevated px-3 py-1 text-[11px] font-medium text-text-secondary hover:border-border-strong hover:text-text-primary"
          >
            <Tag className="h-3 w-3 text-apex-400" aria-hidden="true" />
            {product.categories.name}
          </Link>
        )}
      </div>

      {product.status !== 'active' && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <Info className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            Esta publicación está actualmente en estado{' '}
            <strong>{STATUS_LABELS[product.status]}</strong> y solo es visible para ti o un
            administrador.
          </span>
        </div>
      )}

      {/* Main 2-column Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Interactive Gallery */}
        <section className="space-y-3 lg:col-span-7">
          <div className="relative overflow-hidden rounded-2xl border border-border-subtle bg-black">
            {activeMedia && activeFullUrl ? (
              activeMedia.media_type === 'video' ? (
                <video
                  key={activeMedia.id}
                  src={activeFullUrl}
                  poster={activePosterUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="aspect-[4/3] w-full bg-black object-contain sm:aspect-[16/11]"
                />
              ) : (
                <img
                  src={activeFullUrl}
                  alt={product.title}
                  className="aspect-[4/3] w-full object-contain sm:aspect-[16/11]"
                />
              )
            ) : (
              <div className="flex aspect-[4/3] w-full items-center justify-center bg-surface-muted text-text-muted">
                <Package className="h-12 w-12" aria-hidden="true" />
              </div>
            )}

            <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/75 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
              {CONDITION_LABELS[product.condition]}
            </span>
          </div>

          {/* Selectable Thumbnails */}
          {mediaList.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {mediaList.map((media, idx) => {
                const isSelected = idx === selectedMediaIdx;
                const rawThumb =
                  media.media_type === 'video'
                    ? (media.poster_url ?? media.thumb_url)
                    : (media.thumb_url ?? media.full_url);
                const thumbUrl = isSafeUrl(rawThumb) ? rawThumb : null;

                return (
                  <button
                    key={media.id}
                    type="button"
                    onClick={() => setSelectedMediaIdx(idx)}
                    aria-label={
                      media.media_type === 'video'
                        ? 'Ver video'
                        : `Ver foto ${idx + 1}`
                    }
                    aria-pressed={isSelected}
                    className={`relative h-18 w-18 shrink-0 overflow-hidden rounded-xl border-2 transition-colors ${
                      isSelected
                        ? 'border-apex-500'
                        : 'border-border-subtle opacity-75 hover:opacity-100'
                    }`}
                  >
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-surface-muted text-text-muted">
                        <Film className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}

                    {media.media_type === 'video' && (
                      <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-black/45 text-white">
                        <Film className="h-4 w-4 text-apex-400" aria-hidden="true" />
                        {media.duration_sec && (
                          <span className="font-mono text-[10px] font-semibold">
                            {Math.round(media.duration_sec)}s
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Description */}
          <div className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-text-primary">
              Descripción
            </h2>
            <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-text-secondary">
              {product.description}
            </p>

            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-border-subtle pt-4 text-xs sm:grid-cols-3">
              {product.brand && (
                <div>
                  <dt className="text-text-muted">Marca</dt>
                  <dd className="mt-0.5 font-semibold text-text-primary">
                    {product.brand}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-text-muted">Condición</dt>
                <dd className="mt-0.5 font-semibold text-text-primary">
                  {CONDITION_LABELS[product.condition]}
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Disponibles</dt>
                <dd className="mt-0.5 font-mono font-semibold text-text-primary">
                  {product.stock_qty}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Right: Transparent Purchase Column & Seller Card */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6">
            <h1 className="font-display text-xl font-bold leading-snug text-text-primary sm:text-2xl">
              {product.title}
            </h1>

            <div className="mt-3 flex items-baseline justify-between gap-3">
              <p className="font-display text-3xl font-extrabold tabular-nums text-apex-400">
                {formatMinorCurrency(product.price_minor, product.currency_code)}
              </p>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleLike}
                  aria-label={isLiked ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                  aria-pressed={isLiked}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    isLiked
                      ? 'border-red-500/40 bg-red-500/15 text-red-300'
                      : 'border-border-subtle bg-surface-muted text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">{product.likes_count}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShare()}
                  aria-label="Compartir publicación"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-subtle bg-surface-muted text-text-secondary transition-colors hover:text-text-primary"
                >
                  {shareToast ? (
                    <Check className="h-4 w-4 text-apex-400" aria-hidden="true" />
                  ) : (
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {shareToast && (
              <p
                role="status"
                className="mt-2 text-xs font-medium text-apex-400"
              >
                {shareToast}
              </p>
            )}

            {/* Quick metadata */}
            <div className="mt-4 flex flex-wrap gap-2 text-xs text-text-secondary">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-base px-2.5 py-1.5">
                <Truck className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                {DELIVERY_LABELS[product.delivery_mode]}
              </span>
              {product.city && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-base px-2.5 py-1.5">
                  <MapPin className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                  {product.city}
                </span>
              )}
            </div>

            {/* Informative Pago Protegido breakdown */}
            <div className="mt-5 rounded-xl border border-apex-500/25 bg-apex-500/5 p-4 text-xs">
              <div className="flex items-center gap-2 font-semibold text-apex-400">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Desglose informativo · Pago Protegido APEX</span>
              </div>

              <dl className="mt-3 space-y-1.5 text-text-secondary">
                <div className="flex justify-between">
                  <dt>Precio del artículo</dt>
                  <dd className="font-mono text-text-primary">
                    {formatMinorCurrency(feePreview.priceMinor, product.currency_code)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>
                    Protección de compra (5% + $0.50
                    {feePreview.buyerCapApplied ? ', tope $25' : ''})
                  </dt>
                  <dd className="font-mono text-text-primary">
                    {formatMinorCurrency(
                      feePreview.buyerProtectionMinor,
                      product.currency_code,
                    )}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-border-subtle pt-2 text-sm font-bold text-text-primary">
                  <dt>Total estimado</dt>
                  <dd className="font-mono text-apex-400">
                    {formatMinorCurrency(
                      feePreview.buyerTotalMinor,
                      product.currency_code,
                    )}
                  </dd>
                </div>
              </dl>

              <p className="mt-2.5 text-[11px] text-text-muted">
                Estimación informativa. El importe final se calcula en el servidor al
                crear la orden.
              </p>
            </div>

            {/* Primary Actions */}
            <div className="mt-5 space-y-2.5">
              {isOwner ? (
                <Link
                  to={`/editar/${product.id}`}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  Editar publicación
                </Link>
              ) : product.status !== 'active' || product.stock_qty < 1 ? (
                <div className="rounded-xl border border-border-strong bg-surface-muted px-4 py-3 text-center text-sm font-medium text-text-muted">
                  Artículo no disponible para compra
                </div>
              ) : (
                <>
                  <button
                    id="product-buy-btn"
                    type="button"
                    onClick={handleBuyClick}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    Comprar con Pago Protegido
                  </button>

                  <button
                    id="product-add-cart-btn"
                    type="button"
                    onClick={handleAddToCartClick}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-apex-500/40 bg-apex-500/10 px-5 text-sm font-semibold text-apex-400 transition-colors hover:bg-apex-500/20"
                  >
                    <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                    Agregar al carrito
                  </button>

                  <button
                    id="product-chat-btn"
                    type="button"
                    disabled={getOrCreateChatMutation.isPending}
                    onClick={() => void handleChatClick()}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface-muted px-5 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
                  >
                    {getOrCreateChatMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin text-apex-400" aria-hidden="true" />
                    ) : (
                      <MessageCircle className="h-4 w-4 text-apex-400" aria-hidden="true" />
                    )}
                    Chatear / Hacer oferta
                  </button>
                </>
              )}
            </div>

            {cartToast && (
              <div
                role="status"
                className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-apex-500/35 bg-apex-500/10 p-3 text-xs text-emerald-100"
              >
                <span className="inline-flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-apex-400" aria-hidden="true" />
                  Agregado al carrito
                </span>
                <Link
                  to="/carrito"
                  className="shrink-0 font-semibold text-apex-400 underline underline-offset-2 hover:text-apex-300"
                >
                  Ir al carrito
                </Link>
              </div>
            )}

            {chatError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                <span>{chatError}</span>
              </div>
            )}
          </div>

          {/* Seller Card */}
          <div className="rounded-2xl border border-border-subtle bg-surface-elevated p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Vendedor
            </p>
            <div className="mt-3 flex items-center gap-3.5">
              {sellerAvatar ? (
                <img
                  src={sellerAvatar}
                  alt={seller?.full_name || sellerHandle || 'Vendedor'}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-full border border-border-strong object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-apex-500/30 bg-apex-500/15 font-display text-lg font-bold text-apex-400">
                  {sellerInitial}
                </div>
              )}

              <div className="min-w-0 flex-1">
                {seller?.username ? (
                  <Link
                    to={`/u/${encodeURIComponent(seller.username)}`}
                    className="block truncate font-display text-sm font-bold text-text-primary transition-colors hover:text-apex-400"
                  >
                    {seller.full_name || sellerHandle || 'Vendedor APEX'}
                  </Link>
                ) : (
                  <p className="truncate font-display text-sm font-bold text-text-primary">
                    {seller?.full_name || sellerHandle || 'Vendedor APEX'}
                  </p>
                )}
                <p className="truncate text-xs text-text-secondary">
                  {seller?.username ? (
                    <Link
                      to={`/u/${encodeURIComponent(seller.username)}`}
                      className="hover:text-apex-400 hover:underline"
                    >
                      {sellerHandle || '@usuario'}
                    </Link>
                  ) : (
                    sellerHandle || '@usuario'
                  )}
                  {seller?.city ? ` · ${seller.city}` : ''}
                </p>
                {Number(seller?.rating_count ?? 0) > 0 && (
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-300">
                    <Star
                      className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                      aria-hidden="true"
                    />
                    <span className="tabular-nums">
                      {Number(seller?.rating_avg ?? 0).toFixed(1)}
                    </span>
                    <span className="font-normal text-text-muted">
                      ({seller?.rating_count}{' '}
                      {seller?.rating_count === 1 ? 'reseña' : 'reseñas'})
                    </span>
                  </p>
                )}
              </div>
            </div>

            {seller?.verified_flags && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {seller.verified_flags.email && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-apex-500/35 bg-apex-500/10 px-2.5 py-0.5 text-[11px] font-medium text-apex-400">
                    <Mail className="h-3 w-3" aria-hidden="true" />
                    Correo
                  </span>
                )}
                {seller.verified_flags.phone && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-apex-500/35 bg-apex-500/10 px-2.5 py-0.5 text-[11px] font-medium text-apex-400">
                    <Phone className="h-3 w-3" aria-hidden="true" />
                    Teléfono
                  </span>
                )}
                {seller.verified_flags.identity && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-apex-500/35 bg-apex-500/10 px-2.5 py-0.5 text-[11px] font-medium text-apex-400">
                    <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                    Identidad
                  </span>
                )}
              </div>
            )}

            {seller?.username && (
              <Link
                to={`/u/${encodeURIComponent(seller.username)}`}
                className="mt-4 inline-flex h-9 w-full items-center justify-center rounded-xl border border-border-subtle bg-surface-base text-xs font-semibold text-text-secondary transition-colors hover:border-apex-500/40 hover:text-apex-400"
              >
                Ver perfil y reseñas
              </Link>
            )}
          </div>
        </aside>
      </div>

      {/* Similar Products Section */}
      {(similarProductsQuery.data?.length ?? 0) > 0 && (
        <section
          aria-labelledby="similar-products-heading"
          className="space-y-4 border-t border-border-subtle pt-6"
        >
          <h2
            id="similar-products-heading"
            className="font-display text-lg font-bold text-text-primary sm:text-xl"
          >
            También te puede interesar
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
            {(similarProductsQuery.data ?? []).map((item) => {
              const itemLiked = likesQuery.data?.has(item.id) ?? false;
              return (
                <ProductCard
                  key={item.id}
                  product={item}
                  isLiked={itemLiked}
                  onToggleLike={(prodId, currentlyLiked, catSlug) => {
                    if (!user) {
                      guestGate.openGate('like');
                      return;
                    }
                    toggleLikeMutation.mutate({
                      productId: prodId,
                      isCurrentlyLiked: currentlyLiked,
                      categorySlug: catSlug,
                    });
                  }}
                />
              );
            })}
          </div>
        </section>
      )}

      <GuestGateModal action={guestGate.action} onClose={guestGate.closeGate} />
    </div>
  );
}
