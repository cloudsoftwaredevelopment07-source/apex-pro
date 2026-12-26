import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type {
  ConfirmSandboxPaymentResult,
  CreateCheckoutAtomicResult,
  CreateCheckoutItemInput,
} from '../../lib/database.types';
import { getSupabaseClient } from '../../lib/supabase';

const uuidSchema = z.string().uuid('Identificador inválido.');

const checkoutItemInputSchema = z.object({
  product_id: uuidSchema,
  quantity: z.number().int().min(1, 'La cantidad debe ser al menos 1.').max(999),
  delivery_mode: z.enum(['pickup', 'shipping']),
});

const checkoutItemsSchema = z
  .array(checkoutItemInputSchema)
  .min(1, 'El carrito debe tener al menos 1 artículo.')
  .max(20, 'El carrito admite máximo 20 líneas por checkout.');

export function useCreateCheckoutAtomicMutation() {
  const queryClient = useQueryClient();

  return useMutation<CreateCheckoutAtomicResult, Error, CreateCheckoutItemInput[]>({
    mutationFn: async (items) => {
      const parsed = checkoutItemsSchema.safeParse(items);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Datos de checkout inválidos.');
      }

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('create_checkout_atomic', {
        p_items: parsed.data,
      });

      if (error) {
        throw new Error(error.message);
      }
      if (!data) {
        throw new Error('No se recibió respuesta del servidor al crear la orden.');
      }
      return data as CreateCheckoutAtomicResult;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-purchases'] });
      void queryClient.invalidateQueries({ queryKey: ['search-products'] });
      void queryClient.invalidateQueries({ queryKey: ['active-products'] });
      void queryClient.invalidateQueries({ queryKey: ['product-detail'] });
    },
  });
}

export function useConfirmSandboxPaymentMutation() {
  const queryClient = useQueryClient();

  return useMutation<ConfirmSandboxPaymentResult, Error, string>({
    mutationFn: async (checkoutGroupId) => {
      const parsed = uuidSchema.safeParse(checkoutGroupId);
      if (!parsed.success) {
        throw new Error('Identificador de checkout inválido.');
      }

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('confirm_sandbox_payment_atomic', {
        p_checkout_group_id: parsed.data,
      });

      if (error) {
        throw new Error(error.message);
      }
      if (!data) {
        throw new Error('No se recibió confirmación del servidor.');
      }
      return data as ConfirmSandboxPaymentResult;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-purchases'] });
      void queryClient.invalidateQueries({ queryKey: ['my-sales'] });
      void queryClient.invalidateQueries({ queryKey: ['seller-ledger-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['order-ledger-audit'] });
      void queryClient.invalidateQueries({ queryKey: ['search-products'] });
      void queryClient.invalidateQueries({ queryKey: ['active-products'] });
    },
  });
}
