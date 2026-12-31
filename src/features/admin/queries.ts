import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type {
  AdminAuditLogRow,
  AdminDashboardSnapshot,
  AdminModerateProductResult,
  AdminResolveDisputeResult,
  AdminUpdateUserGovernanceResult,
  AppRole,
  ChatMessageRow,
  DisputeResolution,
  OrderItemRow,
  OrderRow,
  ProductCondition,
  ProductMediaRow,
  ProductStatus,
  ProfileRow,
  UserRoleRow,
  VerifiedFlags,
} from '../../lib/database.types';
import { getSupabaseClient, supabaseConfigStatus } from '../../lib/supabase';
import { PROFILE_SELECT_COLUMNS } from '../auth/AuthProvider';
import {
  DISPUTE_PARTIES_SELECT,
  type DisputeWithParties,
} from '../disputes/queries';

export interface AdminDisputeOrderRecord extends OrderRow {
  order_items: OrderItemRow[];
}

export interface AdminDisputeRecord extends DisputeWithParties {
  order: AdminDisputeOrderRecord | null;
}

export interface AdminChatMessageWithSender extends ChatMessageRow {
  sender: {
    id: string;
    username: string;
    full_name: string;
  } | null;
}

export interface AdminProductRecord {
  id: string;
  seller_id: string;
  slug: string;
  title: string;
  price_minor: number;
  currency_code: string;
  condition: ProductCondition;
  stock_qty: number;
  city: string;
  status: ProductStatus;
  views_count: number;
  likes_count: number;
  created_at: string;
  categories: { id: number; slug: string; name: string } | null;
  seller: { id: string; username: string; full_name: string } | null;
  product_media: Pick<
    ProductMediaRow,
    'media_type' | 'thumb_url' | 'full_url' | 'sort_order'
  >[];
}

export interface AdminUserGovernanceRecord extends ProfileRow {
  role: AppRole;
}

export interface AdminAuditLogWithAdmin extends AdminAuditLogRow {
  admin: { id: string; username: string; full_name: string } | null;
}

export const resolveDisputeSchema = z.object({
  disputeId: z.string().uuid('Disputa inválida.'),
  resolution: z.enum(['release_to_seller', 'refund_buyer', 'partial_refund']),
  resolutionNotes: z
    .string()
    .trim()
    .min(8, 'Redacta una justificación de al menos 8 caracteres.')
    .max(2000, 'Máximo 2000 caracteres.'),
  refundMinor: z.number().int().positive().nullable().optional(),
});

export const moderateProductSchema = z.object({
  productId: z.string().uuid('Producto inválido.'),
  newStatus: z.enum(['active', 'archived', 'removed']),
  reason: z
    .string()
    .trim()
    .min(5, 'Indica un motivo de al menos 5 caracteres.')
    .max(1000, 'Máximo 1000 caracteres.'),
});

export const updateUserGovernanceSchema = z.object({
  targetUserId: z.string().uuid('Usuario inválido.'),
  role: z.enum(['user', 'moderator', 'admin']).nullable().optional(),
  verifiedFlags: z
    .object({
      email: z.boolean().optional(),
      phone: z.boolean().optional(),
      identity: z.boolean().optional(),
    })
    .nullable()
    .optional(),
  isSuspended: z.boolean().nullable().optional(),
  reason: z
    .string()
    .trim()
    .min(5, 'Indica un motivo para auditoría (mín. 5 caracteres).')
    .max(1000, 'Máximo 1000 caracteres.'),
});

export function useAdminOpenDisputesCountQuery(enabled: boolean) {
  return useQuery<number>({
    queryKey: ['admin-open-disputes-count'],
    enabled: enabled && supabaseConfigStatus.isConfigured,
    staleTime: 20_000,
    queryFn: async () => {
      const client = getSupabaseClient();
      const { count, error } = await client
        .from('disputes')
        .select('id', { count: 'exact', head: true })
        .in('status', ['open', 'under_review']);

      if (error) throw new Error(error.message);
      return count ?? 0;
    },
  });
}

export function useAdminDashboardSnapshotQuery(enabled: boolean) {
  return useQuery<AdminDashboardSnapshot>({
    queryKey: ['admin-dashboard-snapshot'],
    enabled: enabled && supabaseConfigStatus.isConfigured,
    staleTime: 15_000,
    queryFn: async () => {
      const client = getSupabaseClient();
      const { data, error } = await client.rpc('admin_get_dashboard_snapshot');
      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se recibió el snapshot operativo.');
      return data as AdminDashboardSnapshot;
    },
  });
}

