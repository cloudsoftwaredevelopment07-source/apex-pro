import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';
import type { ReelFeedRow } from '../../lib/database.types';
import { getSupabaseClient, supabaseConfigStatus } from '../../lib/supabase';

export const REELS_PAGE_SIZE = 12;

type ReelsCursor = { createdAt: string; id: string } | null;

export function useReelsFeedInfiniteQuery(onlyVideos: boolean) {
  return useInfiniteQuery<
    ReelFeedRow[],
    Error,
    InfiniteData<ReelFeedRow[], ReelsCursor>,
    readonly unknown[],
    ReelsCursor
  >({
    queryKey: ['reels-feed', { onlyVideos }],
    initialPageParam: null,
    enabled: supabaseConfigStatus.isConfigured,
    staleTime: 30_000,
    queryFn: async ({ pageParam }) => {
      const client = getSupabaseClient();
      const { data, error } = await client.rpc('get_reels_feed', {
        p_only_videos: onlyVideos,
        p_cursor_created_at: pageParam?.createdAt ?? null,
        p_cursor_id: pageParam?.id ?? null,
        p_limit: REELS_PAGE_SIZE,
      });

      if (error) {
        throw new Error(error.message);
      }
      return data ?? [];
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.length < REELS_PAGE_SIZE) return undefined;
      const last = lastPage[lastPage.length - 1];
      if (!last) return undefined;
      return { createdAt: last.created_at, id: last.id };
    },
  });
}
