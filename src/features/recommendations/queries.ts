import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
} from '@tanstack/react-query';
import type {
  PersonalizedFeedRow,
  SimilarProductRow,
} from '../../lib/database.types';
import { getSupabaseClient, supabaseConfigStatus } from '../../lib/supabase';
import { getGuestCategoryWeights } from '../../lib/telemetry';

export const PERSONALIZED_FEED_PAGE_SIZE = 24;

export interface PersonalizedFeedParams {
  categorySlug?: string | null;
  userId?: string | null;
  enabled?: boolean;
}

export function usePersonalizedFeedInfiniteQuery({
  categorySlug = null,
  userId = null,
  enabled = true,
}: PersonalizedFeedParams) {
  return useInfiniteQuery<
    PersonalizedFeedRow[],
    Error,
    InfiniteData<PersonalizedFeedRow[], number>,
    readonly unknown[],
    number
  >({
    queryKey: [
      'personalized-feed',
      {
        cat: categorySlug ?? null,
        userId: userId ?? null,
      },
    ],
    initialPageParam: 0,
    enabled: enabled && supabaseConfigStatus.isConfigured,
    staleTime: 30_000,
    queryFn: async ({ pageParam }) => {
      const client = getSupabaseClient();
      const guestWeights = userId ? {} : getGuestCategoryWeights();
      const { data, error } = await client.rpc('get_personalized_feed', {
        p_session_category_weights: guestWeights,
        p_category_slug: categorySlug || null,
        p_offset: pageParam,
        p_limit: PERSONALIZED_FEED_PAGE_SIZE,
      });

      if (error) {
        throw new Error(error.message);
      }
      return (data ?? []) as PersonalizedFeedRow[];
    },
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < PERSONALIZED_FEED_PAGE_SIZE) return undefined;
      return allPages.reduce((acc, page) => acc + page.length, 0);
    },
  });
}

export function useSimilarProductsQuery(
  productId: string | undefined,
  limit = 6,
) {
  return useQuery<SimilarProductRow[]>({
    queryKey: ['similar-products', productId, limit],
    enabled: Boolean(productId) && supabaseConfigStatus.isConfigured,
    staleTime: 60_000,
    queryFn: async () => {
      if (!productId) return [];
      const client = getSupabaseClient();
      const { data, error } = await client.rpc('get_similar_products', {
        p_product_id: productId,
        p_limit: limit,
      });

      if (error) {
        throw new Error(error.message);
      }
      return (data ?? []) as SimilarProductRow[];
    },
  });
}