const ADMIN_DISPUTES_SELECT = `
  ${DISPUTE_PARTIES_SELECT},
  order:orders!disputes_order_id_fkey (
    id, order_number, checkout_group_id, buyer_id, seller_id,
    subtotal_minor, buyer_fee_minor, seller_fee_minor,
    total_buyer_minor, seller_net_minor, currency_code,
    delivery_mode, status, pickup_code_hash,
    pickup_pin_attempts, pickup_pin_locked_until,
    shipping_carrier, shipping_tracking_code, shipping_proof_path,
    shipped_at, delivered_at, auto_release_at, released_at,
    created_at, updated_at,
    order_items ( id, order_id, product_id, quantity, unit_price_minor, line_total_minor, product_snapshot, created_at )
  )
`;

export type AdminDisputesFilter = 'open' | 'resolved' | 'all';

export function useAdminDisputesQuery(
  filter: AdminDisputesFilter,
  enabled: boolean,
) {
  return useQuery<AdminDisputeRecord[]>({
    queryKey: ['admin-disputes', filter],
    enabled: enabled && supabaseConfigStatus.isConfigured,
    staleTime: 10_000,
    queryFn: async () => {
      const client = getSupabaseClient();
      let query = client.from('disputes').select(ADMIN_DISPUTES_SELECT);

      if (filter === 'open') {
        query = query
          .in('status', ['open', 'under_review'])
          .order('sla_due_at', { ascending: true });
      } else if (filter === 'resolved') {
        query = query
          .eq('status', 'resolved')
          .order('resolved_at', { ascending: false });
      } else {
        query = query.order('created_at', { ascending: false });
      }

      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as AdminDisputeRecord[];
    },
  });
}

export function useAdminOrderChatMessagesQuery(
  order: AdminDisputeOrderRecord | null,
  enabled: boolean,
) {
  const orderId = order?.id;
  const buyerId = order?.buyer_id;
  const sellerId = order?.seller_id;
  const productIds = (order?.order_items ?? []).map((item) => item.product_id);

  return useQuery<{ chatIds: string[]; messages: AdminChatMessageWithSender[] }>({
    queryKey: ['admin-order-chat', orderId],
    enabled: Boolean(orderId) && enabled && supabaseConfigStatus.isConfigured,
    staleTime: 10_000,
    queryFn: async () => {
      if (!orderId || !buyerId || !sellerId) {
        return { chatIds: [], messages: [] };
      }

      const client = getSupabaseClient();
      const chatIdSet = new Set<string>();

      const directRes = await client
        .from('chats')
        .select('id')
        .eq('order_id', orderId);
      if (directRes.error) throw new Error(directRes.error.message);
      for (const row of directRes.data ?? []) {
        chatIdSet.add(row.id);
      }

      if (productIds.length > 0) {
        const pairRes = await client
          .from('chats')
          .select('id')
          .eq('buyer_id', buyerId)
          .eq('seller_id', sellerId)
          .in('product_id', productIds);
        if (pairRes.error) throw new Error(pairRes.error.message);
        for (const row of pairRes.data ?? []) {
          chatIdSet.add(row.id);
        }
      }

      const chatIds = Array.from(chatIdSet);
      if (chatIds.length === 0) {
        return { chatIds: [], messages: [] };
      }

      const { data, error } = await client
        .from('messages')
        .select(
          `
            id, chat_id, seq, sender_id, client_msg_id, message_type,
            body, payload, flagged_risk, created_at,
            sender:profiles!messages_sender_id_fkey ( id, username, full_name )
          `,
        )
        .in('chat_id', chatIds)
        .order('created_at', { ascending: true })
        .order('seq', { ascending: true })
        .limit(200);

      if (error) throw new Error(error.message);
      return {
        chatIds,
        messages: (data ?? []) as unknown as AdminChatMessageWithSender[],
      };
    },
  });
}

export function useAdminResolveDisputeMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    AdminResolveDisputeResult,
    Error,
    {
      disputeId: string;
      resolution: DisputeResolution;
      resolutionNotes: string;
      refundMinor?: number | null;
    }
  >({
    mutationFn: async (input) => {
      const parsed = resolveDisputeSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Datos de resolución inválidos.');
      }

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('admin_resolve_dispute_atomic', {
        p_dispute_id: parsed.data.disputeId,
        p_resolution: parsed.data.resolution,
        p_resolution_notes: parsed.data.resolutionNotes,
        p_refund_minor:
          parsed.data.resolution === 'partial_refund'
            ? (parsed.data.refundMinor ?? null)
            : null,
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se recibió confirmación del fallo.');
      return data as AdminResolveDisputeResult;
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-disputes'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-open-disputes-count'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-snapshot'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      void queryClient.invalidateQueries({
        queryKey: ['order-ledger-audit', result.order_id],
      });
      void queryClient.invalidateQueries({ queryKey: ['my-disputes'] });
      void queryClient.invalidateQueries({ queryKey: ['my-purchases'] });
      void queryClient.invalidateQueries({ queryKey: ['my-sales'] });
      void queryClient.invalidateQueries({ queryKey: ['seller-ledger-summary'] });
    },
  });
}

