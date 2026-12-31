import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import type {
  CategoryRow,
  DeliveryMode,
  PersonalizedFeedRow,
  ProductCondition,
  ProductMediaRow,
  ProductRow,
  ReelFeedRow,
  SearchProductRow,
  SimilarProductRow,
  VerifiedFlags,
} from '../../lib/database.types';
import { getSupabaseClient, supabaseConfigStatus } from '../../lib/supabase';
import { trackEvent } from '../../lib/telemetry';

export const SEARCH_PAGE_SIZE = 24;

export type SearchSort = 'recent' | 'relevance' | 'price_asc' | 'price_desc';

export interface SearchFilters {
  query?: string;
  categorySlug?: string | null;
  condition?: ProductCondition | null;
  deliveryMode?: Exclude<DeliveryMode, 'both'> | null;
  minPriceMinor?: number | null;
  maxPriceMinor?: number | null;
  sort?: SearchSort;
  enabled?: boolean;
}

type SearchCursorParam =
  | { mode: 'cursor'; createdAt: string; id: string }
  | { mode: 'offset'; offset: number }
  | null;

export function useSearchProductsInfiniteQuery(filters: SearchFilters) {
  const trimmedQuery = filters.query?.trim() ?? '';
  const sort: SearchSort = filters.sort ?? 'recent';
  const useCursorMode = sort === 'recent' && trimmedQuery.length === 0;
  const isEnabled = filters.enabled ?? true;

  return useInfiniteQuery<
    SearchProductRow[],
    Error,
    InfiniteData<SearchProductRow[], SearchCursorParam>,
    readonly unknown[],
    SearchCursorParam
  >({
    queryKey: [
      'search-products',
      {
        q: trimmedQuery,
        cat: filters.categorySlug ?? null,
        cond: filters.condition ?? null,
        delivery: filters.deliveryMode ?? null,
        min: filters.minPriceMinor ?? null,
        max: filters.maxPriceMinor ?? null,
        sort,
      },
    ],
    initialPageParam: null,
    enabled: isEnabled && supabaseConfigStatus.isConfigured,
    staleTime: 30_000,
    queryFn: async ({ pageParam }) => {
      const client = getSupabaseClient();
      const { data, error } = await client.rpc('search_products', {
        p_query: trimmedQuery || null,
        p_category_slug: filters.categorySlug || null,
        p_condition: filters.condition || null,
        p_delivery_mode: filters.deliveryMode || null,
        p_min_price_minor: filters.minPriceMinor ?? null,
        p_max_price_minor: filters.maxPriceMinor ?? null,
        p_sort: sort,
        p_cursor_created_at:
          pageParam?.mode === 'cursor' ? pageParam.createdAt : null,
        p_cursor_id: pageParam?.mode === 'cursor' ? pageParam.id : null,
        p_offset: pageParam?.mode === 'offset' ? pageParam.offset : 0,
        p_limit: SEARCH_PAGE_SIZE,
      });

      if (error) {
        throw new Error(error.message);
      }

      return data ?? [];
    },
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < SEARCH_PAGE_SIZE) return undefined;
      if (useCursorMode) {
        const last = lastPage[lastPage.length - 1];
        if (!last) return undefined;
        return { mode: 'cursor', createdAt: last.created_at, id: last.id };
      }
      const totalLoaded = allPages.reduce((acc, page) => acc + page.length, 0);
      return { mode: 'offset', offset: totalLoaded };
    },
  });
}

export interface ProductDetailRecord extends ProductRow {
  categories: Pick<CategoryRow, 'id' | 'slug' | 'name' | 'icon'> | null;
  profiles: {
    id: string;
    username: string;
    full_name: string;
    avatar_url: string | null;
    city: string;
    verified_flags: VerifiedFlags;
    rating_avg: number;
    rating_count: number;
    created_at: string;
  } | null;
  product_media: ProductMediaRow[];
}

