import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Rocket,
  Save,
} from 'lucide-react';
import { parseDollarsToMinor } from '../../lib/money';
import { useAuth } from '../auth/AuthProvider';
import { PhotoFirstZone } from './components/PhotoFirstZone';
import {
  ProductDetailsFormFields,
  type ProductFormState,
} from './components/ProductDetailsFormFields';
import {
  useCategoriesQuery,
  useCreateProductMutation,
  type MediaDraftItem,
  type NewMediaDraftItem,
} from './queries';
import {
  productFormSchema,
  validateLivePriceUsd,
  validateLiveStockQty,
} from './schemas';
import { getActiveMediaAdapter } from './services/media.service';

const DRAFT_STORAGE_KEY = 'apex_publish_draft_v1';

const EMPTY_FORM: ProductFormState = {
  title: '',
  category_id: 0,
  condition: 'like_new',
  brand: '',
  priceUsd: '',
  stock_qty: '1',
  city: '',
  delivery_mode: 'both',
  description: '',
};

function loadSavedDraft(defaultCity: string): ProductFormState {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return { ...EMPTY_FORM, city: defaultCity };
    const parsed = JSON.parse(raw) as Partial<ProductFormState>;
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      category_id:
        typeof parsed.category_id === 'number' && Number.isFinite(parsed.category_id)
          ? parsed.category_id
          : 0,
      condition:
        parsed.condition === 'new_tag' ||
        parsed.condition === 'like_new' ||
        parsed.condition === 'good' ||
        parsed.condition === 'fair'
          ? parsed.condition
          : 'like_new',
      brand: typeof parsed.brand === 'string' ? parsed.brand : '',
      priceUsd: typeof parsed.priceUsd === 'string' ? parsed.priceUsd : '',
      stock_qty: typeof parsed.stock_qty === 'string' ? parsed.stock_qty : '1',
      city: typeof parsed.city === 'string' ? parsed.city : defaultCity,
      delivery_mode:
        parsed.delivery_mode === 'pickup' ||
        parsed.delivery_mode === 'shipping' ||
        parsed.delivery_mode === 'both'
          ? parsed.delivery_mode
          : 'both',
      description: typeof parsed.description === 'string' ? parsed.description : '',
    };
  } catch {
    return { ...EMPTY_FORM, city: defaultCity };
  }
}

export function PublishPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const categoriesQuery = useCategoriesQuery();
  const createMutation = useCreateProductMutation();

  const [values, setValues] = useState<ProductFormState>(() =>
    loadSavedDraft(profile?.city ?? ''),
  );
  const [mediaItems, setMediaItems] = useState<MediaDraftItem[]>([]);
  const mediaItemsRef = useRef<MediaDraftItem[]>([]);
  mediaItemsRef.current = mediaItems;

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [draftSavedNotice, setDraftSavedNotice] = useState(false);

  const adapter = getActiveMediaAdapter();

  useEffect(() => {
    document.title = 'Publicar artículo • APEX Pro';
  }, []);

  // Cleanup any local blob: preview URLs on unmount
  useEffect(() => {
    return () => {
      for (const item of mediaItemsRef.current) {
        if (item.kind === 'new' && item.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(item.previewUrl);
        }
      }
    };
  }, []);

  // Auto-save text draft in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(values));
      setDraftSavedNotice(true);
    } catch {
      // Ignore quota errors
    }
  }, [values]);

  // Seed default city from profile if empty
  useEffect(() => {
    if (profile?.city && !values.city) {
      setValues((prev) => ({ ...prev, city: prev.city || profile.city }));
    }
  }, [profile?.city, values.city]);

  function handleFieldChange<K extends keyof ProductFormState>(
    key: K,
    value: ProductFormState[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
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
    if (target.kind === 'new' && target.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(target.previewUrl);
    }
    setMediaItems((prev) => prev.filter((item) => item.id !== target.id));
  }

  async function handleSave(targetStatus: 'draft' | 'active') {
    if (!user) return;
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
      setSubmitError('Revisa los campos marcados antes de continuar.');
      return;
    }

    const imageCount = mediaItems.filter((m) => m.media_type === 'image').length;
    if (targetStatus === 'active' && imageCount === 0) {
      setSubmitError('Agrega al menos 1 foto para publicar tu artículo.');
      return;
    }

    const priceMinor = parseDollarsToMinor(parsed.data.priceUsd);
    if (priceMinor === null) {
      setFieldErrors({ priceUsd: 'Ingresa un precio válido mayor a $0.00.' });
      return;
    }

    const newMediaOnly = mediaItems.filter(
      (item): item is NewMediaDraftItem => item.kind === 'new',
    );

    try {
      await createMutation.mutateAsync({
        userId: user.id,
        targetStatus,
        media: newMediaOnly,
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

      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }

      navigate(targetStatus === 'active' ? '/' : '/perfil', { replace: true });
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la publicación. Intenta nuevamente.',
      );
    }
  }

  const isBusy = createMutation.isPending;
  const livePriceError = validateLivePriceUsd(values.priceUsd);
  const liveStockError = validateLiveStockQty(values.stock_qty);
  const hasInvalidNumericInput =
    (values.priceUsd.trim() !== '' && livePriceError !== null) ||
    Boolean(fieldErrors.priceUsd) ||
    liveStockError !== null ||
    Boolean(fieldErrors.stock_qty);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Volver al inicio
          </Link>
          <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Publicar artículo
          </h1>
          <p className="mt-1 text-xs text-text-secondary">
            Borrador de texto auto-guardado localmente · Almacenamiento:{' '}
            <code className="font-mono text-text-primary">
              {adapter === 'cloudflare_r2' ? 'Cloudflare R2' : 'dev-public-media'}
            </code>
          </p>
        </div>

        {draftSavedNotice && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-elevated px-3 py-1 text-[11px] font-medium text-text-muted">
            <CheckCircle2 className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
            Borrador guardado en este dispositivo
          </span>
        )}
      </div>

      {/* Photo-First Media Zone */}
      <PhotoFirstZone
        items={mediaItems}
        onChange={setMediaItems}
        onRemoveItem={handleRemoveMedia}
        disabled={isBusy}
      />

      {/* Product Details Form */}
      <ProductDetailsFormFields
        values={values}
        categories={categoriesQuery.data ?? []}
        fieldErrors={fieldErrors}
        onChange={handleFieldChange}
        disabled={isBusy}
      />

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Action Bar */}
      <div className="flex flex-col-reverse gap-3 rounded-2xl border border-border-subtle bg-surface-elevated p-4 sm:flex-row sm:items-center sm:justify-end">
        <button
          id="publish-draft-btn"
          type="button"
          disabled={isBusy || hasInvalidNumericInput}
          onClick={() => void handleSave('draft')}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface-muted px-5 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isBusy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          <span>Guardar borrador</span>
        </button>

        <button
          id="publish-active-btn"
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
          <span>Publicar ahora</span>
        </button>
      </div>
    </div>
  );
}
