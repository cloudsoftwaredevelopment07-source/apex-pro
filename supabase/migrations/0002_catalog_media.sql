-- ============================================================================
-- APEX PRO — Migración 0002: Categorías, Productos, Medios y Bucket Dev
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.categories (
  id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9-]+$'),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  icon TEXT NOT NULL DEFAULT 'tag',
  sort_order SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.categories FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.categories TO anon, authenticated;

DROP POLICY IF EXISTS "categories_select_all" ON public.categories;
CREATE POLICY "categories_select_all"
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (true);

INSERT INTO public.categories (slug, name, icon, sort_order) VALUES
  ('tecnologia', 'Tecnología y Celulares', 'smartphone', 1),
  ('moda', 'Moda y Calzado', 'shirt', 2),
  ('hogar', 'Hogar y Muebles', 'sofa', 3),
  ('vehiculos', 'Autos y Motos', 'bike', 4),
  ('gaming', 'Videojuegos y Consolas', 'gamepad-2', 5),
  ('deportes', 'Deportes y Fitness', 'dumbbell', 6),
  ('belleza', 'Salud y Belleza', 'sparkles', 7),
  ('otros', 'Otros Artículos', 'package', 8)
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id SMALLINT NOT NULL REFERENCES public.categories(id),
  slug TEXT UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9-]+$' AND char_length(slug) BETWEEN 3 AND 140),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 10 AND 2500),
  brand TEXT NOT NULL DEFAULT '' CHECK (char_length(brand) <= 60),
  condition TEXT NOT NULL CHECK (condition IN ('new_tag', 'like_new', 'good', 'fair')),
  price_minor BIGINT NOT NULL CHECK (price_minor > 0),
  currency_code TEXT NOT NULL DEFAULT 'USD' CHECK (currency_code ~ '^[A-Z]{3}$'),
  stock_qty INT NOT NULL DEFAULT 1 CHECK (stock_qty >= 0),
  city TEXT NOT NULL DEFAULT '' CHECK (char_length(city) <= 80),
  delivery_mode TEXT NOT NULL DEFAULT 'both' CHECK (delivery_mode IN ('pickup', 'shipping', 'both')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'reserved', 'sold', 'archived', 'removed')),
  views_count INT NOT NULL DEFAULT 0 CHECK (views_count >= 0),
  likes_count INT NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_seller_id ON public.products(seller_id);
CREATE INDEX IF NOT EXISTS idx_products_category_status ON public.products(category_id, status);
CREATE INDEX IF NOT EXISTS idx_products_active_cursor ON public.products(created_at DESC, id DESC) WHERE status = 'active';

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.products FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.products TO anon, authenticated;
GRANT INSERT (
  seller_id, category_id, slug, title, description, brand,
  condition, price_minor, currency_code, stock_qty, city, delivery_mode, status
) ON TABLE public.products TO authenticated;
GRANT UPDATE (
  category_id, title, description, brand,
  condition, price_minor, currency_code, stock_qty, city, delivery_mode, status
) ON TABLE public.products TO authenticated;
GRANT DELETE ON TABLE public.products TO authenticated;