const PRODUCT_DETAIL_SELECT = `
  id, seller_id, category_id, slug, title, description, brand,
  condition, price_minor, currency_code, stock_qty, city, delivery_mode,
  status, views_count, likes_count, title_normalized, search_vector,
  created_at, updated_at,
  categories ( id, slug, name, icon ),
  profiles!products_seller_id_fkey ( id, username, full_name, avatar_url, city, verified_flags, rating_avg, rating_count, created_at ),
  product_media ( id, product_id, media_type, full_url, thumb_url, poster_url, storage_key, size_bytes, duration_sec, sort_order, created_at )
`;

export function useProductBySlugQuery(slug: string | undefined) {
  return useQuery<ProductDetailRecord | null>({
    queryKey: ['product-detail', slug],
    enabled: Boolean(slug) && supabaseConfigStatus.isConfigured,
    staleTime: 30_000,
    queryFn: async () => {
      if (!slug) return null;
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('products')
        .select(PRODUCT_DETAIL_SELECT)
        .eq('slug', slug)
        .maybeSingle();

      if (error) {
        throw new Error(error.message);
      }
      if (!data) return null;

      const typed = data as unknown as ProductDetailRecord;
      return {
        ...typed,
        product_media: [...(typed.product_media ?? [])].sort(
          (a, b) => a.sort_order - b.sort_order,
        ),
      };
    },
  });
}

export function useProductLikesQuery(userId: string | undefined) {
  return useQuery<Set<string>>({
    queryKey: ['product-likes', userId],
    enabled: Boolean(userId) && supabaseConfigStatus.isConfigured,
    staleTime: 60_000,
    queryFn: async () => {
      if (!userId) return new Set<string>();
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('product_likes')
        .select('product_id')
        .eq('user_id', userId);

      if (error) {
        throw new Error(error.message);
      }
      return new Set((data ?? []).map((row) => row.product_id));
    },
  });
}

interface ToggleLikeInput {
  productId: string;
  isCurrentlyLiked: boolean;
  categorySlug?: string | null;
}

interface ToggleLikeContext {
  previousLikes?: Set<string>;
  previousSearches: [readonly unknown[], InfiniteData<SearchProductRow[]> | undefined][];
  previousPersonalized: [readonly unknown[], InfiniteData<PersonalizedFeedRow[]> | undefined][];
  previousSimilar: [readonly unknown[], SimilarProductRow[] | undefined][];
  previousReels: [readonly unknown[], InfiniteData<ReelFeedRow[]> | undefined][];
  previousDetails: [readonly unknown[], ProductDetailRecord | null | undefined][];
}

