import { useState } from 'react';
import { AlertCircle, Calculator, DollarSign, Info } from 'lucide-react';
import type {
  CategoryRow,
  DeliveryMode,
  ProductCondition,
} from '../../../lib/database.types';
import {
  calculateApexFeePreview,
  formatMinorCurrency,
  parseDollarsToMinor,
} from '../../../lib/money';
import {
  CONDITION_LABELS,
  DELIVERY_LABELS,
  DELIVERY_MODES,
  PRODUCT_CONDITIONS,
  validateLivePriceUsd,
  validateLiveStockQty,
} from '../schemas';

export interface ProductFormState {
  title: string;
  category_id: number;
  condition: ProductCondition;
  brand: string;
  priceUsd: string;
  stock_qty: string;
  city: string;
  delivery_mode: DeliveryMode;
  description: string;
}

interface ProductDetailsFormFieldsProps {
  values: ProductFormState;
  categories: CategoryRow[];
  fieldErrors: Record<string, string>;
  onChange: <K extends keyof ProductFormState>(
    key: K,
    value: ProductFormState[K],
  ) => void;
  disabled?: boolean;
}

export function ProductDetailsFormFields({
  values,
  categories,
  fieldErrors,
  onChange,
  disabled = false,
}: ProductDetailsFormFieldsProps) {
  const [priceTouched, setPriceTouched] = useState(false);

  const priceMinor = parseDollarsToMinor(values.priceUsd) ?? 0;
  const feePreview = calculateApexFeePreview(priceMinor);

  const livePriceError =
    priceTouched || values.priceUsd.trim() !== ''
      ? validateLivePriceUsd(values.priceUsd)
      : null;
  const priceErrorMessage = fieldErrors.priceUsd ?? livePriceError;

  const liveStockError = validateLiveStockQty(values.stock_qty);
  const stockErrorMessage = fieldErrors.stock_qty ?? liveStockError;

  return (
    <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6">
      <div>
        <h2 className="font-display text-lg font-bold text-text-primary">
          Detalles del producto
        </h2>
        <p className="mt-1 text-xs text-text-secondary">
          Completa la información clara para atraer compradores reales.
        </p>
      </div>

      {/* Title */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor="product-title"
            className="text-sm font-medium text-text-secondary"
          >
            Título *
          </label>
          <span className="text-xs tabular-nums text-text-muted">
            {values.title.length}/120
          </span>
        </div>
        <input
          id="product-title"
          type="text"
          disabled={disabled}
          maxLength={120}
          value={values.title}
          onChange={(e) => onChange('title', e.target.value)}
          placeholder="Ej. iPhone 15 Pro 256GB Titanio Natural"
          className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base px-4 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:opacity-50"
        />
        {fieldErrors.title && (
          <p className="mt-1.5 text-xs text-red-400">{fieldErrors.title}</p>
        )}
      </div>

      {/* Category & Condition */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="product-category"
            className="mb-1.5 block text-sm font-medium text-text-secondary"
          >
            Categoría *
          </label>
          <select
            id="product-category"
            disabled={disabled}
            value={values.category_id || ''}
            onChange={(e) => onChange('category_id', Number(e.target.value))}
            className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base px-3.5 text-sm text-text-primary focus:border-apex-500 focus:outline-none disabled:opacity-50"
          >
            <option value="">Selecciona una categoría</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
          {fieldErrors.category_id && (
            <p className="mt-1.5 text-xs text-red-400">{fieldErrors.category_id}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="product-condition"
            className="mb-1.5 block text-sm font-medium text-text-secondary"
          >
            Condición *
          </label>
          <select
            id="product-condition"
            disabled={disabled}
            value={values.condition}
            onChange={(e) =>
              onChange('condition', e.target.value as ProductCondition)
            }
            className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base px-3.5 text-sm text-text-primary focus:border-apex-500 focus:outline-none disabled:opacity-50"
          >
            {PRODUCT_CONDITIONS.map((cond) => (
              <option key={cond} value={cond}>
                {CONDITION_LABELS[cond]}
              </option>
            ))}
          </select>
          {fieldErrors.condition && (
            <p className="mt-1.5 text-xs text-red-400">{fieldErrors.condition}</p>
          )}
        </div>
      </div>

      {/* Price USD + Live Reverse Fee Calculator */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="product-price"
            className="mb-1.5 block text-sm font-medium text-text-secondary"
          >
            Precio en USD *
          </label>
          <div className="relative">
            <DollarSign
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              id="product-price"
              type="text"
              inputMode="decimal"
              disabled={disabled}
              value={values.priceUsd}
              onKeyDown={(e) => {
                if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
                  e.preventDefault();
                }
              }}
              onChange={(e) => {
                const sanitized = e.target.value.replace(/[-+eE]/g, '');
                onChange('priceUsd', sanitized);
              }}
              onBlur={() => setPriceTouched(true)}
              placeholder="Ej. 25.00"
              aria-invalid={Boolean(priceErrorMessage)}
              className={`h-11 w-full rounded-xl border bg-surface-base pr-4 pl-10 font-mono text-sm text-text-primary placeholder:text-text-muted focus:outline-none disabled:opacity-50 ${
                priceErrorMessage
                  ? 'border-red-500/70 focus:border-red-400'
                  : 'border-border-subtle focus:border-apex-500'
              }`}
            />
          </div>
          {priceErrorMessage && (
            <p role="alert" className="mt-1.5 text-xs text-red-400">
              {priceErrorMessage}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="product-stock"
            className="mb-1.5 block text-sm font-medium text-text-secondary"
          >
            Cantidad disponible (stock) *
          </label>
          <input
            id="product-stock"
            type="text"
            inputMode="numeric"
            disabled={disabled}
            value={values.stock_qty}
            onKeyDown={(e) => {
              if (
                e.key === '-' ||
                e.key === '+' ||
                e.key === '.' ||
                e.key === ',' ||
                e.key === 'e' ||
                e.key === 'E'
              ) {
                e.preventDefault();
              }
            }}
            onChange={(e) => {
              const digits = e.target.value.replace(/[^0-9]/g, '');
              onChange('stock_qty', digits);
            }}
            placeholder="1"
            aria-invalid={Boolean(stockErrorMessage)}
            className={`h-11 w-full rounded-xl border bg-surface-base px-4 font-mono text-sm text-text-primary placeholder:text-text-muted focus:outline-none disabled:opacity-50 ${
              stockErrorMessage
                ? 'border-red-500/70 focus:border-red-400'
                : 'border-border-subtle focus:border-apex-500'
            }`}
          />
          {stockErrorMessage && (
            <p role="alert" className="mt-1.5 text-xs text-red-400">
              {stockErrorMessage}
            </p>
          )}
        </div>
      </div>

      {/* Informative Fee Breakdown */}
      <div className="rounded-xl border border-apex-500/25 bg-apex-500/5 p-4">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-apex-400">
          <Calculator className="h-4 w-4" aria-hidden="true" />
          <span>Calculadora informativa — Modelo híbrido APEX Pro</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border-subtle bg-surface-base p-3">
            <p className="text-[11px] uppercase tracking-wider text-text-muted">
              Tú recibes neto (vendedor)
            </p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-apex-400">
              {formatMinorCurrency(feePreview.sellerNetMinor)}
            </p>
            <p className="mt-1 text-[11px] text-text-secondary">
              Comisión 6% ({formatMinorCurrency(feePreview.sellerCommissionMinor)})
              {feePreview.sellerCapApplied ? ' · Tope $25 aplicado' : ' · Máx. $25.00'}
            </p>
          </div>

          <div className="rounded-lg border border-border-subtle bg-surface-base p-3">
            <p className="text-[11px] uppercase tracking-wider text-text-muted">
              Total comprador (Pago Protegido)
            </p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-text-primary">
              {formatMinorCurrency(feePreview.buyerTotalMinor)}
            </p>
            <p className="mt-1 text-[11px] text-text-secondary">
              Protección 5% + $0.50 (
              {formatMinorCurrency(feePreview.buyerProtectionMinor)})
              {feePreview.buyerCapApplied ? ' · Tope $25 aplicado' : ' · Máx. $25.00'}
            </p>
          </div>
        </div>

        <p className="mt-2.5 flex items-start gap-1.5 text-[11px] text-text-muted">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Vista previa informativa en pantalla. Los importes definitivos se calculan
            atómicamente en PostgreSQL al procesar cada orden.
          </span>
        </p>
      </div>

      {/* Brand, City, Delivery Mode */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="product-brand"
            className="mb-1.5 block text-sm font-medium text-text-secondary"
          >
            Marca <span className="text-text-muted">(opcional)</span>
          </label>
          <input
            id="product-brand"
            type="text"
            disabled={disabled}
            maxLength={60}
            value={values.brand}
            onChange={(e) => onChange('brand', e.target.value)}
            placeholder="Ej. Apple, Nike"
            className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base px-3.5 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:opacity-50"
          />
          {fieldErrors.brand && (
            <p className="mt-1.5 text-xs text-red-400">{fieldErrors.brand}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="product-city"
            className="mb-1.5 block text-sm font-medium text-text-secondary"
          >
            Ciudad
          </label>
          <input
            id="product-city"
            type="text"
            disabled={disabled}
            maxLength={80}
            value={values.city}
            onChange={(e) => onChange('city', e.target.value)}
            placeholder="Ej. Managua"
            className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base px-3.5 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:opacity-50"
          />
          {fieldErrors.city && (
            <p className="mt-1.5 text-xs text-red-400">{fieldErrors.city}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="product-delivery"
            className="mb-1.5 block text-sm font-medium text-text-secondary"
          >
            Entrega
          </label>
          <select
            id="product-delivery"
            disabled={disabled}
            value={values.delivery_mode}
            onChange={(e) =>
              onChange('delivery_mode', e.target.value as DeliveryMode)
            }
            className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base px-3.5 text-sm text-text-primary focus:border-apex-500 focus:outline-none disabled:opacity-50"
          >
            {DELIVERY_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {DELIVERY_LABELS[mode]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Description */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor="product-description"
            className="text-sm font-medium text-text-secondary"
          >
            Descripción *
          </label>
          <span className="text-xs tabular-nums text-text-muted">
            {values.description.length}/2500
          </span>
        </div>
        <textarea
          id="product-description"
          rows={5}
          disabled={disabled}
          maxLength={2500}
          value={values.description}
          onChange={(e) => onChange('description', e.target.value)}
          placeholder="Detalla el estado real, accesorios incluidos, tiempo de uso, tallas o medidas..."
          className="w-full rounded-xl border border-border-subtle bg-surface-base px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none disabled:opacity-50"
        />
        {fieldErrors.description && (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-400">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {fieldErrors.description}
          </p>
        )}
      </div>
    </section>
  );
}
