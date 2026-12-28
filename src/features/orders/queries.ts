import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type {
  CancelPendingOrderResult,
  MarkOrderShippedResult,
  MarkShippingDeliveredResult,
  OrderItemRow,
  OrderLedgerAuditRow,
  OrderPickupSecretRow,
  OrderRow,
  OrderStatus,
  ReleaseOrderFundsResult,
  VerifyPickupPinResult,
} from '../../lib/database.types';
import { isSafeUrl } from '../../lib/sanitize';
import { getSupabaseClient, supabaseConfigStatus } from '../../lib/supabase';
import { compressProductImage } from '../publish/services/imagePipeline';

export interface OrderPartyProfile {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  city: string;
}

export interface OrderWithRelations extends OrderRow {
  buyer: OrderPartyProfile | null;
  seller: OrderPartyProfile | null;
  order_items: OrderItemRow[];
}

export interface SellerLedgerSummary {
  accountCode: string | null;
  currencyCode: string;
  releasedBalanceMinor: number;
  postingsCount: number;
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string }
> = {
  pending_payment: {
    label: 'Pendiente de pago',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  paid_held: {
    label: 'Pago Protegido retenido',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  },
  shipped: {
    label: 'Enviado en tránsito',
    badgeClass: 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300',
  },
  delivered_confirmed: {
    label: 'Entregado (ventana 48 h)',
    badgeClass: 'border-purple-500/40 bg-purple-500/15 text-purple-300',
  },
  disputed: {
    label: 'En revisión',
    badgeClass: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
  },
  released: {
    label: 'Fondos liberados',
    badgeClass: 'border-apex-500/40 bg-apex-500/15 text-apex-400',
  },
  refunded: {
    label: 'Reembolsado',
    badgeClass: 'border-zinc-500/40 bg-zinc-500/15 text-zinc-300',
  },
  cancelled: {
    label: 'Cancelada',
    badgeClass: 'border-red-500/35 bg-red-500/10 text-red-300',
  },
};

const ORDER_SELECT = `
  id, order_number, checkout_group_id, buyer_id, seller_id,
  subtotal_minor, buyer_fee_minor, seller_fee_minor,
  total_buyer_minor, seller_net_minor, currency_code,
  delivery_mode, status, pickup_code_hash,
  pickup_pin_attempts, pickup_pin_locked_until,
  shipping_carrier, shipping_tracking_code, shipping_proof_path,
  shipped_at, delivered_at, auto_release_at, released_at,
  created_at, updated_at,
  buyer:profiles!orders_buyer_id_fkey ( id, username, full_name, avatar_url, city ),
  seller:profiles!orders_seller_id_fkey ( id, username, full_name, avatar_url, city ),
  order_items ( id, order_id, product_id, quantity, unit_price_minor, line_total_minor, product_snapshot, created_at )
`;

const uuidSchema = z.string().uuid('Identificador de orden inválido.');
const pinSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{6}$/, 'El PIN debe tener exactamente 6 dígitos numéricos.');
const shippingFormSchema = z.object({
  orderId: uuidSchema,
  userId: uuidSchema,
  carrier: z
    .string()
    .trim()
    .min(2, 'Indica la empresa de envío o mensajería.')
    .max(60, 'Máximo 60 caracteres.'),
  trackingCode: z
    .string()
    .trim()
    .min(3, 'Indica un número de guía o referencia válida.')
    .max(80, 'Máximo 80 caracteres.'),
});

const MAX_ORDER_PROOF_BYTES = 5 * 1024 * 1024; // 5 MB (order-proofs bucket limit)

