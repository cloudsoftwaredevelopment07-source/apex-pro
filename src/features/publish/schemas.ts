import { z } from 'zod';
import type { DeliveryMode, ProductCondition, ProductStatus } from '../../lib/database.types';
import { parseDollarsToMinor } from '../../lib/money';

export const PRODUCT_CONDITIONS: readonly ProductCondition[] = [
  'new_tag',
  'like_new',
  'good',
  'fair',
];

export const DELIVERY_MODES: readonly DeliveryMode[] = [
  'both',
  'pickup',
  'shipping',
];

export const CONDITION_LABELS: Record<ProductCondition, string> = {
  new_tag: 'Nuevo con etiqueta',
  like_new: 'Como nuevo',
  good: 'Buen estado',
  fair: 'Uso visible',
};

export const DELIVERY_LABELS: Record<DeliveryMode, string> = {
  pickup: 'Solo entrega personal',
  shipping: 'Solo envío',
  both: 'Entrega o envío',
};

export const STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Borrador',
  active: 'Activo',
  reserved: 'Reservado',
  sold: 'Vendido',
  archived: 'Archivado',
  removed: 'Removido',
};

export const productFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'El título debe tener al menos 3 caracteres.')
    .max(120, 'El título no puede superar los 120 caracteres.'),
  category_id: z
    .number({ message: 'Selecciona una categoría.' })
    .int()
    .positive('Selecciona una categoría válida.'),
  condition: z.enum(['new_tag', 'like_new', 'good', 'fair'], {
    message: 'Selecciona la condición del artículo.',
  }),
  brand: z
    .string()
    .trim()
    .max(60, 'La marca no puede superar los 60 caracteres.')
    .default(''),
  priceUsd: z
    .string()
    .trim()
    .min(1, 'Ingresa un precio mayor a $0.00')
    .refine((val) => parseDollarsToMinor(val) !== null, {
      message: 'Ingresa un precio mayor a $0.00',
    }),
  stock_qty: z
    .number({ message: 'Indica al menos 1 unidad disponible' })
    .int('El stock debe ser un número entero.')
    .min(1, 'Indica al menos 1 unidad disponible')
    .max(9999, 'El stock máximo permitido es 9999.'),
  city: z
    .string()
    .trim()
    .max(80, 'La ciudad no puede superar los 80 caracteres.')
    .default(''),
  delivery_mode: z.enum(['pickup', 'shipping', 'both']),
  description: z
    .string()
    .trim()
    .min(10, 'Describe el producto con al menos 10 caracteres.')
    .max(2500, 'La descripción no puede superar los 2500 caracteres.'),
});

export type ProductFormValues = z.infer<typeof productFormSchema>;

export function generateProductSlug(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);

  const safeBase = base.length >= 2 ? base : 'producto';
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const randomBytes = new Uint8Array(6);
  crypto.getRandomValues(randomBytes);
  const suffix = Array.from(randomBytes, (b) => alphabet[b % alphabet.length]).join('');

  return `${safeBase}-${suffix}`.slice(0, 140);
}

export function validateLivePriceUsd(raw: string): string | null {
  return parseDollarsToMinor(raw) === null
    ? 'Ingresa un precio mayor a $0.00'
    : null;
}

export function validateLiveStockQty(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^[1-9]\d*$/.test(trimmed)) {
    return 'Indica al menos 1 unidad disponible';
  }
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num > 9999) {
    return 'El stock máximo permitido es 9999.';
  }
  return null;
}