export function useToggleLikeMutation(userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<void, Error, ToggleLikeInput, ToggleLikeContext>({
    mutationFn: async ({ productId, isCurrentlyLiked }) => {
      if (!userId) {
        throw new Error('Debes iniciar sesión para guardar favoritos.');
      }
      const client = getSupabaseClient();

      if (isCurrentlyLiked) {
        const { error } = await client
          .from('product_likes')
          .delete()
          .eq('user_id', userId)
          .eq('product_id', productId);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await client
          .from('product_likes')
          .insert({ user_id: userId, product_id: productId });
        // Ignore duplicate insert race condition (23505)
        if (error && error.code !== '23505') {
          throw new Error(error.message);
        }
      }
    },
    onMutate: async ({ productId, isCurrentlyLiked }) => {
      const delta = isCurrentlyLiked ? -1 : 1;

      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['product-likes', userId] }),
        queryClient.cancelQueries({ queryKey: ['search-products'] }),
        queryClient.cancelQueries({ queryKey: ['personalized-feed'] }),
        queryClient.cancelQueries({ queryKey: ['similar-products'] }),
        queryClient.cancelQueries({ queryKey: ['reels-feed'] }),
        queryClient.cancelQueries({ queryKey: ['product-detail'] }),
      ]);

      const previousLikes = queryClient.getQueryData<Set<string>>([
        'product-likes',
        userId,
      ]);
      const previousSearches = queryClient.getQueriesData<
        InfiniteData<SearchProductRow[]>
      >({ queryKey: ['search-products'] });
      const previousPersonalized = queryClient.getQueriesData<
        InfiniteData<PersonalizedFeedRow[]>
      >({ queryKey: ['personalized-feed'] });
      const previousSimilar = queryClient.getQueriesData<SimilarProductRow[]>({
        queryKey: ['similar-products'],
      });
      const previousReels = queryClient.getQueriesData<InfiniteData<ReelFeedRow[]>>({
        queryKey: ['reels-feed'],
      });
      const previousDetails = queryClient.getQueriesData<ProductDetailRecord | null>({
        queryKey: ['product-detail'],
      });

      // Optimistic toggle on user's likes Set
      queryClient.setQueryData<Set<string>>(['product-likes', userId], (old) => {
        const next = new Set(old ?? []);
        if (isCurrentlyLiked) next.delete(productId);
        else next.add(productId);
        return next;
      });

      // Optimistic counter update on cached search results
      queryClient.setQueriesData<InfiniteData<SearchProductRow[]>>(
        { queryKey: ['search-products'] },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map((page) =>
              page.map((item) =>
                item.id === productId
                  ? { ...item, likes_count: Math.max(0, item.likes_count + delta) }
                  : item,
              ),
            ),
          };
        },
      );

      // Optimistic counter update on cached personalized feed
      queryClient.setQueriesData<InfiniteData<PersonalizedFeedRow[]>>(
        { queryKey: ['personalized-feed'] },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map((page) =>
              page.map((item) =>
                item.id === productId
                  ? { ...item, likes_count: Math.max(0, item.likes_count + delta) }
                  : item,
              ),
            ),
          };
        },
      );

      // Optimistic counter update on cached similar products
      queryClient.setQueriesData<SimilarProductRow[]>(
        { queryKey: ['similar-products'] },
        (old) => {
          if (!old) return old;
          return old.map((item) =>
            item.id === productId
              ? { ...item, likes_count: Math.max(0, item.likes_count + delta) }
              : item,
          );
        },
      );

      // Optimistic counter update on cached reels feed
      queryClient.setQueriesData<InfiniteData<ReelFeedRow[]>>(
        { queryKey: ['reels-feed'] },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map((page) =>
              page.map((item) =>
                item.id === productId
                  ? { ...item, likes_count: Math.max(0, item.likes_count + delta) }
                  : item,
              ),
            ),
          };
        },
      );

      // Optimistic counter update on cached product detail
      queryClient.setQueriesData<ProductDetailRecord | null>(
        { queryKey: ['product-detail'] },
        (old) => {
          if (!old || old.id !== productId) return old;
          return { ...old, likes_count: Math.max(0, old.likes_count + delta) };
        },
      );

      return {
        previousLikes,
        previousSearches,
        previousPersonalized,
        previousSimilar,
        previousReels,
        previousDetails,
      };
    },
    onSuccess: (_data, vars) => {
      if (!vars.isCurrentlyLiked) {
        trackEvent({
          productId: vars.productId,
          eventType: 'like',
          categorySlug: vars.categorySlug,
        });
      }
    },
    onError: (_err, _vars, ctx) => {
      if (!ctx) return;
      if (ctx.previousLikes !== undefined) {
        queryClient.setQueryData(['product-likes', userId], ctx.previousLikes);
      }
      for (const [key, data] of ctx.previousSearches) {
        queryClient.setQueryData(key, data);
      }
      for (const [key, data] of ctx.previousPersonalized) {
        queryClient.setQueryData(key, data);
      }
      for (const [key, data] of ctx.previousSimilar) {
        queryClient.setQueryData(key, data);
      }
      for (const [key, data] of ctx.previousReels) {
        queryClient.setQueryData(key, data);
      }
      for (const [key, data] of ctx.previousDetails) {
        queryClient.setQueryData(key, data);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['product-likes', userId] });
    },
  });
}