export function useAdminProductsQuery(enabled: boolean) {
  return useQuery<AdminProductRecord[]>({
    queryKey: ['admin-products'],
    enabled: enabled && supabaseConfigStatus.isConfigured,
    staleTime: 15_000,
    queryFn: async () => {
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('products')
        .select(
          `
            id, seller_id, slug, title, price_minor, currency_code,
            condition, stock_qty, city, status, views_count, likes_count, created_at,
            categories ( id, slug, name ),
            seller:profiles!products_seller_id_fkey ( id, username, full_name ),
            product_media ( media_type, thumb_url, full_url, sort_order )
          `,
        )
        .order('created_at', { ascending: false })
        .limit(150);

      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as AdminProductRecord[];
    },
  });
}

export function useAdminModerateProductMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    AdminModerateProductResult,
    Error,
    {
      productId: string;
      newStatus: 'active' | 'archived' | 'removed';
      reason: string;
    }
  >({
    mutationFn: async (input) => {
      const parsed = moderateProductSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Motivo inválido.');
      }

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('admin_moderate_product_atomic', {
        p_product_id: parsed.data.productId,
        p_new_status: parsed.data.newStatus,
        p_reason: parsed.data.reason,
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo moderar la publicación.');
      return data as AdminModerateProductResult;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-snapshot'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      void queryClient.invalidateQueries({ queryKey: ['search-products'] });
      void queryClient.invalidateQueries({ queryKey: ['personalized-feed'] });
    },
  });
}

export function useAdminUsersQuery(enabled: boolean) {
  return useQuery<AdminUserGovernanceRecord[]>({
    queryKey: ['admin-users'],
    enabled: enabled && supabaseConfigStatus.isConfigured,
    staleTime: 15_000,
    queryFn: async () => {
      const client = getSupabaseClient();
      // profiles and user_roles share auth.users.id without a direct FK between them
      const [profilesRes, rolesRes] = await Promise.all([
        client
          .from('profiles')
          .select(PROFILE_SELECT_COLUMNS)
          .order('created_at', { ascending: false })
          .limit(200),
        client.from('user_roles').select('user_id, role, created_at'),
      ]);

      if (profilesRes.error) throw new Error(profilesRes.error.message);
      if (rolesRes.error) throw new Error(rolesRes.error.message);

      const roleMap = new Map<string, AppRole>();
      for (const r of (rolesRes.data ?? []) as UserRoleRow[]) {
        roleMap.set(r.user_id, r.role);
      }

      return ((profilesRes.data ?? []) as ProfileRow[]).map((p) => ({
        ...p,
        role: roleMap.get(p.id) ?? 'user',
      }));
    },
  });
}

export function useAdminUpdateUserGovernanceMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    AdminUpdateUserGovernanceResult,
    Error,
    {
      targetUserId: string;
      role?: AppRole | null;
      verifiedFlags?: VerifiedFlags | null;
      isSuspended?: boolean | null;
      reason: string;
    }
  >({
    mutationFn: async (input) => {
      const parsed = updateUserGovernanceSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Datos inválidos.');
      }

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('admin_update_user_governance_atomic', {
        p_target_user_id: parsed.data.targetUserId,
        p_role: parsed.data.role ?? null,
        p_verified_flags: parsed.data.verifiedFlags ?? null,
        p_is_suspended: parsed.data.isSuspended ?? null,
        p_reason: parsed.data.reason,
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se pudo actualizar la gobernanza.');
      return data as AdminUpdateUserGovernanceResult;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-snapshot'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['public-profile'] });
      void queryClient.invalidateQueries({ queryKey: ['user-role'] });
    },
  });
}

export function useAdminAuditLogsQuery(enabled: boolean) {
  return useQuery<AdminAuditLogWithAdmin[]>({
    queryKey: ['admin-audit-logs'],
    enabled: enabled && supabaseConfigStatus.isConfigured,
    staleTime: 10_000,
    queryFn: async () => {
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('admin_audit_logs')
        .select(
          `
            id, admin_id, action, target_type, target_id, reason, metadata, created_at,
            admin:profiles!admin_audit_logs_admin_id_fkey ( id, username, full_name )
          `,
        )
        .order('created_at', { ascending: false })
        .limit(150);

      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as AdminAuditLogWithAdmin[];
    },
  });
}
