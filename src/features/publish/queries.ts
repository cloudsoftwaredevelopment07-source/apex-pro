import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CategoryRow,
  DeliveryMode,
  ProductCondition,
  ProductMediaRow,
  ProductRow,
  ProductStatus,
} from '../../lib/database.types';
import { getSupabaseClient, supabaseConfigStatus } from '../../lib/supabase';
import { generateProductSlug } from './schemas';
import {
  deleteProductMediaAssets,
  uploadProductAsset,
} from './services/media.service';

export interface ActiveProductCardItem extends ProductRow {
  categories: Pick<CategoryRow, 'id' | 'slug' | 'name' | 'icon'> | null;
  profiles: {
    username: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
  product_media: ProductMediaRow[];
}

export interface SellerProductItem extends ProductRow {
  categories: Pick<CategoryRow, 'id' | 'slug' | 'name' | 'icon'> | null;
  product_media: ProductMediaRow[];
}

export interface NewMediaDraftItem {
  id: string;
  kind: 'new';
  media_type: 'image' | 'video';
  previewUrl: string;
  fullBlob: Blob;
  fullExt: string;
  thumbBlob?: Blob;
  thumbExt?: string;
  posterBlob?: Blob;
  posterExt?: string;
  durationSec?: number;
  sizeBytes: number;
  originalBytes?: number;
}

export interface ExistingMediaDraftItem {
  id: string;
  kind: 'existing';
  media_type: 'image' | 'video';
  previewUrl: string;
  row: ProductMediaRow;
  sizeBytes: number | null;
  durationSec: number | null;
}

export type MediaDraftItem = NewMediaDraftItem | ExistingMediaDraftItem;

const ACTIVE_PRODUCT_SELECT = `
  id, seller_id, category_id, slug, title, description, brand,
  condition, price_minor, currency_code, stock_qty, city, delivery_mode,
  status, views_count, likes_count, created_at, updated_at,
  categories ( id, slug, name, icon ),
  profiles!products_seller_id_fkey ( username, full_name, avatar_url ),
  product_media ( id, product_id, media_type, full_url, thumb_url, poster_url, storage_key, size_bytes, duration_sec, sort_order, created_at )
`;

const SELLER_PRODUCT_SELECT = `
  id, seller_id, category_id, slug, title, description, brand,
  condition, price_minor, currency_code, stock_qty, city, delivery_mode,
  status, views_count, likes_count, created_at, updated_at,
  categories ( id, slug, name, icon ),
  product_media ( id, product_id, media_type, full_url, thumb_url, poster_url, storage_key, size_bytes, duration_sec, sort_order, created_at )
`;

export function useCategoriesQuery() {
  return useQuery<CategoryRow[]>({
    queryKey: ['categories'],
    enabled: supabaseConfigStatus.isConfigured,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('categories')
        .select('id, slug, name, icon, sort_order, created_at')
        .order('sort_order', { ascending: true });

      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}

export function useActiveProductsQuery(categoryId: number | null) {
  return useQuery<ActiveProductCardItem[]>({
    queryKey: ['active-products', categoryId],
    enabled: supabaseConfigStatus.isConfigured,
    staleTime: 30_000,
    queryFn: async () => {
      const client = getSupabaseClient();
      let query = client
        .from('products')
        .select(ACTIVE_PRODUCT_SELECT)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(24);

      if (categoryId !== null) {
        query = query.eq('category_id', categoryId);
      }

      const { data, error } = await query;
      if (error) throw new Error(error.message);

      return ((data ?? []) as unknown as ActiveProductCardItem[]).map((item) => ({
        ...item,
        product_media: [...(item.product_media ?? [])].sort(
          (a, b) => a.sort_order - b.sort_order,
        ),
      }));
    },
  });
}

export function useMyProductsQuery(userId: string | undefined) {
  return useQuery<SellerProductItem[]>({
    queryKey: ['my-products', userId],
    enabled: Boolean(userId) && supabaseConfigStatus.isConfigured,
    queryFn: async () => {
      if (!userId) return [];
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('products')
        .select(SELLER_PRODUCT_SELECT)
        .eq('seller_id', userId)
        .order('updated_at', { ascending: false });

      if (error) throw new Error(error.message);

      return ((data ?? []) as unknown as SellerProductItem[]).map((item) => ({
        ...item,
        product_media: [...(item.product_media ?? [])].sort(
          (a, b) => a.sort_order - b.sort_order,
        ),
      }));
    },
  });
}

export function useProductForEditQuery(productId: string | undefined) {
  return useQuery<SellerProductItem | null>({
    queryKey: ['product-edit', productId],
    enabled: Boolean(productId) && supabaseConfigStatus.isConfigured,
    queryFn: async () => {
      if (!productId) return null;
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('products')
        .select(SELLER_PRODUCT_SELECT)
        .eq('id', productId)
        .maybeSingle();

      if (error) throw new Error(error.message);
      if (!data) return null;

      const typed = data as unknown as SellerProductItem;
      return {
        ...typed,
        product_media: [...(typed.product_media ?? [])].sort(
          (a, b) => a.sort_order - b.sort_order,
        ),
      };
    },
  });
}

export interface ProductPayloadFields {
  category_id: number;
  title: string;
  description: string;
  brand: string;
  condition: ProductCondition;
  price_minor: number;
  currency_code: string;
  stock_qty: number;
  city: string;
  delivery_mode: DeliveryMode;
}

async function uploadAndInsertNewMedia(params: {
  userId: string;
  productId: string;
  item: NewMediaDraftItem;
  sortOrder: number;
}): Promise<void> {
  const { userId, productId, item, sortOrder } = params;
  const client = getSupabaseClient();
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (item.media_type === 'image') {
    const fullAsset = await uploadProductAsset({
      userId,
      productId,
      blob: item.fullBlob,
      filename: `img-${stamp}-full.${item.fullExt}`,
      kind: 'image',
    });

    let thumbUrl: string | null = null;
    if (item.thumbBlob) {
      const thumbAsset = await uploadProductAsset({
        userId,
        productId,
        blob: item.thumbBlob,
        filename: `img-${stamp}-thumb.${item.thumbExt ?? item.fullExt}`,
        kind: 'image',
      });
      thumbUrl = thumbAsset.fullUrl;
    }

    const { error } = await client.from('product_media').insert({
      product_id: productId,
      media_type: 'image',
      full_url: fullAsset.fullUrl,
      thumb_url: thumbUrl ?? fullAsset.fullUrl,
      storage_key: fullAsset.storageKey,
      size_bytes: fullAsset.sizeBytes,
      sort_order: sortOrder,
    });
    if (error) throw new Error(error.message);
    return;
  }

  // Video upload + optional poster.webp
  const videoAsset = await uploadProductAsset({
    userId,
    productId,
    blob: item.fullBlob,
    filename: `vid-${stamp}.${item.fullExt}`,
    kind: 'video',
  });

  let posterUrl: string | null = null;
  if (item.posterBlob) {
    const posterAsset = await uploadProductAsset({
      userId,
      productId,
      blob: item.posterBlob,
      filename: `vid-${stamp}-poster.${item.posterExt ?? 'webp'}`,
      kind: 'image',
    });
    posterUrl = posterAsset.fullUrl;
  }

  const clampedDuration = item.durationSec
    ? Math.min(30, Math.max(1, Number(item.durationSec.toFixed(1))))
    : null;

  const { error } = await client.from('product_media').insert({
    product_id: productId,
    media_type: 'video',
    full_url: videoAsset.fullUrl,
    poster_url: posterUrl,
    thumb_url: posterUrl,
    storage_key: videoAsset.storageKey,
    size_bytes: videoAsset.sizeBytes,
    duration_sec: clampedDuration,
    sort_order: sortOrder,
  });
  if (error) throw new Error(error.message);
}

export interface CreateProductInput {
  userId: string;
  fields: ProductPayloadFields;
  media: NewMediaDraftItem[];
  targetStatus: 'draft' | 'active';
}

export function useCreateProductMutation() {
  const queryClient = useQueryClient();

  return useMutation<{ id: string; status: 'draft' | 'active' }, Error, CreateProductInput>({
    mutationFn: async ({ userId, fields, media, targetStatus }) => {
      const client = getSupabaseClient();
      const slug = generateProductSlug(fields.title);

      // Step 1: Insert product WITHOUT id (CLS forbids setting id) starting as draft
      // so uploads finish safely before activating the listing.
      const { data: created, error: insertError } = await client
        .from('products')
        .insert({
          seller_id: userId,
          category_id: fields.category_id,
          slug,
          title: fields.title,
          description: fields.description,
          brand: fields.brand,
          condition: fields.condition,
          price_minor: fields.price_minor,
          currency_code: fields.currency_code,
          stock_qty: fields.stock_qty,
          city: fields.city,
          delivery_mode: fields.delivery_mode,
          status: 'draft',
        })
        .select('id')
        .single();

      if (insertError || !created) {
        throw new Error(insertError?.message || 'No se pudo crear el borrador del producto.');
      }

      const productId = created.id;

      // Step 2: Upload and insert media items sequentially preserving sort_order
      for (let i = 0; i < media.length; i++) {
        await uploadAndInsertNewMedia({
          userId,
          productId,
          item: media[i],
          sortOrder: i,
        });
      }

      // Step 3: Activate product if requested
      if (targetStatus === 'active') {
        const { error: activateErr } = await client
          .from('products')
          .update({ status: 'active' })
          .eq('id', productId);

        if (activateErr) {
          throw new Error(
            `El producto se guardó como borrador, pero no pudo activarse: ${activateErr.message}`,
          );
        }
      }

      return { id: productId, status: targetStatus };
    },
    onSuccess: (_result, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['active-products'] });
      void queryClient.invalidateQueries({ queryKey: ['my-products', vars.userId] });
    },
  });
}

export interface UpdateProductInput {
  userId: string;
  productId: string;
  fields: ProductPayloadFields;
  targetStatus: 'draft' | 'active' | 'archived';
  media: MediaDraftItem[];
  removedMediaRows: ProductMediaRow[];
}

export function useUpdateProductMutation() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, UpdateProductInput>({
    mutationFn: async ({
      userId,
      productId,
      fields,
      targetStatus,
      media,
      removedMediaRows,
    }) => {
      const client = getSupabaseClient();

      // 1. Delete removed media rows and their storage objects first (important when replacing single video)
      if (removedMediaRows.length > 0) {
        const removedIds = removedMediaRows.map((r) => r.id);
        const { error: delMediaErr } = await client
          .from('product_media')
          .delete()
          .in('id', removedIds);
        if (delMediaErr) throw new Error(delMediaErr.message);

        await deleteProductMediaAssets(removedMediaRows);
      }

      // 2. Upload new media items & update sort_order on existing items
      for (let i = 0; i < media.length; i++) {
        const item = media[i];
        if (item.kind === 'new') {
          await uploadAndInsertNewMedia({
            userId,
            productId,
            item,
            sortOrder: i,
          });
        } else if (item.row.sort_order !== i) {
          const { error: sortErr } = await client
            .from('product_media')
            .update({ sort_order: i })
            .eq('id', item.row.id);
          if (sortErr) throw new Error(sortErr.message);
        }
      }

      // 3. Update ONLY CLS-granted columns on public.products
      const { error: updateErr } = await client
        .from('products')
        .update({
          category_id: fields.category_id,
          title: fields.title,
          description: fields.description,
          brand: fields.brand,
          condition: fields.condition,
          price_minor: fields.price_minor,
          currency_code: fields.currency_code,
          stock_qty: fields.stock_qty,
          city: fields.city,
          delivery_mode: fields.delivery_mode,
          status: targetStatus,
        })
        .eq('id', productId);

      if (updateErr) throw new Error(updateErr.message);
    },
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['active-products'] });
      void queryClient.invalidateQueries({ queryKey: ['my-products', vars.userId] });
      void queryClient.invalidateQueries({ queryKey: ['product-edit', vars.productId] });
    },
  });
}

export function useUpdateProductStatusMutation(userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<void, Error, { productId: string; status: Extract<ProductStatus, 'active' | 'archived' | 'draft'> }>({
    mutationFn: async ({ productId, status }) => {
      const client = getSupabaseClient();
      const { error } = await client
        .from('products')
        .update({ status })
        .eq('id', productId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['active-products'] });
      void queryClient.invalidateQueries({ queryKey: ['my-products', userId] });
    },
  });
}

export function useDeleteProductMutation(userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<void, Error, { productId: string; mediaRows: ProductMediaRow[] }>({
    mutationFn: async ({ productId, mediaRows }) => {
      const client = getSupabaseClient();

      // Best-effort storage cleanup for full, thumb, and poster files
      await deleteProductMediaAssets(mediaRows);

      const { error } = await client.from('products').delete().eq('id', productId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['active-products'] });
      void queryClient.invalidateQueries({ queryKey: ['my-products', userId] });
    },
  });
}