export function useMyPurchasesQuery(userId: string | undefined) {
  return useQuery<OrderWithRelations[]>({
    queryKey: ['my-purchases', userId],
    enabled: Boolean(userId) && supabaseConfigStatus.isConfigured,
    staleTime: 15_000,
    queryFn: async () => {
      if (!userId) return [];
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('orders')
        .select(ORDER_SELECT)
        .eq('buyer_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as OrderWithRelations[];
    },
  });
}

export function useMySalesQuery(userId: string | undefined) {
  return useQuery<OrderWithRelations[]>({
    queryKey: ['my-sales', userId],
    enabled: Boolean(userId) && supabaseConfigStatus.isConfigured,
    staleTime: 15_000,
    queryFn: async () => {
      if (!userId) return [];
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('orders')
        .select(ORDER_SELECT)
        .eq('seller_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as OrderWithRelations[];
    },
  });
}

export function usePickupSecretQuery(orderId: string | undefined, enabled: boolean) {
  return useQuery<OrderPickupSecretRow | null>({
    queryKey: ['pickup-secret', orderId],
    enabled: Boolean(orderId) && enabled && supabaseConfigStatus.isConfigured,
    staleTime: 60_000,
    queryFn: async () => {
      if (!orderId) return null;
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('order_pickup_secrets')
        .select('order_id, buyer_id, pin_code, qr_payload, created_at')
        .eq('order_id', orderId)
        .maybeSingle();

      if (error) throw new Error(error.message);
      return data ?? null;
    },
  });
}

export function useSellerLedgerSummaryQuery(userId: string | undefined) {
  return useQuery<SellerLedgerSummary>({
    queryKey: ['seller-ledger-summary', userId],
    enabled: Boolean(userId) && supabaseConfigStatus.isConfigured,
    staleTime: 15_000,
    queryFn: async () => {
      if (!userId) {
        return {
          accountCode: null,
          currencyCode: 'USD',
          releasedBalanceMinor: 0,
          postingsCount: 0,
        };
      }
      const client = getSupabaseClient();
      const { data: accounts, error: acctError } = await client
        .from('ledger_accounts')
        .select('id, code, currency_code, account_type')
        .eq('owner_id', userId)
        .eq('account_type', 'seller_payable');

      if (acctError) throw new Error(acctError.message);
      if (!accounts || accounts.length === 0) {
        return {
          accountCode: null,
          currencyCode: 'USD',
          releasedBalanceMinor: 0,
          postingsCount: 0,
        };
      }

      const accountIds = accounts.map((a) => a.id);
      const { data: postings, error: postError } = await client
        .from('postings')
        .select('amount_minor, currency_code')
        .in('account_id', accountIds);

      if (postError) throw new Error(postError.message);

      // seller_payable es cuenta de pasivo con saldo acreedor: los abonos al vendedor
      // se registran como -seller_net_minor, por lo que el saldo positivo es -SUM(amount_minor).
      const rawSumMinor = (postings ?? []).reduce(
        (acc, p) => acc + Math.trunc(Number(p.amount_minor)),
        0,
      );
      const releasedBalanceMinor = rawSumMinor === 0 ? 0 : -rawSumMinor;

      return {
        accountCode: accounts[0]?.code ?? null,
        currencyCode: accounts[0]?.currency_code ?? 'USD',
        releasedBalanceMinor,
        postingsCount: postings?.length ?? 0,
      };
    },
  });
}

export function useOrderLedgerAuditQuery(orderId: string | null, enabled: boolean) {
  return useQuery<OrderLedgerAuditRow[]>({
    queryKey: ['order-ledger-audit', orderId],
    enabled: Boolean(orderId) && enabled && supabaseConfigStatus.isConfigured,
    staleTime: 10_000,
    queryFn: async () => {
      if (!orderId) return [];
      const client = getSupabaseClient();
      const { data, error } = await client.rpc('get_order_ledger_audit', {
        p_order_id: orderId,
      });

      if (error) throw new Error(error.message);
      return (data ?? []) as OrderLedgerAuditRow[];
    },
  });
}

export function useShippingProofSignedUrlQuery(
  proofPath: string | null,
  enabled: boolean,
) {
  return useQuery<string | null>({
    queryKey: ['order-proof-signed-url', proofPath],
    enabled: Boolean(proofPath) && enabled && supabaseConfigStatus.isConfigured,
    staleTime: 4 * 60_000, // Signed URL lasts 300s
    queryFn: async () => {
      if (!proofPath) return null;
      const client = getSupabaseClient();
      const { data, error } = await client.storage
        .from('order-proofs')
        .createSignedUrl(proofPath, 300);

      if (error) throw new Error(error.message);
      const url = data?.signedUrl ?? null;
      return isSafeUrl(url) ? url : null;
    },
  });
}

function invalidateOrderQueries(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['my-purchases'] });
  void queryClient.invalidateQueries({ queryKey: ['my-sales'] });
  void queryClient.invalidateQueries({ queryKey: ['seller-ledger-summary'] });
  void queryClient.invalidateQueries({ queryKey: ['order-ledger-audit'] });
  void queryClient.invalidateQueries({ queryKey: ['pickup-secret'] });
}

export function useCancelPendingOrderMutation() {
  const queryClient = useQueryClient();

  return useMutation<CancelPendingOrderResult, Error, string>({
    mutationFn: async (orderId) => {
      const parsed = uuidSchema.safeParse(orderId);
      if (!parsed.success) throw new Error('Orden inválida.');

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('cancel_pending_order_atomic', {
        p_order_id: parsed.data,
      });
      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo cancelar la orden.');
      return data as CancelPendingOrderResult;
    },
    onSuccess: () => {
      invalidateOrderQueries(queryClient);
      void queryClient.invalidateQueries({ queryKey: ['search-products'] });
      void queryClient.invalidateQueries({ queryKey: ['active-products'] });
    },
  });
}

