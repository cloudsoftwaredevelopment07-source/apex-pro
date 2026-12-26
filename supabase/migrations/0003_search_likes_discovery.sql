-- ============================================================================
-- APEX PRO — Migración 0003: Fix RLS Anon, Búsqueda ES, Likes y Feed Reels
-- ============================================================================

DROP POLICY IF EXISTS "products_select_visible" ON public.products;
DROP POLICY IF EXISTS "products_select_anon" ON public.products;
DROP POLICY IF EXISTS "products_select_authenticated" ON public.products;

CREATE POLICY "products_select_anon"
  ON public.products
  FOR SELECT
  TO anon
  USING (status = 'active');

CREATE POLICY "products_select_authenticated"
  ON public.products
  FOR SELECT
  TO authenticated
  USING (
    status = 'active'
    OR (SELECT auth.uid()) = seller_id
    OR (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS "product_media_select_via_product" ON public.product_media;
DROP POLICY IF EXISTS "product_media_select_anon" ON public.product_media;
DROP POLICY IF EXISTS "product_media_select_authenticated" ON public.product_media;

CREATE POLICY "product_media_select_anon"
  ON public.product_media
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND p.status = 'active'
    )
  );

CREATE POLICY "product_media_select_authenticated"
  ON public.product_media
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND (
          p.status = 'active'
          OR p.seller_id = (SELECT auth.uid())
          OR (SELECT private.is_admin())
        )
    )
  );

CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
GRANT USAGE ON SCHEMA extensions TO anon, authenticated;

DO $$ BEGIN IF NOT EXISTS ( SELECT 1 FROM pg_ts_config WHERE cfgname = 'es_sin_tildes' ) THEN CREATE TEXT SEARCH CONFIGURATION public.es_sin_tildes (COPY = pg_catalog.spanish); ALTER TEXT SEARCH CONFIGURATION public.es_sin_tildes ALTER MAPPING FOR hword, hword_part, word WITH extensions.unaccent, pg_catalog.spanish_stem; END IF; END $$;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS title_normalized TEXT NOT NULL DEFAULT '';

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS search_vector TSVECTOR;

CREATE OR REPLACE FUNCTION private.products_sync_search()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$ BEGIN NEW.title_normalized := extensions.unaccent(lower(pg_catalog.coalesce(NEW.title, ''))); NEW.search_vector := pg_catalog.setweight( pg_catalog.to_tsvector('public.es_sin_tildes'::regconfig, pg_catalog.coalesce(NEW.title, '')), 'A' ) || pg_catalog.setweight( pg_catalog.to_tsvector( 'public.es_sin_tildes'::regconfig, pg_catalog.coalesce(NEW.brand, '') || ' ' || pg_catalog.coalesce(NEW.city, '') ), 'B' ) || pg_catalog.setweight( pg_catalog.to_tsvector('public.es_sin_tildes'::regconfig, pg_catalog.coalesce(NEW.description, '')), 'C' ); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS trg_products_sync_search ON public.products;
CREATE TRIGGER trg_products_sync_search
  BEFORE INSERT OR UPDATE OF title, description, brand, city
  ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION private.products_sync_search();

UPDATE public.products
SET
  title_normalized = extensions.unaccent(lower(coalesce(title, ''))),
  search_vector =
    setweight(to_tsvector('public.es_sin_tildes'::regconfig, coalesce(title, '')), 'A') ||
    setweight(to_tsvector('public.es_sin_tildes'::regconfig, coalesce(brand, '') || ' ' || coalesce(city, '')), 'B') ||
    setweight(to_tsvector('public.es_sin_tildes'::regconfig, coalesce(description, '')), 'C');

CREATE INDEX IF NOT EXISTS idx_products_search_vector
  ON public.products USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_products_title_trgm
  ON public.products USING GIN (title_normalized extensions.gin_trgm_ops);

