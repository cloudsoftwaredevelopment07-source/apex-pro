import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type {
  CreateOrderReviewResult,
  ReviewerRole,
  ReviewRow,
} from '../../lib/database.types';
import { getSupabaseClient, supabaseConfigStatus } from '../../lib/supabase';

export interface ReviewProfileSummary {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
}

export interface ReviewWithParties extends ReviewRow {
  reviewer: ReviewProfileSummary | null;
  reviewee: ReviewProfileSummary | null;
}

export interface AuthoredReviewSummary {
  id: string;
  order_id: string;
  rating: number;
  comment: string;
  created_at: string;
}

export const createOrderReviewSchema = z.object({
  orderId: z.string().uuid('Identificador de orden inválido.'),
  rating: z
    .number()
    .int('La calificación debe ser un número entero.')
    .min(1, 'Selecciona entre 1 y 5 estrellas.')
    .max(5, 'Selecciona entre 1 y 5 estrellas.'),
  comment: z
    .string()
    .trim()
    .max(600, 'El comentario no puede superar 600 caracteres.'),
});

export type CreateOrderReviewInput = z.infer<typeof createOrderReviewSchema>;

export const REVIEWER_ROLE_LABELS: Record<ReviewerRole, string> = {
  buyer: 'Comprador verificado',
  seller: 'Vendedor verificado',
};

const REVIEWS_PUBLIC_SELECT = `
  id, order_id, reviewer_id, reviewee_id, reviewer_role, rating, comment, created_at,
  reviewer:profiles!reviews_reviewer_id_fkey ( id, username, full_name, avatar_url ),
  reviewee:profiles!reviews_reviewee_id_fkey ( id, username, full_name, avatar_url )
`;

export function useMyAuthoredReviewsQuery(userId: string | undefined) {
  return useQuery<Map<string, AuthoredReviewSummary>>({
    queryKey: ['my-authored-reviews', userId],
    enabled: Boolean(userId) && supabaseConfigStatus.isConfigured,
    staleTime: 30_000,
    queryFn: async () => {
      if (!userId) return new Map<string, AuthoredReviewSummary>();
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('reviews')
        .select('id, order_id, rating, comment, created_at')
        .eq('reviewer_id', userId);

      if (error) throw new Error(error.message);
      const map = new Map<string, AuthoredReviewSummary>();
      for (const row of data ?? []) {
        map.set(row.order_id, row);
      }
      return map;
    },
  });
}

export function useUserReceivedReviewsQuery(userId: string | undefined) {
  return useQuery<ReviewWithParties[]>({
    queryKey: ['user-received-reviews', userId],
    enabled: Boolean(userId) && supabaseConfigStatus.isConfigured,
    staleTime: 30_000,
    queryFn: async () => {
      if (!userId) return [];
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('reviews')
        .select(REVIEWS_PUBLIC_SELECT)
        .eq('reviewee_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as ReviewWithParties[];
    },
  });
}

export function useCreateOrderReviewMutation(currentUserId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<CreateOrderReviewResult, Error, CreateOrderReviewInput>({
    mutationFn: async (input) => {
      const parsed = createOrderReviewSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Datos de reseña inválidos.');
      }

      const client = getSupabaseClient();
      const { data, error } = await client.rpc('create_order_review_atomic', {
        p_order_id: parsed.data.orderId,
        p_rating: parsed.data.rating,
        p_comment: parsed.data.comment,
      });

      if (error) throw new Error(error.message);
      if (!data) throw new Error('No se recibió confirmación del servidor.');
      return data as CreateOrderReviewResult;
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({
        queryKey: ['my-authored-reviews', currentUserId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['user-received-reviews', result.reviewee_id],
      });
      void queryClient.invalidateQueries({ queryKey: ['public-profile'] });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['product-detail'] });
      void queryClient.invalidateQueries({ queryKey: ['personalized-feed'] });
    },
  });
}
