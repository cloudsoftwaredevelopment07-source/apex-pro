/**
 * Utilidades monetarias puras en unidades menores enteras (centavos BIGINT).
 * Regla de AGENTS.md: cero cálculos financieros definitivos en cliente.
 * Las funciones de comisión y protección incluidas aquí son EXCLUSIVAMENTE
 * vistas previas informativas en UI; el cálculo definitivo vivirá en una RPC
 * SECURITY DEFINER de PostgreSQL en la Etapa 4 (Órdenes y Pago Protegido).
 */

export const SELLER_COMMISSION_RATE_PCT = 6;
export const SELLER_COMMISSION_CAP_MINOR = 2500; // $25.00 USD

export const BUYER_PROTECTION_RATE_PCT = 5;
export const BUYER_PROTECTION_FIXED_MINOR = 50; // $0.50 USD
export const BUYER_PROTECTION_CAP_MINOR = 2500; // $25.00 USD

export function formatMinorCurrency(
  amountMinor: number,
  currencyCode = 'USD',
  locale = 'en-US',
): string {
  const safeMinor = Number.isFinite(amountMinor) ? Math.trunc(amountMinor) : 0;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeMinor / 100);
  } catch {
    return `$${(safeMinor / 100).toFixed(2)}`;
  }
}

/**
 * Convierte una entrada en dólares (ej. "125.50" o "125") a centavos enteros
 * usando manipulación de texto para evitar errores de punto flotante.
 * Retorna null si la entrada no es un importe positivo válido (máx. 2 decimales).
 */
export function parseDollarsToMinor(input: string | number): number | null {
  const raw = typeof input === 'number' ? String(input) : input;
  const cleaned = raw.trim().replace(',', '.').replace(/^\$/, '');
  if (!cleaned) return null;

  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;

  const whole = Number(match[1]);
  const fracStr = (match[2] ?? '').padEnd(2, '0');
  const frac = Number(fracStr);

  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) {
    return null;
  }

  const totalMinor = whole * 100 + frac;
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) {
    return null;
  }

  return totalMinor;
}

export function formatMinorToInputString(amountMinor: number): string {
  const safe = Math.max(0, Math.trunc(amountMinor));
  const whole = Math.floor(safe / 100);
  const cents = String(safe % 100).padStart(2, '0');
  return `${whole}.${cents}`;
}

export interface ApexFeePreview {
  priceMinor: number;
  sellerCommissionMinor: number;
  sellerNetMinor: number;
  buyerProtectionMinor: number;
  buyerTotalMinor: number;
  sellerCapApplied: boolean;
  buyerCapApplied: boolean;
}

/**
 * Vista previa informativa del modelo híbrido de APEX Pro.
 * IMPORTANTE: Solo para visualización en formularios; el cálculo definitivo
 * se ejecutará en PostgreSQL vía RPC SECURITY DEFINER en Etapa 4.
 *
 * - Comisión vendedor: 6% con tope máximo $25.00 (2500 centavos).
 * - Protección de Compra APEX (comprador): 5% + $0.50 (50 centavos) con tope $25.00 (2500 centavos).
 */
export function calculateApexFeePreview(priceMinor: number): ApexFeePreview {
  const safePrice =
    Number.isFinite(priceMinor) && priceMinor > 0 ? Math.trunc(priceMinor) : 0;

  if (safePrice === 0) {
    return {
      priceMinor: 0,
      sellerCommissionMinor: 0,
      sellerNetMinor: 0,
      buyerProtectionMinor: 0,
      buyerTotalMinor: 0,
      sellerCapApplied: false,
      buyerCapApplied: false,
    };
  }

  const rawSellerFee = Math.round((safePrice * SELLER_COMMISSION_RATE_PCT) / 100);
  const sellerCapApplied = rawSellerFee >= SELLER_COMMISSION_CAP_MINOR;
  const sellerCommissionMinor = Math.min(rawSellerFee, SELLER_COMMISSION_CAP_MINOR);
  const sellerNetMinor = Math.max(0, safePrice - sellerCommissionMinor);

  const rawBuyerFee =
    Math.round((safePrice * BUYER_PROTECTION_RATE_PCT) / 100) +
    BUYER_PROTECTION_FIXED_MINOR;
  const buyerCapApplied = rawBuyerFee >= BUYER_PROTECTION_CAP_MINOR;
  const buyerProtectionMinor = Math.min(rawBuyerFee, BUYER_PROTECTION_CAP_MINOR);
  const buyerTotalMinor = safePrice + buyerProtectionMinor;

  return {
    priceMinor: safePrice,
    sellerCommissionMinor,
    sellerNetMinor,
    buyerProtectionMinor,
    buyerTotalMinor,
    sellerCapApplied,
    buyerCapApplied,
  };
}
