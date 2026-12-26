import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { z } from 'zod';
import type { DeliveryMode, OrderDeliveryMode } from '../../lib/database.types';

const CART_STORAGE_KEY = 'apex_cart_v1';

const cartItemSchema = z.object({
  productId: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  priceMinor: z.number().int().positive(),
  currencyCode: z.string().length(3).default('USD'),
  stockQty: z.number().int().positive(),
  sellerId: z.string().min(1),
  sellerUsername: z.string().min(1),
  coverThumbUrl: z.string().nullable(),
  productDeliveryMode: z.enum(['pickup', 'shipping', 'both']),
  selectedDeliveryMode: z.enum(['pickup', 'shipping']),
  quantity: z.number().int().positive(),
});

const cartArraySchema = z.array(cartItemSchema);

export type CartItem = z.infer<typeof cartItemSchema>;

export interface AddCartItemInput {
  productId: string;
  slug: string;
  title: string;
  priceMinor: number;
  currencyCode: string;
  stockQty: number;
  sellerId: string;
  sellerUsername: string;
  coverThumbUrl: string | null;
  productDeliveryMode: DeliveryMode;
  selectedDeliveryMode?: OrderDeliveryMode;
  quantity?: number;
}

export interface CartSubOrderGroup {
  key: string;
  sellerId: string;
  sellerUsername: string;
  deliveryMode: OrderDeliveryMode;
  currencyCode: string;
  items: CartItem[];
  subtotalMinor: number;
}

export interface CartSellerGroup {
  sellerId: string;
  sellerUsername: string;
  items: CartItem[];
}

interface CartContextValue {
  items: CartItem[];
  totalCount: number;
  groupedBySeller: CartSellerGroup[];
  groupedSubOrders: CartSubOrderGroup[];
  addItem: (input: AddCartItemInput) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, nextQty: number) => void;
  updateDeliveryMode: (productId: string, mode: OrderDeliveryMode) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function resolveInitialMode(
  productMode: DeliveryMode,
  preferred?: OrderDeliveryMode,
): OrderDeliveryMode {
  if (productMode === 'pickup') return 'pickup';
  if (productMode === 'shipping') return 'shipping';
  return preferred === 'shipping' ? 'shipping' : 'pickup';
}

function readStoredCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsedJson: unknown = JSON.parse(raw);
    const result = cartArraySchema.safeParse(parsedJson);
    if (!result.success) return [];
    return result.data.map((item) => ({
      ...item,
      quantity: Math.max(1, Math.min(item.quantity, Math.max(1, item.stockQty))),
      selectedDeliveryMode: resolveInitialMode(
        item.productDeliveryMode,
        item.selectedDeliveryMode,
      ),
    }));
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => readStoredCart());

  // Persist visual intent only (never binding totals or fees)
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const addItem = useCallback((input: AddCartItemInput) => {
    const safeStock = Math.max(1, Math.trunc(input.stockQty));
    const addQty = Math.max(1, Math.trunc(input.quantity ?? 1));
    const resolvedMode = resolveInitialMode(
      input.productDeliveryMode,
      input.selectedDeliveryMode,
    );

    setItems((prev) => {
      const existingIndex = prev.findIndex((i) => i.productId === input.productId);
      if (existingIndex >= 0) {
        const current = prev[existingIndex]!;
        const nextQty = Math.min(safeStock, current.quantity + addQty);
        const updated: CartItem = {
          ...current,
          slug: input.slug,
          title: input.title,
          priceMinor: Math.trunc(input.priceMinor),
          currencyCode: input.currencyCode || 'USD',
          stockQty: safeStock,
          sellerId: input.sellerId,
          sellerUsername: input.sellerUsername || 'vendedor',
          coverThumbUrl: input.coverThumbUrl,
          productDeliveryMode: input.productDeliveryMode,
          selectedDeliveryMode: resolveInitialMode(
            input.productDeliveryMode,
            input.selectedDeliveryMode ?? current.selectedDeliveryMode,
          ),
          quantity: nextQty,
        };
        const next = [...prev];
        next[existingIndex] = updated;
        return next;
      }

      return [
        ...prev,
        {
          productId: input.productId,
          slug: input.slug,
          title: input.title,
          priceMinor: Math.trunc(input.priceMinor),
          currencyCode: input.currencyCode || 'USD',
          stockQty: safeStock,
          sellerId: input.sellerId,
          sellerUsername: input.sellerUsername || 'vendedor',
          coverThumbUrl: input.coverThumbUrl,
          productDeliveryMode: input.productDeliveryMode,
          selectedDeliveryMode: resolvedMode,
          quantity: Math.min(safeStock, addQty),
        },
      ];
    });
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const updateQuantity = useCallback((productId: string, nextQty: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        const maxQty = Math.max(1, item.stockQty);
        const clamped = Math.max(1, Math.min(Math.trunc(nextQty), maxQty));
        return { ...item, quantity: clamped };
      }),
    );
  }, []);

  const updateDeliveryMode = useCallback(
    (productId: string, mode: OrderDeliveryMode) => {
      setItems((prev) =>
        prev.map((item) => {
          if (item.productId !== productId) return item;
          if (item.productDeliveryMode !== 'both') return item;
          return { ...item, selectedDeliveryMode: mode };
        }),
      );
    },
    [],
  );

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totalCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items],
  );

  const groupedBySeller = useMemo<CartSellerGroup[]>(() => {
    const map = new Map<string, CartSellerGroup>();
    for (const item of items) {
      const existing = map.get(item.sellerId);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(item.sellerId, {
          sellerId: item.sellerId,
          sellerUsername: item.sellerUsername,
          items: [item],
        });
      }
    }
    return Array.from(map.values());
  }, [items]);

  const groupedSubOrders = useMemo<CartSubOrderGroup[]>(() => {
    const map = new Map<string, CartSubOrderGroup>();
    for (const item of items) {
      const key = `${item.sellerId}::${item.selectedDeliveryMode}`;
      const lineTotal = item.priceMinor * item.quantity;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
        existing.subtotalMinor += lineTotal;
      } else {
        map.set(key, {
          key,
          sellerId: item.sellerId,
          sellerUsername: item.sellerUsername,
          deliveryMode: item.selectedDeliveryMode,
          currencyCode: item.currencyCode,
          items: [item],
          subtotalMinor: lineTotal,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [items]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totalCount,
      groupedBySeller,
      groupedSubOrders,
      addItem,
      removeItem,
      updateQuantity,
      updateDeliveryMode,
      clearCart,
    }),
    [
      items,
      totalCount,
      groupedBySeller,
      groupedSubOrders,
      addItem,
      removeItem,
      updateQuantity,
      updateDeliveryMode,
      clearCart,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart debe utilizarse dentro de CartProvider.');
  }
  return ctx;
}