export function useVerifyPickupPinMutation() {
  const queryClient = useQueryClient();

  return useMutation<VerifyPickupPinResult, Error, { orderId: string; pin: string }>({
    mutationFn: async ({ orderId, pin }) => {
      const parsedId = uuidSchema.safeParse(orderId);
      if (!parsedId.success) throw new Error('Orden inválida.');
      const parsedPin = pinSchema.safeParse(pin);
      if (!parsedPin.success) {
        throw new Error(parsedPin.error.issues[0]?.message ?? 'PIN inválido.');
      }

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('verify_pickup_pin_atomic', {
        p_order_id: parsedId.data,
        p_pin: parsedPin.data,
      });
      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se recibió respuesta del servidor.');
      return data as VerifyPickupPinResult;
    },
    onSuccess: (result) => {
      if (result.ok === true) {
        invalidateOrderQueries(queryClient);
      } else {
        void queryClient.invalidateQueries({ queryKey: ['my-sales'] });
        void queryClient.invalidateQueries({ queryKey: ['my-purchases'] });
      }
    },
  });
}

export function useMarkOrderShippedMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    MarkOrderShippedResult,
    Error,
    {
      orderId: string;
      userId: string;
      carrier: string;
      trackingCode: string;
      proofFile: File;
    }
  >({
    mutationFn: async ({ orderId, userId, carrier, trackingCode, proofFile }) => {
      const parsed = shippingFormSchema.safeParse({
        orderId,
        userId,
        carrier,
        trackingCode,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Datos de envío inválidos.');
      }

      if (!proofFile.type.startsWith('image/')) {
        throw new Error('La prueba debe ser una imagen del paquete sellado.');
      }

      const compressed = await compressProductImage(proofFile);
      if (compressed.fullBlob.size > MAX_ORDER_PROOF_BYTES) {
        throw new Error('La imagen comprimida supera el límite de 5 MB.');
      }

      const contentType =
        compressed.fullExt === 'webp' ? 'image/webp' : 'image/jpeg';
      const primaryPath = `${parsed.data.userId}/${parsed.data.orderId}/proof.${compressed.fullExt}`;
      const client = getSupabaseClient();

      let uploadedPath = primaryPath;
      const firstUpload = await client.storage
        .from('order-proofs')
        .upload(primaryPath, compressed.fullBlob, {
          contentType,
          upsert: false,
        });

      if (firstUpload.error) {
        // order-proofs RLS allows INSERT/SELECT only (no UPDATE); retry with unique suffix
        const msg = firstUpload.error.message.toLowerCase();
        if (msg.includes('already exists') || msg.includes('duplicate')) {
          const retryPath = `${parsed.data.userId}/${parsed.data.orderId}/proof-${Date.now()}.${compressed.fullExt}`;
          const retryUpload = await client.storage
            .from('order-proofs')
            .upload(retryPath, compressed.fullBlob, {
              contentType,
              upsert: false,
            });
          if (retryUpload.error) {
            throw new Error(retryUpload.error.message);
          }
          uploadedPath = retryPath;
        } else {
          throw new Error(firstUpload.error.message);
        }
      }

      const { data, error } = await client.rpc('mark_order_shipped_atomic', {
        p_order_id: parsed.data.orderId,
        p_carrier: parsed.data.carrier,
        p_tracking_code: parsed.data.trackingCode,
        p_proof_path: uploadedPath,
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo registrar el envío.');
      return data as MarkOrderShippedResult;
    },
    onSuccess: () => {
      invalidateOrderQueries(queryClient);
    },
  });
}

export function useMarkShippingDeliveredMutation() {
  const queryClient = useQueryClient();

  return useMutation<MarkShippingDeliveredResult, Error, string>({
    mutationFn: async (orderId) => {
      const parsed = uuidSchema.safeParse(orderId);
      if (!parsed.success) throw new Error('Orden inválida.');

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('mark_shipping_delivered_atomic', {
        p_order_id: parsed.data,
      });
      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo marcar la entrega.');
      return data as MarkShippingDeliveredResult;
    },
    onSuccess: () => {
      invalidateOrderQueries(queryClient);
    },
  });
}

export function useConfirmDeliveryReleaseMutation() {
  const queryClient = useQueryClient();

  return useMutation<ReleaseOrderFundsResult, Error, string>({
    mutationFn: async (orderId) => {
      const parsed = uuidSchema.safeParse(orderId);
      if (!parsed.success) throw new Error('Orden inválida.');

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('confirm_delivery_and_release_atomic', {
        p_order_id: parsed.data,
      });
      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo confirmar la recepción.');
      return data as ReleaseOrderFundsResult;
    },
    onSuccess: () => {
      invalidateOrderQueries(queryClient);
    },
  });
}