DROP POLICY IF EXISTS "products_select_visible" ON public.products;
CREATE POLICY "products_select_visible"
  ON public.products
  FOR SELECT
  TO anon, authenticated
  USING (
    status = 'active'
    OR (SELECT auth.uid()) = seller_id
    OR (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS "products_insert_own" ON public.products;
CREATE POLICY "products_insert_own"
  ON public.products
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = seller_id
    AND status IN ('draft', 'active')
  );

DROP POLICY IF EXISTS "products_update_own_not_removed" ON public.products;
CREATE POLICY "products_update_own_not_removed"
  ON public.products
  FOR UPDATE
  TO authenticated
  USING (
    (
      (SELECT auth.uid()) = seller_id
      AND status NOT IN ('removed', 'sold')
    )
    OR (SELECT private.is_admin())
  )
  WITH CHECK (
    (
      (SELECT auth.uid()) = seller_id
      AND status IN ('draft', 'active', 'archived')
    )
    OR (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS "products_delete_own_draft_or_admin" ON public.products;
CREATE POLICY "products_delete_own_draft_or_admin"
  ON public.products
  FOR DELETE
  TO authenticated
  USING (
    (
      (SELECT auth.uid()) = seller_id
      AND status IN ('draft', 'archived')
    )
    OR (SELECT private.is_admin())
  );

CREATE TABLE IF NOT EXISTS public.product_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  full_url TEXT NOT NULL,
  thumb_url TEXT,
  poster_url TEXT,
  storage_key TEXT NOT NULL,
  size_bytes INT CHECK (size_bytes IS NULL OR size_bytes > 0),
  duration_sec NUMERIC(4,1) CHECK (duration_sec IS NULL OR (duration_sec >= 1 AND duration_sec <= 30)),
  sort_order SMALLINT NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_media_product_sort ON public.product_media(product_id, sort_order);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_media_single_video
  ON public.product_media(product_id)
  WHERE media_type = 'video';

CREATE OR REPLACE FUNCTION private.enforce_product_media_limits()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$ DECLARE v_img_count INT; BEGIN IF NEW.media_type = 'image' THEN SELECT count(*) INTO v_img_count FROM public.product_media WHERE product_id = NEW.product_id AND media_type = 'image';      IF v_img_count >= 6 THEN RAISE EXCEPTION 'Máximo 6 imágenes permitidas por publicación.'; END IF; END IF; RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS trg_product_media_limits ON public.product_media;
CREATE TRIGGER trg_product_media_limits
  BEFORE INSERT ON public.product_media
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_product_media_limits();

ALTER TABLE public.product_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_media FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.product_media FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.product_media TO anon, authenticated;
GRANT INSERT (
  product_id, media_type, full_url, thumb_url, poster_url,
  storage_key, size_bytes, duration_sec, sort_order
) ON TABLE public.product_media TO authenticated;
GRANT UPDATE (sort_order) ON TABLE public.product_media TO authenticated;
GRANT DELETE ON TABLE public.product_media TO authenticated;

DROP POLICY IF EXISTS "product_media_select_via_product" ON public.product_media;
CREATE POLICY "product_media_select_via_product"
  ON public.product_media
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND (p.status = 'active' OR p.seller_id = (SELECT auth.uid()) OR (SELECT private.is_admin()))
    )
  );

DROP POLICY IF EXISTS "product_media_insert_own" ON public.product_media;
CREATE POLICY "product_media_insert_own"
  ON public.product_media
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND (
          (p.seller_id = (SELECT auth.uid()) AND p.status NOT IN ('removed', 'sold'))
          OR (SELECT private.is_admin())
        )
    )
  );

DROP POLICY IF EXISTS "product_media_update_own" ON public.product_media;
CREATE POLICY "product_media_update_own"
  ON public.product_media
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND (
          (p.seller_id = (SELECT auth.uid()) AND p.status NOT IN ('removed', 'sold'))
          OR (SELECT private.is_admin())
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND (
          (p.seller_id = (SELECT auth.uid()) AND p.status NOT IN ('removed', 'sold'))
          OR (SELECT private.is_admin())
        )
    )
  );

DROP POLICY IF EXISTS "product_media_delete_own" ON public.product_media;
CREATE POLICY "product_media_delete_own"
  ON public.product_media
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND (
          (p.seller_id = (SELECT auth.uid()) AND p.status NOT IN ('removed', 'sold'))
          OR (SELECT private.is_admin())
        )
    )
  );

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dev-public-media',
  'dev-public-media',
  true,
  6291456,
  ARRAY['image/webp', 'image/jpeg', 'image/png', 'video/mp4', 'video/webm']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "dev_media_public_read" ON storage.objects;
DROP POLICY IF EXISTS "dev_media_auth_upload_own_folder" ON storage.objects;
DROP POLICY IF EXISTS "dev_media_auth_delete_own_folder" ON storage.objects;

CREATE POLICY "dev_media_public_read"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'dev-public-media');

CREATE POLICY "dev_media_auth_upload_own_folder"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'dev-public-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "dev_media_auth_delete_own_folder"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'dev-public-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