CREATE TABLE IF NOT EXISTS public.product_likes (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_product_likes_product_id
  ON public.product_likes(product_id);

CREATE OR REPLACE FUNCTION private.sync_product_likes_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$ BEGIN IF TG_OP = 'INSERT' THEN UPDATE public.products SET likes_count = likes_count + 1 WHERE id = NEW.product_id; RETURN NEW; ELSIF TG_OP = 'DELETE' THEN UPDATE public.products SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = OLD.product_id; RETURN OLD; END IF; RETURN NULL; END; $$;

DROP TRIGGER IF EXISTS trg_product_likes_count ON public.product_likes;
CREATE TRIGGER trg_product_likes_count
  AFTER INSERT OR DELETE ON public.product_likes
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_product_likes_count();

ALTER TABLE public.product_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_likes FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.product_likes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.product_likes TO authenticated;

DROP POLICY IF EXISTS "product_likes_select_own" ON public.product_likes;
CREATE POLICY "product_likes_select_own"
  ON public.product_likes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "product_likes_insert_own" ON public.product_likes;
CREATE POLICY "product_likes_insert_own"
  ON public.product_likes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND p.status = 'active'
    )
  );

DROP POLICY IF EXISTS "product_likes_delete_own" ON public.product_likes;
CREATE POLICY "product_likes_delete_own"
  ON public.product_likes
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.search_products(
  p_query TEXT DEFAULT NULL,
  p_category_slug TEXT DEFAULT NULL,
  p_condition TEXT DEFAULT NULL,
  p_delivery_mode TEXT DEFAULT NULL,
  p_min_price_minor BIGINT DEFAULT NULL,
  p_max_price_minor BIGINT DEFAULT NULL,
  p_sort TEXT DEFAULT 'recent',
  p_cursor_created_at TIMESTAMPTZ DEFAULT NULL,
  p_cursor_id UUID DEFAULT NULL,
  p_offset INT DEFAULT 0,
  p_limit INT DEFAULT 24
)
RETURNS TABLE (
  id UUID,
  slug TEXT,
  title TEXT,
  price_minor BIGINT,
  currency_code TEXT,
  condition TEXT,
  city TEXT,
  delivery_mode TEXT,
  likes_count INT,
  views_count INT,
  created_at TIMESTAMPTZ,
  seller_id UUID,
  seller_username TEXT,
  seller_avatar_url TEXT,
  category_slug TEXT,
  category_name TEXT,
  cover_thumb_url TEXT,
  cover_full_url TEXT,
  has_video BOOLEAN,
  relevance REAL
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = 'public, extensions, pg_catalog'
AS $$ WITH q AS ( SELECT NULLIF(trim(COALESCE(p_query, '')), '') AS raw_q, extensions.unaccent(lower(NULLIF(trim(COALESCE(p_query, '')), ''))) AS norm_q ), scored AS ( SELECT p.id, p.slug, p.title, p.price_minor, p.currency_code, p.condition, p.city, p.delivery_mode, p.likes_count, p.views_count, p.created_at, p.seller_id, pr.username AS seller_username, pr.avatar_url AS seller_avatar_url, c.slug AS category_slug, c.name AS category_name, m_cover.thumb_url AS cover_thumb_url, m_cover.full_url AS cover_full_url, EXISTS ( SELECT 1 FROM public.product_media mv WHERE mv.product_id = p.id AND mv.media_type = 'video' ) AS has_video, CASE WHEN q.raw_q IS NULL THEN 1.0::REAL ELSE ( COALESCE(ts_rank_cd(p.search_vector, websearch_to_tsquery('public.es_sin_tildes'::regconfig, q.raw_q)), 0) * 0.70 + COALESCE(extensions.similarity(p.title_normalized, q.norm_q), 0) * 0.30 )::REAL END AS relevance FROM public.products p CROSS JOIN q JOIN public.profiles pr ON pr.id = p.seller_id JOIN public.categories c ON c.id = p.category_id LEFT JOIN LATERAL ( SELECT pm.thumb_url, pm.full_url FROM public.product_media pm WHERE pm.product_id = p.id ORDER BY (pm.media_type = 'image') DESC, pm.sort_order ASC LIMIT 1 ) m_cover ON true WHERE p.status = 'active' AND (p_category_slug IS NULL OR c.slug = p_category_slug) AND (p_condition IS NULL OR p.condition = p_condition) AND ( p_delivery_mode IS NULL OR p.delivery_mode = p_delivery_mode OR p.delivery_mode = 'both' ) AND (p_min_price_minor IS NULL OR p.price_minor >= p_min_price_minor) AND (p_max_price_minor IS NULL OR p.price_minor <= p_max_price_minor) AND ( q.raw_q IS NULL OR p.search_vector @@ websearch_to_tsquery('public.es_sin_tildes'::regconfig, q.raw_q) OR extensions.similarity(p.title_normalized, q.norm_q) > 0.20 ) AND ( p_sort <> 'recent' OR q.raw_q IS NOT NULL OR p_cursor_created_at IS NULL OR p_cursor_id IS NULL OR (p.created_at, p.id) < (p_cursor_created_at, p_cursor_id) ) ) SELECT * FROM scored ORDER BY CASE WHEN (p_sort = 'relevance' OR (p_query IS NOT NULL AND trim(p_query) <> '' AND p_sort = 'recent')) THEN relevance END DESC NULLS LAST, CASE WHEN p_sort = 'price_asc' THEN price_minor END ASC NULLS LAST, CASE WHEN p_sort = 'price_desc' THEN price_minor END DESC NULLS LAST, created_at DESC, id DESC OFFSET CASE WHEN p_sort = 'recent' AND (p_query IS NULL OR trim(p_query) = '') THEN 0 ELSE GREATEST(COALESCE(p_offset, 0), 0) END LIMIT LEAST(GREATEST(COALESCE(p_limit, 24), 1), 48); $$;

REVOKE ALL ON FUNCTION public.search_products FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_products TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_reels_feed(
  p_only_videos BOOLEAN DEFAULT false,
  p_cursor_created_at TIMESTAMPTZ DEFAULT NULL,
  p_cursor_id UUID DEFAULT NULL,
  p_limit INT DEFAULT 12
)
RETURNS TABLE (
  id UUID,
  slug TEXT,
  title TEXT,
  description TEXT,
  price_minor BIGINT,
  currency_code TEXT,
  condition TEXT,
  city TEXT,
  delivery_mode TEXT,
  likes_count INT,
  created_at TIMESTAMPTZ,
  seller_id UUID,
  seller_username TEXT,
  seller_avatar_url TEXT,
  category_slug TEXT,
  category_name TEXT,
  video_url TEXT,
  poster_url TEXT,
  video_duration_sec NUMERIC,
  cover_full_url TEXT,
  cover_thumb_url TEXT,
  media_count INT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = 'public, pg_catalog'
AS $$ SELECT p.id, p.slug, p.title, p.description, p.price_minor, p.currency_code, p.condition, p.city, p.delivery_mode, p.likes_count, p.created_at, p.seller_id, pr.username AS seller_username, pr.avatar_url AS seller_avatar_url, c.slug AS category_slug, c.name AS category_name, mv.full_url AS video_url, COALESCE(mv.poster_url, mi.full_url) AS poster_url, mv.duration_sec AS video_duration_sec, mi.full_url AS cover_full_url, mi.thumb_url AS cover_thumb_url, (SELECT count(*)::INT FROM public.product_media pm WHERE pm.product_id = p.id) AS media_count FROM public.products p JOIN public.profiles pr ON pr.id = p.seller_id JOIN public.categories c ON c.id = p.category_id LEFT JOIN LATERAL ( SELECT pm.full_url, pm.poster_url, pm.duration_sec FROM public.product_media pm WHERE pm.product_id = p.id AND pm.media_type = 'video' LIMIT 1 ) mv ON true LEFT JOIN LATERAL ( SELECT pm.full_url, pm.thumb_url FROM public.product_media pm WHERE pm.product_id = p.id AND pm.media_type = 'image' ORDER BY pm.sort_order ASC LIMIT 1 ) mi ON true WHERE p.status = 'active' AND (NOT COALESCE(p_only_videos, false) OR mv.full_url IS NOT NULL) AND (mv.full_url IS NOT NULL OR mi.full_url IS NOT NULL) AND ( p_cursor_created_at IS NULL OR p_cursor_id IS NULL OR (p.created_at, p.id) < (p_cursor_created_at, p_cursor_id) ) ORDER BY p.created_at DESC, p.id DESC LIMIT LEAST(GREATEST(COALESCE(p_limit, 12), 1), 24); $$;

REVOKE ALL ON FUNCTION public.get_reels_feed FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_reels_feed TO anon, authenticated;
