import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AppRole,
  ProductCondition,
  ProductMediaRow,
  ProfileRow,
} from '../../lib/database.types';
import { getSupabaseClient, supabaseConfigStatus } from '../../lib/supabase';
import { PROFILE_SELECT_COLUMNS } from '../auth/AuthProvider';
import type { ProductCardItem } from '../catalog/ProductCard';
import type { ProfileUpdateInput } from './schemas';

export function useUpdateProfileMutation(userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<ProfileRow, Error, ProfileUpdateInput>({
    mutationFn: async (payload) => {
      if (!userId) {
        throw new Error('Debes iniciar sesión para editar tu perfil.');
      }
      const client = getSupabaseClient();
      // Only update CLS-allowed editable columns: username, full_name, bio, city
      const { data, error } = await client
        .from('profiles')
        .update({
          username: payload.username,
          full_name: payload.full_name,
          bio: payload.bio,
          city: payload.city,
        })
        .eq('id', userId)
        .select(PROFILE_SELECT_COLUMNS)
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new Error('Ese nombre de usuario ya está en uso. Elige otro.');
        }
        throw new Error(error.message);
      }

      return data;
    },
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData(['profile', userId], updatedProfile);
      void queryClient.invalidateQueries({ queryKey: ['public-profile'] });
    },
  });
}

export function usePublicProfileByUsernameQuery(username: string | undefined) {
  const normalized = username?.trim().toLowerCase() ?? '';
  return useQuery<ProfileRow | null>({
    queryKey: ['public-profile', normalized],
    enabled: normalized.length > 0 && supabaseConfigStatus.isConfigured,
    staleTime: 30_000,
    queryFn: async () => {
      if (!normalized) return null;
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('profiles')
        .select(PROFILE_SELECT_COLUMNS)
        .eq('username', normalized)
        .maybeSingle();

      if (error) throw new Error(error.message);
      return data ?? null;
    },
  });
}

interface RawSellerProduct {
  id: string;
  slug: string;
  title: string;
  price_minor: number;
  currency_code: string;
  condition: ProductCondition;
  city: string;
  likes_count: number;
  categories: { slug: string } | null;
  profiles: { username: string } | null;
  product_media: Pick<
    ProductMediaRow,
    'media_type' | 'thumb_url' | 'full_url' | 'sort_order'
  >[];
}

export function useSellerActiveProductsQuery(sellerId: string | undefined) {
  return useQuery<ProductCardItem[]>({
    queryKey: ['seller-active-products', sellerId],
    enabled: Boolean(sellerId) && supabaseConfigStatus.isConfigured,
    staleTime: 30_000,
    queryFn: async () => {
      if (!sellerId) return [];
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('products')
        .select(
          `
            id, slug, title, price_minor, currency_code, condition, city, likes_count,
            categories ( slug ),
            profiles!products_seller_id_fkey ( username ),
            product_media ( media_type, thumb_url, full_url, sort_order )
          `,
        )
        .eq('seller_id', sellerId)
        .eq('status', 'active')
        .order('created_at', { ascending: false });

      if (error) throw new Error(error.message);
      const rows = (data ?? []) as unknown as RawSellerProduct[];

      return rows.map((row) => {
        const sortedMedia = [...(row.product_media ?? [])].sort(
          (a, b) => a.sort_order - b.sort_order,
        );
        const coverImage =
          sortedMedia.find((m) => m.media_type === 'image') ?? sortedMedia[0] ?? null;
        const hasVideo = sortedMedia.some((m) => m.media_type === 'video');

        return {
          id: row.id,
          slug: row.slug,
          title: row.title,
          price_minor: row.price_minor,
          currency_code: row.currency_code,
          condition: row.condition,
          city: row.city,
          likes_count: row.likes_count,
          seller_username: row.profiles?.username ?? '',
          category_slug: row.categories?.slug ?? null,
          cover_thumb_url: coverImage?.thumb_url ?? null,
          cover_full_url: coverImage?.full_url ?? null,
          has_video: hasVideo,
        };
      });
    },
  });
}

export function getRoleBadgeInfo(role: AppRole | null | undefined): {
  label: string;
  className: string;
} {
  switch (role) {
    case 'admin':
      return {
        label: 'Administrador',
        className: 'border-apex-500/40 bg-apex-500/15 text-apex-400',
      };
    case 'moderator':
      return {
        label: 'Moderador',
        className: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
      };
    default:
      return {
        label: 'Usuario',
        className: 'border-border-strong bg-surface-muted text-text-secondary',
      };
  }
}
