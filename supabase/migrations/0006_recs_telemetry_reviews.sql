-- ============================================================================
-- APEX PRO — Migración 0006: Reseñas Verificadas, Telemetría por Lotes,
--            Compactación Nocturna pg_cron y Recomendaciones Híbridas
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS rating_avg NUMERIC(3,2) NOT NULL DEFAULT 0.00
    CHECK (rating_avg >= 0 AND rating_avg <= 5),
  ADD COLUMN IF NOT EXISTS rating_count INT NOT NULL DEFAULT 0
    CHECK (rating_count >= 0);

GRANT SELECT (rating_avg, rating_count) ON TABLE public.profiles TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewer_role TEXT NOT NULL CHECK (reviewer_role IN ('buyer', 'seller')),
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '' CHECK (char_length(comment) <= 600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT reviews_distinct_users CHECK (reviewer_id <> reviewee_id),
  CONSTRAINT reviews_unique_order_reviewer UNIQUE (order_id, reviewer_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_reviewee_created
  ON public.reviews(reviewee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_order_id
  ON public.reviews(order_id);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.reviews TO anon, authenticated;

DROP POLICY IF EXISTS "reviews_select_public" ON public.reviews;
CREATE POLICY "reviews_select_public"
  ON public.reviews
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE OR REPLACE FUNCTION public.create_order_review_atomic(
  p_order_id UUID,
  p_rating SMALLINT,
  p_comment TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_order public.orders%ROWTYPE;
  v_reviewer_role TEXT;
  v_reviewee_id UUID;
  v_clean_comment TEXT;
  v_review_id UUID;
  v_avg NUMERIC(3,2);
  v_count INT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para dejar una reseña.';
  END IF;

  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'La calificación debe estar entre 1 y 5 estrellas.';
  END IF;

  v_clean_comment := pg_catalog.btrim(COALESCE(p_comment, ''));
  IF pg_catalog.char_length(v_clean_comment) > 600 THEN
    RAISE EXCEPTION 'El comentario no puede superar 600 caracteres.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orden no encontrada.';
  END IF;

  IF v_order.status <> 'released' THEN
    RAISE EXCEPTION 'Solo puedes calificar órdenes finalizadas y liberadas.';
  END IF;

  IF v_order.buyer_id = v_uid THEN
    v_reviewer_role := 'buyer';
    v_reviewee_id := v_order.seller_id;
  ELSIF v_order.seller_id = v_uid THEN
    v_reviewer_role := 'seller';
    v_reviewee_id := v_order.buyer_id;
  ELSE
    RAISE EXCEPTION 'No participaste en esta orden.';
  END IF;

  INSERT INTO public.reviews (
    order_id, reviewer_id, reviewee_id, reviewer_role, rating, comment
  )
  VALUES (
    p_order_id, v_uid, v_reviewee_id, v_reviewer_role, p_rating, v_clean_comment
  )
  RETURNING id INTO v_review_id;

  SELECT
    COALESCE(pg_catalog.round(avg(r.rating)::numeric, 2), 0.00)::NUMERIC(3,2),
    count(*)::INT
  INTO v_avg, v_count
  FROM public.reviews r
  WHERE r.reviewee_id = v_reviewee_id;

  UPDATE public.profiles
  SET
    rating_avg = v_avg,
    rating_count = v_count
  WHERE id = v_reviewee_id;

  RETURN pg_catalog.jsonb_build_object(
    'review_id', v_review_id,
    'order_id', p_order_id,
    'reviewee_id', v_reviewee_id,
    'rating', p_rating,
    'rating_avg', v_avg,
    'rating_count', v_count
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Ya registraste una reseña para esta orden.';
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_review_atomic(UUID, SMALLINT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_order_review_atomic(UUID, SMALLINT, TEXT) TO authenticated;

CREATE TABLE IF NOT EXISTS public.user_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL CHECK (char_length(session_id) BETWEEN 8 AND 64),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  category_id SMALLINT NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('impression', 'dwell', 'detail_view', 'like', 'chat_start', 'offer', 'purchase', 'quick_skip')
  ),
  dwell_ms INT CHECK (dwell_ms IS NULL OR (dwell_ms >= 0 AND dwell_ms <= 600000)),
  weight NUMERIC(5,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_events_created_at
  ON public.user_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_events_user_created
  ON public.user_events(user_id, created_at DESC)
  WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_events_product_session_type
  ON public.user_events(product_id, session_id, event_type, created_at DESC);

ALTER TABLE public.user_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.user_events TO authenticated;

DROP POLICY IF EXISTS "user_events_select_admin_only" ON public.user_events;
CREATE POLICY "user_events_select_admin_only"
  ON public.user_events
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

CREATE TABLE IF NOT EXISTS public.user_category_affinity (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id SMALLINT NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  affinity_score NUMERIC(10,3) NOT NULL DEFAULT 0 CHECK (affinity_score >= 0),
  interactions_count INT NOT NULL DEFAULT 0 CHECK (interactions_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_user_category_affinity_user_score
  ON public.user_category_affinity(user_id, affinity_score DESC);

ALTER TABLE public.user_category_affinity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_category_affinity FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_category_affinity FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.user_category_affinity TO authenticated;

DROP POLICY IF EXISTS "user_category_affinity_select_own_or_admin" ON public.user_category_affinity;
CREATE POLICY "user_category_affinity_select_own_or_admin"
  ON public.user_category_affinity
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    OR (SELECT private.is_admin())
  );

CREATE TABLE IF NOT EXISTS public.item_cooccurrence (
  product_a UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  product_b UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  cooccurrence_score NUMERIC(10,3) NOT NULL DEFAULT 0 CHECK (cooccurrence_score > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (product_a, product_b),
  CONSTRAINT item_cooccurrence_distinct CHECK (product_a <> product_b)
);

CREATE INDEX IF NOT EXISTS idx_item_cooccurrence_a_score
  ON public.item_cooccurrence(product_a, cooccurrence_score DESC);

ALTER TABLE public.item_cooccurrence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_cooccurrence FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.item_cooccurrence FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.item_cooccurrence TO anon, authenticated;

DROP POLICY IF EXISTS "item_cooccurrence_select_public" ON public.item_cooccurrence;
CREATE POLICY "item_cooccurrence_select_public"
  ON public.item_cooccurrence
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE OR REPLACE FUNCTION public.ingest_user_events_batch(
  p_session_id TEXT,
  p_events JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_clean_session TEXT;
  v_len INT;
  v_elem JSONB;
  v_product_id UUID;
  v_event_type TEXT;
  v_dwell_ms INT;
  v_weight NUMERIC(5,2);
  v_prod RECORD;
  v_inserted INT := 0;
  v_views_bumped INT := 0;
BEGIN
  v_uid := auth.uid();
  v_clean_session := pg_catalog.btrim(COALESCE(p_session_id, ''));

  IF pg_catalog.char_length(v_clean_session) < 8 OR pg_catalog.char_length(v_clean_session) > 64 THEN
    RAISE EXCEPTION 'session_id inválido.';
  END IF;

  IF p_events IS NULL OR pg_catalog.jsonb_typeof(p_events) <> 'array' THEN
    RETURN pg_catalog.jsonb_build_object('inserted', 0, 'views_bumped', 0);
  END IF;

  v_len := pg_catalog.jsonb_array_length(p_events);
  IF v_len = 0 THEN
    RETURN pg_catalog.jsonb_build_object('inserted', 0, 'views_bumped', 0);
  END IF;

  IF v_len > 50 THEN
    RAISE EXCEPTION 'Máximo 50 eventos por lote.';
  END IF;

  FOR v_elem IN
    SELECT value FROM pg_catalog.jsonb_array_elements(p_events)
  LOOP
    BEGIN
      v_product_id := (v_elem->>'product_id')::UUID;
    EXCEPTION WHEN invalid_text_representation THEN
      CONTINUE;
    END;

    v_event_type := COALESCE(v_elem->>'event_type', '');
    IF v_event_type NOT IN ('impression', 'dwell', 'detail_view', 'like', 'chat_start', 'offer', 'purchase', 'quick_skip') THEN
      CONTINUE;
    END IF;

    BEGIN
      v_dwell_ms := CASE
        WHEN v_elem ? 'dwell_ms' AND v_elem->>'dwell_ms' IS NOT NULL
        THEN LEAST(GREATEST((v_elem->>'dwell_ms')::INT, 0), 600000)
        ELSE NULL
      END;
    EXCEPTION WHEN invalid_text_representation THEN
      v_dwell_ms := NULL;
    END;

    SELECT p.id, p.category_id, p.seller_id INTO v_prod
    FROM public.products p
    WHERE p.id = v_product_id
      AND p.status = 'active';

    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    v_weight := CASE v_event_type
      WHEN 'impression' THEN 0.10
      WHEN 'dwell' THEN 1.00
      WHEN 'detail_view' THEN 2.00
      WHEN 'like' THEN 4.00
      WHEN 'chat_start' THEN 7.00
      WHEN 'offer' THEN 9.00
      WHEN 'purchase' THEN 10.00
      WHEN 'quick_skip' THEN -0.50
      ELSE 0.00
    END;

    IF v_event_type IN ('detail_view', 'dwell')
       AND (v_uid IS NULL OR v_prod.seller_id <> v_uid)
       AND NOT EXISTS (
         SELECT 1 FROM public.user_events ue
         WHERE ue.product_id = v_prod.id
           AND ue.session_id = v_clean_session
           AND ue.event_type IN ('detail_view', 'dwell')
           AND ue.created_at > now() - interval '30 minutes'
       )
    THEN
      UPDATE public.products
      SET views_count = views_count + 1
      WHERE id = v_prod.id;
      v_views_bumped := v_views_bumped + 1;
    END IF;

    INSERT INTO public.user_events (
      user_id, session_id, product_id, category_id, event_type, dwell_ms, weight
    )
    VALUES (
      v_uid, v_clean_session, v_prod.id, v_prod.category_id, v_event_type, v_dwell_ms, v_weight
    );
    v_inserted := v_inserted + 1;

    IF v_uid IS NOT NULL THEN
      INSERT INTO public.user_category_affinity (user_id, category_id, affinity_score, interactions_count, updated_at)
      VALUES (v_uid, v_prod.category_id, GREATEST(v_weight, 0), 1, now())
      ON CONFLICT (user_id, category_id) DO UPDATE
      SET
        affinity_score = LEAST(GREATEST(public.user_category_affinity.affinity_score + v_weight, 0), 500),
        interactions_count = public.user_category_affinity.interactions_count + 1,
        updated_at = now();
    END IF;
  END LOOP;

  RETURN pg_catalog.jsonb_build_object(
    'inserted', v_inserted,
    'views_bumped', v_views_bumped
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ingest_user_events_batch(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ingest_user_events_batch(TEXT, JSONB) TO anon, authenticated;

CREATE OR REPLACE FUNCTION private.compact_telemetry_and_affinities()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_purged INT := 0;
  v_aff_rows INT := 0;
  v_cooc_rows INT := 0;
BEGIN
  DELETE FROM public.user_events
  WHERE created_at < now() - interval '30 days';
  GET DIAGNOSTICS v_purged = ROW_COUNT;

  DELETE FROM public.user_category_affinity;

  INSERT INTO public.user_category_affinity (user_id, category_id, affinity_score, interactions_count, updated_at)
  SELECT
    ue.user_id,
    ue.category_id,
    LEAST(
      GREATEST(
        sum(
          ue.weight * pg_catalog.exp(
            (-0.05 * GREATEST(EXTRACT(EPOCH FROM (now() - ue.created_at)) / 86400.0, 0.0))::double precision
          )
        )::NUMERIC(10,3),
        0
      ),
      500
    ) AS affinity_score,
    count(*)::INT AS interactions_count,
    now()
  FROM public.user_events ue
  WHERE ue.user_id IS NOT NULL
  GROUP BY ue.user_id, ue.category_id
  HAVING sum(ue.weight) > 0;
  GET DIAGNOSTICS v_aff_rows = ROW_COUNT;

  DELETE FROM public.item_cooccurrence;

  INSERT INTO public.item_cooccurrence (product_a, product_b, cooccurrence_score, updated_at)
  WITH strong_sessions AS (
    SELECT DISTINCT
      COALESCE(ue.user_id::text, 's:' || ue.session_id) AS actor_key,
      ue.product_id
    FROM public.user_events ue
    WHERE ue.event_type IN ('detail_view', 'like', 'chat_start', 'offer', 'purchase')
      AND ue.created_at >= now() - interval '30 days'
  ),
  pairs AS (
    SELECT
      a.product_id AS product_a,
      b.product_id AS product_b,
      count(*)::NUMERIC(10,3) AS raw_score,
      row_number() OVER (PARTITION BY a.product_id ORDER BY count(*) DESC) AS rn
    FROM strong_sessions a
    JOIN strong_sessions b
      ON a.actor_key = b.actor_key
     AND a.product_id <> b.product_id
    GROUP BY a.product_id, b.product_id
  )
  SELECT product_a, product_b, raw_score, now()
  FROM pairs
  WHERE rn <= 15;
  GET DIAGNOSTICS v_cooc_rows = ROW_COUNT;

  RETURN pg_catalog.jsonb_build_object(
    'purged_events', v_purged,
    'affinity_rows', v_aff_rows,
    'cooccurrence_rows', v_cooc_rows
  );
END;
$$;

REVOKE ALL ON FUNCTION private.compact_telemetry_and_affinities() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('apex_nightly_recs_compaction')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'apex_nightly_recs_compaction');

    PERFORM cron.schedule(
      'apex_nightly_recs_compaction',
      '15 3 * * *',
      'SELECT private.compact_telemetry_and_affinities();'
    );
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.get_personalized_feed(
  p_session_category_weights JSONB DEFAULT '{}'::jsonb,
  p_category_slug TEXT DEFAULT NULL,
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
  seller_rating_avg NUMERIC,
  seller_rating_count INT,
  category_slug TEXT,
  category_name TEXT,
  cover_thumb_url TEXT,
  cover_full_url TEXT,
  has_video BOOLEAN,
  feed_score REAL,
  feed_reason TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH current_actor AS (
    SELECT auth.uid() AS uid
  ),
  guest_aff AS (
    SELECT
      c.id AS category_id,
      GREATEST(COALESCE((e.value)::NUMERIC, 0), 0)::double precision AS score
    FROM pg_catalog.jsonb_each_text(
      CASE
        WHEN p_session_category_weights IS NOT NULL
         AND pg_catalog.jsonb_typeof(p_session_category_weights) = 'object'
        THEN p_session_category_weights
        ELSE '{}'::jsonb
      END
    ) e
    JOIN public.categories c ON c.slug = e.key
  ),
  user_aff AS (
    SELECT
      uca.category_id,
      uca.affinity_score::double precision AS score
    FROM public.user_category_affinity uca
    CROSS JOIN current_actor ca
    WHERE ca.uid IS NOT NULL
      AND uca.user_id = ca.uid
  ),
  combined_aff AS (
    SELECT category_id, score FROM user_aff
    UNION ALL
    SELECT ga.category_id, ga.score
    FROM guest_aff ga
    CROSS JOIN current_actor ca
    WHERE ca.uid IS NULL
  ),
  aff_norm AS (
    SELECT
      category_id,
      CASE
        WHEN max(score) OVER () > 0 THEN score / max(score) OVER ()
        ELSE 0.0
      END AS norm_aff
    FROM combined_aff
  ),
  recent_user_products AS (
    SELECT DISTINCT ue.product_id
    FROM public.user_events ue
    CROSS JOIN current_actor ca
    WHERE ca.uid IS NOT NULL
      AND ue.user_id = ca.uid
      AND ue.event_type IN ('detail_view', 'like', 'chat_start', 'offer', 'purchase')
      AND ue.created_at >= now() - interval '14 days'
    LIMIT 20
  ),
  cooc_boost AS (
    SELECT
      ic.product_b AS product_id,
      LEAST(sum(ic.cooccurrence_score)::double precision / 10.0, 1.0) AS norm_cooc
    FROM public.item_cooccurrence ic
    JOIN recent_user_products rup ON rup.product_id = ic.product_a
    GROUP BY ic.product_b
  ),
  base_scored AS (
    SELECT
      p.id,
      p.slug,
      p.title,
      p.price_minor,
      p.currency_code,
      p.condition,
      p.city,
      p.delivery_mode,
      p.likes_count,
      p.views_count,
      p.created_at,
      p.seller_id,
      pr.username AS seller_username,
      pr.avatar_url AS seller_avatar_url,
      pr.rating_avg AS seller_rating_avg,
      pr.rating_count AS seller_rating_count,
      c.slug AS category_slug,
      c.name AS category_name,
      m_cover.thumb_url AS cover_thumb_url,
      m_cover.full_url AS cover_full_url,
      EXISTS (
        SELECT 1 FROM public.product_media mv
        WHERE mv.product_id = p.id AND mv.media_type = 'video'
      ) AS has_video,
      COALESCE(an.norm_aff, 0.0) AS a_cat,
      COALESCE(cb.norm_cooc, 0.0) AS c_cooc,
      (p.created_at >= now() - interval '48 hours' AND p.views_count < 10) AS is_new_explore,
      (
        (
          0.35 * COALESCE(an.norm_aff, 0.0)
          + 0.25 * COALESCE(cb.norm_cooc, 0.0)
          + 0.20 * pg_catalog.ln((1 + p.views_count + p.likes_count * 3)::double precision)
          + 0.20 * (CASE WHEN pr.rating_count > 0 THEN pr.rating_avg::double precision / 5.0 ELSE 0.65 END)
          + (CASE WHEN p.created_at >= now() - interval '48 hours' AND p.views_count < 10 THEN 0.25 ELSE 0.0 END)
        )
        / pg_catalog.power(
            (GREATEST(EXTRACT(EPOCH FROM (now() - p.created_at)) / 3600.0, 0.0) + 2.0)::double precision,
            1.4::double precision
          )
      )::REAL AS raw_score
    FROM public.products p
    JOIN public.profiles pr ON pr.id = p.seller_id
    JOIN public.categories c ON c.id = p.category_id
    LEFT JOIN aff_norm an ON an.category_id = p.category_id
    LEFT JOIN cooc_boost cb ON cb.product_id = p.id
    LEFT JOIN LATERAL (
      SELECT pm.thumb_url, pm.full_url
      FROM public.product_media pm
      WHERE pm.product_id = p.id
      ORDER BY (pm.media_type = 'image') DESC, pm.sort_order ASC
      LIMIT 1
    ) m_cover ON true
    WHERE p.status = 'active'
      AND (p_category_slug IS NULL OR c.slug = p_category_slug)
  ),
  diversified AS (
    SELECT
      bs.*,
      row_number() OVER (PARTITION BY bs.seller_id ORDER BY bs.raw_score DESC, bs.created_at DESC) AS seller_rank
    FROM base_scored bs
  )
  SELECT
    d.id,
    d.slug,
    d.title,
    d.price_minor,
    d.currency_code,
    d.condition,
    d.city,
    d.delivery_mode,
    d.likes_count,
    d.views_count,
    d.created_at,
    d.seller_id,
    d.seller_username,
    d.seller_avatar_url,
    d.seller_rating_avg,
    d.seller_rating_count,
    d.category_slug,
    d.category_name,
    d.cover_thumb_url,
    d.cover_full_url,
    d.has_video,
    d.raw_score AS feed_score,
    CASE
      WHEN d.c_cooc > 0.15 THEN 'similar'
      WHEN d.a_cat > 0.25 THEN 'for_you'
      WHEN d.is_new_explore THEN 'new_explore'
      ELSE 'trending'
    END AS feed_reason
  FROM diversified d
  ORDER BY
    CASE WHEN d.seller_rank <= 2 THEN 0 ELSE 1 END ASC,
    d.raw_score DESC,
    d.created_at DESC,
    d.id DESC
  OFFSET GREATEST(COALESCE(p_offset, 0), 0)
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 24), 1), 48);
$$;

REVOKE ALL ON FUNCTION public.get_personalized_feed(JSONB, TEXT, INT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_personalized_feed(JSONB, TEXT, INT, INT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_similar_products(
  p_product_id UUID,
  p_limit INT DEFAULT 6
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
  match_score REAL
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH target AS (
    SELECT p.id, p.category_id, p.price_minor
    FROM public.products p
    WHERE p.id = p_product_id
  )
  SELECT
    p.id,
    p.slug,
    p.title,
    p.price_minor,
    p.currency_code,
    p.condition,
    p.city,
    p.delivery_mode,
    p.likes_count,
    p.views_count,
    p.created_at,
    p.seller_id,
    pr.username AS seller_username,
    pr.avatar_url AS seller_avatar_url,
    c.slug AS category_slug,
    c.name AS category_name,
    m_cover.thumb_url AS cover_thumb_url,
    m_cover.full_url AS cover_full_url,
    EXISTS (
      SELECT 1 FROM public.product_media mv
      WHERE mv.product_id = p.id AND mv.media_type = 'video'
    ) AS has_video,
    (
      COALESCE(ic.cooccurrence_score::double precision * 5.0, 0.0)
      + CASE WHEN p.category_id = t.category_id THEN 3.0 ELSE 0.0 END
      + CASE
          WHEN t.price_minor > 0 AND abs(p.price_minor - t.price_minor)::double precision / t.price_minor::double precision <= 0.40
          THEN 1.5 ELSE 0.0
        END
    )::REAL AS match_score
  FROM public.products p
  CROSS JOIN target t
  JOIN public.profiles pr ON pr.id = p.seller_id
  JOIN public.categories c ON c.id = p.category_id
  LEFT JOIN public.item_cooccurrence ic
    ON ic.product_a = t.id AND ic.product_b = p.id
  LEFT JOIN LATERAL (
    SELECT pm.thumb_url, pm.full_url
    FROM public.product_media pm
    WHERE pm.product_id = p.id
    ORDER BY (pm.media_type = 'image') DESC, pm.sort_order ASC
    LIMIT 1
  ) m_cover ON true
  WHERE p.status = 'active'
    AND p.id <> t.id
    AND (ic.product_b IS NOT NULL OR p.category_id = t.category_id)
  ORDER BY match_score DESC, p.likes_count DESC, p.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 6), 1), 12);
$$;

REVOKE ALL ON FUNCTION public.get_similar_products(UUID, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_similar_products(UUID, INT) TO anon, authenticated;
