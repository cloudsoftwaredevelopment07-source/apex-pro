import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Loader2,
  Rocket,
  Save,
} from 'lucide-react';
import type { ProductMediaRow } from '../../lib/database.types';
import { formatMinorToInputString, parseDollarsToMinor } from '../../lib/money';
import { useAuth } from '../auth/AuthProvider';
import { PhotoFirstZone } from './components/PhotoFirstZone';
import {
  ProductDetailsFormFields,
  type ProductFormState,
} from './components/ProductDetailsFormFields';
import {
  useCategoriesQuery,
  useProductForEditQuery,
  useUpdateProductMutation,
  type MediaDraftItem,
} from './queries';
import {
  productFormSchema,
  STATUS_LABELS,
  validateLivePriceUsd,
  validateLiveStockQty,
} from './schemas';

export function EditProductPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, role } = useAuth();

  const categoriesQuery = useCategoriesQuery();
  const productQuery = useProductForEditQuery(id);
  const updateMutation = useUpdateProductMutation();

  const [values, setValues] = useState<ProductFormState | null>(null);
  const [mediaItems, setMediaItems] = useState<MediaDraftItem[]>([]);
  const [removedMediaRows, setRemovedMediaRows] = useState<ProductMediaRow[]>([]);
  const mediaItemsRef = useRef<MediaDraftItem[]>([]);
  mediaItemsRef.current = mediaItems;

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    document.title = 'Editar producto • APEX Pro';
  }, []);

  useEffect(() => {
    return () => {
      for (const item of mediaItemsRef.current) {
        if (item.kind === 'new' && item.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(item.previewUrl);
        }
      }
    };
  }, []);

  useEffect(() => {
    if (productQuery.data && !initializedRef.current) {
      initializedRef.current = true;
      const p = productQuery.data;
      setValues({
        title: p.title,
        category_id: p.category_id,
        condition: p.condition,
        brand: p.brand,
        priceUsd: formatMinorToInputString(p.price_minor),
        stock_qty: String(p.stock_qty),
        city: p.city,
        delivery_mode: p.delivery_mode,
        description: p.description,
      });

      setMediaItems(
        p.product_media.map((row) => ({
          id: row.id,
          kind: 'existing',
          media_type: row.media_type,
          previewUrl:
            row.media_type === 'video'
              ? (row.poster_url ?? row.thumb_url ?? '')
              : (row.thumb_url ?? row.full_url),
          row,
          sizeBytes: row.size_bytes,
          durationSec: row.duration_sec,
        })),
      );
    }
  }, [productQuery.data]);

  function handleFieldChange<K extends keyof ProductFormState>(
    key: K,
    value: ProductFormState[K],
  ) {
    setValues((prev) => (prev ? { ...prev, [key]: value } : prev));
    if (key === 'priceUsd') {
      const err = validateLivePriceUsd(String(value));
      setFieldErrors((prev) => {
        const next = { ...prev };
        if (err) next.priceUsd = err;
        else delete next.priceUsd;
        return next;
      });
      return;
    }
    if (key === 'stock_qty') {
      const err = validateLiveStockQty(String(value));
      setFieldErrors((prev) => {
        const next = { ...prev };
        if (err) next.stock_qty = err;
        else delete next.stock_qty;
        return next;
      });
      return;
    }
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function handleRemoveMedia(target: MediaDraftItem) {
    if (target.kind === 'new') {
      if (target.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
    } else {
      setRemovedMediaRows((prev) => [...prev, target.row]);
    }
    setMediaItems((prev) => prev.filter((item) => item.id !== target.id));
  }

  async function handleSave(targetStatus: 'draft' | 'active' | 'archived') {
    if (!user || !id || !values) return;
    setFieldErrors({});
    setSubmitError(null);

    const parsed = productFormSchema.safeParse({
      title: values.title,
      category_id: Number(values.category_id),
      condition: values.condition,
      brand: values.brand,
      priceUsd: values.priceUsd,
      stock_qty: Number(values.stock_qty),
      city: values.city,
      delivery_mode: values.delivery_mode,
      description: values.description,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      setSubmitError('Revisa los campos marcados antes de guardar.');
      return;
    }

    const imageCount = mediaItems.filter((m) => m.media_type === 'image').length;
    if (targetStatus === 'active' && imageCount === 0) {
      setSubmitError('Agrega al menos 1 foto para mantener la publicación activa.');
      return;
    }

    const priceMinor = parseDollarsToMinor(parsed.data.priceUsd);
    if (priceMinor === null) {
      setFieldErrors({ priceUsd: 'Ingresa un precio válido mayor a $0.00.' });
      return;
    }

    try {
      await updateMutation.mutateAsync({
        userId: user.id,
        productId: id,
        targetStatus,
        media: mediaItems,
        removedMediaRows,
        fields: {
          category_id: parsed.data.category_id,
          title: parsed.data.title,
          description: parsed.data.description,
          brand: parsed.data.brand,
          condition: parsed.data.condition,
          price_minor: priceMinor,
          currency_code: 'USD',
          stock_qty: parsed.data.stock_qty,
          city: parsed.data.city,
          delivery_mode: parsed.data.delivery_mode,
        },
      });
      navigate('/perfil', { replace: true });
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'No se pudieron guardar los cambios.',
      );
    }
  }

  if (productQuery.isLoading || (productQuery.data && !values)) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-text-secondary">
        <Loader2 className="h-6 w-6 animate-spin text-apex-500" aria-hidden="true" />
        <p className="text-sm font-medium">Cargando publicación...</p>
      </div>
    );
  }

  const product = productQuery.data;
  if (!product) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-border-subtle bg-surface-elevated p-6 text-center sm:p-8">
        <AlertCircle className="mx-auto h-8 w-8 text-amber-400" aria-hidden="true" />
        <h1 className="mt-3 font-display text-xl font-bold text-text-primary">
          Producto no encontrado
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          El artículo no existe o no tienes permisos para editarlo.
        </p>
        <Link
          to="/perfil"
          className="mt-5 inline-flex h-10 items-center rounded-xl bg-apex-500 px-4 text-sm font-semibold text-surface-base hover:bg-apex-600"
        >
          Volver a mi perfil
        </Link>
      </div>
    );
  }

  const isOwner = user?.id === product.seller_id;
  const isAdmin = role === 'admin';
  const lockedByStatus = product.status === 'removed' || product.status === 'sold';

  if ((!isOwner && !isAdmin) || (lockedByStatus && !isAdmin)) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-border-subtle bg-surface-elevated p-6 text-center sm:p-8">
        <AlertCircle className="mx-auto h-8 w-8 text-red-400" aria-hidden="true" />
        <h1 className="mt-3 font-display text-xl font-bold text-text-primary">
          No puedes editar esta publicación
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          {lockedByStatus
            ? `Los artículos en estado "${STATUS_LABELS[product.status]}" no pueden modificarse.`
            : 'Solo el vendedor propietario o un administrador puede editar este artículo.'}
        </p>
        <Link
          to="/perfil"
          className="mt-5 inline-flex h-10 items-center rounded-xl bg-apex-500 px-4 text-sm font-semibold text-surface-base hover:bg-apex-600"
        >
          Volver a mi perfil
        </Link>
      </div>
    );
  }

  const isBusy = updateMutation.isPending;
  const hasInvalidNumericInput = values
    ? validateLivePriceUsd(values.priceUsd) !== null ||
      validateLiveStockQty(values.stock_qty) !== null
    : false;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/perfil"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Volver a mis productos
          </Link>
          <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Editar publicación
          </h1>
          <p className="mt-1 text-xs text-text-secondary">
            Estado actual:{' '}
            <strong className="text-text-primary">{STATUS_LABELS[product.status]}</strong>
          </p>
        </div>
      </div>

      <PhotoFirstZone
        items={mediaItems}
        onChange={setMediaItems}
        onRemoveItem={handleRemoveMedia}
        disabled={isBusy}
      />

      {values && (
        <ProductDetailsFormFields
          values={values}
          categories={categoriesQuery.data ?? []}
          fieldErrors={fieldErrors}
          onChange={handleFieldChange}
          disabled={isBusy}
        />
      )}

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="flex flex-col-reverse gap-3 rounded-2xl border border-border-subtle bg-surface-elevated p-4 sm:flex-row sm:items-center sm:justify-end">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleSave('archived')}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface-muted px-4 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
        >
          <Archive className="h-4 w-4" aria-hidden="true" />
          Archivar
        </button>

        <button
          type="button"
          disabled={isBusy || hasInvalidNumericInput}
          onClick={() => void handleSave('draft')}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface-muted px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          Guardar borrador
        </button>

        <button
          type="button"
          disabled={isBusy || hasInvalidNumericInput}
          onClick={() => void handleSave('active')}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-apex-500 px-6 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isBusy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Rocket className="h-4 w-4" aria-hidden="true" />
          )}
          <span>Guardar y activar</span>
        </button>
      </div>
    </div>
  );
}
