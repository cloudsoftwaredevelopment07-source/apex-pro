-- ============================================================================
-- APEX PRO — Migración 0004: Hotfix Trigger Búsqueda + Órdenes Multi-Vendedor,
--            Pago Protegido, Libro Mayor Doble Entrada Inmutable y QR/PIN
-- ============================================================================

-- 0. HOTFIX ETAPA 3: COALESCE es expresión SQL, nunca función de pg_catalog
CREATE OR REPLACE FUNCTION private.products_sync_search()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.title_normalized := extensions.unaccent(pg_catalog.lower(COALESCE(NEW.title, '')));
  NEW.search_vector :=
    pg_catalog.setweight(
      pg_catalog.to_tsvector('public.es_sin_tildes'::regconfig, COALESCE(NEW.title, '')),
      'A'
    ) ||
    pg_catalog.setweight(
      pg_catalog.to_tsvector(
        'public.es_sin_tildes'::regconfig,
        COALESCE(NEW.brand, '') || ' ' || COALESCE(NEW.city, '')
      ),
      'B'
    ) ||
    pg_catalog.setweight(
      pg_catalog.to_tsvector('public.es_sin_tildes'::regconfig, COALESCE(NEW.description, '')),
      'C'
    );
  RETURN NEW;
END;
$$;

-- 1. Extensión pgcrypto para hashes SHA-256 y PINs criptográficos
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 2. Grupos de checkout (agrupa 1 pago con N sub-órdenes por vendedor)
CREATE TABLE IF NOT EXISTS public.checkout_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  total_buyer_minor BIGINT NOT NULL CHECK (total_buyer_minor > 0),
  currency_code TEXT NOT NULL DEFAULT 'USD' CHECK (currency_code ~ '^[A-Z]{3}$'),
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (
    status IN ('pending_payment', 'paid', 'partially_refunded', 'refunded', 'cancelled')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_checkout_groups_buyer_id ON public.checkout_groups(buyer_id);

DROP TRIGGER IF EXISTS trg_checkout_groups_updated_at ON public.checkout_groups;
CREATE TRIGGER trg_checkout_groups_updated_at
  BEFORE UPDATE ON public.checkout_groups
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.checkout_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkout_groups FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.checkout_groups FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.checkout_groups TO authenticated;

DROP POLICY IF EXISTS "checkout_groups_select_buyer_or_admin" ON public.checkout_groups;
CREATE POLICY "checkout_groups_select_buyer_or_admin"
  ON public.checkout_groups
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = buyer_id
    OR (SELECT private.is_admin())
  );

-- 3. Órdenes independientes (1 orden = 1 vendedor = 1 modalidad = 1 QR/PIN)
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL,
  checkout_group_id UUID NOT NULL REFERENCES public.checkout_groups(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  subtotal_minor BIGINT NOT NULL CHECK (subtotal_minor > 0),
  buyer_fee_minor BIGINT NOT NULL CHECK (buyer_fee_minor >= 0),
  seller_fee_minor BIGINT NOT NULL CHECK (seller_fee_minor >= 0),
  total_buyer_minor BIGINT NOT NULL CHECK (total_buyer_minor = subtotal_minor + buyer_fee_minor),
  seller_net_minor BIGINT NOT NULL CHECK (seller_net_minor = subtotal_minor - seller_fee_minor),
  currency_code TEXT NOT NULL DEFAULT 'USD' CHECK (currency_code ~ '^[A-Z]{3}$'),
  delivery_mode TEXT NOT NULL CHECK (delivery_mode IN ('pickup', 'shipping')),
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (
    status IN (
      'pending_payment',
      'paid_held',
      'shipped',
      'delivered_confirmed',
      'disputed',
      'released',
      'refunded',
      'cancelled'
    )
  ),
  pickup_code_hash TEXT,
  shipping_carrier TEXT,
  shipping_tracking_code TEXT,
  shipping_proof_path TEXT,
  shipped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  auto_release_at TIMESTAMPTZ,
  released_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT orders_distinct_parties CHECK (buyer_id <> seller_id)
);

CREATE INDEX IF NOT EXISTS idx_orders_buyer_id ON public.orders(buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_seller_id ON public.orders(seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_checkout_group_id ON public.orders(checkout_group_id);
CREATE INDEX IF NOT EXISTS idx_orders_auto_release ON public.orders(auto_release_at)
  WHERE status IN ('shipped', 'delivered_confirmed') AND auto_release_at IS NOT NULL;

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.orders FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.orders TO authenticated;

DROP POLICY IF EXISTS "orders_select_party_or_admin" ON public.orders;
CREATE POLICY "orders_select_party_or_admin"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = buyer_id
    OR (SELECT auth.uid()) = seller_id
    OR (SELECT private.is_admin())
  );

-- 4. Líneas de orden con instantánea inmutable (product_snapshot JSONB)
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity INT NOT NULL CHECK (quantity > 0),
  unit_price_minor BIGINT NOT NULL CHECK (unit_price_minor > 0),
  line_total_minor BIGINT NOT NULL CHECK (line_total_minor = unit_price_minor * quantity),
  product_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON public.order_items(product_id);

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_items FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.order_items TO authenticated;

DROP POLICY IF EXISTS "order_items_select_via_order" ON public.order_items;
CREATE POLICY "order_items_select_via_order"
  ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (
          o.buyer_id = (SELECT auth.uid())
          OR o.seller_id = (SELECT auth.uid())
          OR (SELECT private.is_admin())
        )
    )
  );

-- 5. Secretos de entrega presencial (QR + PIN 6 dígitos SOLO visible al comprador)
CREATE TABLE IF NOT EXISTS public.order_pickup_secrets (
  order_id UUID PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pin_code TEXT NOT NULL CHECK (pin_code ~ '^[0-9]{6}$'),
  qr_payload TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_pickup_secrets_buyer_id ON public.order_pickup_secrets(buyer_id);

ALTER TABLE public.order_pickup_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_pickup_secrets FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_pickup_secrets FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.order_pickup_secrets TO authenticated;

DROP POLICY IF EXISTS "order_pickup_secrets_select_buyer_only" ON public.order_pickup_secrets;
CREATE POLICY "order_pickup_secrets_select_buyer_only"
  ON public.order_pickup_secrets
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = buyer_id);

-- 6. Libro Mayor de Doble Entrada Inmutable (ledger_accounts, journal_entries, postings)
CREATE TABLE IF NOT EXISTS public.ledger_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  owner_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  account_type TEXT NOT NULL CHECK (account_type IN ('asset', 'liability', 'revenue', 'seller_payable')),
  currency_code TEXT NOT NULL DEFAULT 'USD' CHECK (currency_code ~ '^[A-Z]{3}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, currency_code)
);

CREATE INDEX IF NOT EXISTS idx_ledger_accounts_owner_id ON public.ledger_accounts(owner_id);

INSERT INTO public.ledger_accounts (code, owner_id, account_type, currency_code) VALUES
  ('platform:gateway_clearing:USD', NULL, 'asset', 'USD'),
  ('platform:protected_holding:USD', NULL, 'liability', 'USD'),
  ('platform:fee_revenue:USD', NULL, 'revenue', 'USD')
ON CONFLICT (code) DO NOTHING;

ALTER TABLE public.ledger_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_accounts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ledger_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ledger_accounts TO authenticated;

DROP POLICY IF EXISTS "ledger_accounts_select_own_or_admin" ON public.ledger_accounts;
CREATE POLICY "ledger_accounts_select_own_or_admin"
  ON public.ledger_accounts
  FOR SELECT
  TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR (SELECT private.is_admin())
  );

CREATE TABLE IF NOT EXISTS public.journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT UNIQUE NOT NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('payment_held', 'order_released', 'order_refunded', 'adjustment')),
  description TEXT NOT NULL,
  reversal_of_id UUID REFERENCES public.journal_entries(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_journal_entries_order_id ON public.journal_entries(order_id);

ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entries FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.journal_entries FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.journal_entries TO authenticated;

DROP POLICY IF EXISTS "journal_entries_select_party_or_admin" ON public.journal_entries;
CREATE POLICY "journal_entries_select_party_or_admin"
  ON public.journal_entries
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (o.buyer_id = (SELECT auth.uid()) OR o.seller_id = (SELECT auth.uid()))
    )
  );

CREATE TABLE IF NOT EXISTS public.postings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  journal_entry_id UUID NOT NULL REFERENCES public.journal_entries(id) ON DELETE RESTRICT,
  account_id UUID NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'USD' CHECK (currency_code ~ '^[A-Z]{3}$'),
  amount_minor BIGINT NOT NULL CHECK (amount_minor <> 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (account_id, currency_code)
    REFERENCES public.ledger_accounts(id, currency_code)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_postings_journal_entry_id ON public.postings(journal_entry_id);
CREATE INDEX IF NOT EXISTS idx_postings_account_id ON public.postings(account_id, created_at DESC);

ALTER TABLE public.postings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.postings FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.postings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.postings TO authenticated;

DROP POLICY IF EXISTS "postings_select_own_account_or_admin" ON public.postings;
CREATE POLICY "postings_select_own_account_or_admin"
  ON public.postings
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_admin())
    OR EXISTS (
      SELECT 1 FROM public.ledger_accounts la
      WHERE la.id = account_id
        AND la.owner_id = (SELECT auth.uid())
    )
  );

-- Triggers de inmutabilidad y balance cero diferido al COMMIT
CREATE OR REPLACE FUNCTION private.forbid_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'El libro mayor financiero es inmutable; registra un asiento de reversión.';
END;
$$;

DROP TRIGGER IF EXISTS trg_journal_entries_immutable ON public.journal_entries;
CREATE TRIGGER trg_journal_entries_immutable
  BEFORE UPDATE OR DELETE ON public.journal_entries
  FOR EACH ROW
  EXECUTE FUNCTION private.forbid_ledger_mutation();

DROP TRIGGER IF EXISTS trg_postings_immutable ON public.postings;
CREATE TRIGGER trg_postings_immutable
  BEFORE UPDATE OR DELETE ON public.postings
  FOR EACH ROW
  EXECUTE FUNCTION private.forbid_ledger_mutation();

CREATE OR REPLACE FUNCTION private.check_journal_entry_balanced()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_unbalanced BOOLEAN;
  v_count INT;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.postings
  WHERE journal_entry_id = NEW.journal_entry_id;

  IF v_count < 2 THEN
    RAISE EXCEPTION 'Asiento contable % inválido: requiere al menos 2 movimientos.', NEW.journal_entry_id;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.postings
    WHERE journal_entry_id = NEW.journal_entry_id
    GROUP BY currency_code
    HAVING sum(amount_minor) <> 0
  ) INTO v_unbalanced;

  IF v_unbalanced THEN
    RAISE EXCEPTION 'Asiento contable % descuadrado: la suma por moneda debe ser 0.', NEW.journal_entry_id;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_postings_balanced ON public.postings;
CREATE CONSTRAINT TRIGGER trg_postings_balanced
  AFTER INSERT ON public.postings
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION private.check_journal_entry_balanced();

CREATE OR REPLACE FUNCTION private.check_journal_entry_has_postings()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.postings WHERE journal_entry_id = NEW.id
  ) THEN
    RAISE EXCEPTION 'Encabezado contable % sin movimientos en postings.', NEW.id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_journal_entry_has_postings ON public.journal_entries;
CREATE CONSTRAINT TRIGGER trg_journal_entry_has_postings
  AFTER INSERT ON public.journal_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION private.check_journal_entry_has_postings();

-- 7. Helper interno atómico de liberación contable
CREATE OR REPLACE FUNCTION private.release_order_funds(
  p_order_id UUID,
  p_description TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_holding_acct UUID;
  v_fee_acct UUID;
  v_seller_acct UUID;
  v_entry_id UUID;
  v_total_fee_minor BIGINT;
  v_seller_code TEXT;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orden no encontrada.';
  END IF;

  IF v_order.status NOT IN ('paid_held', 'shipped', 'delivered_confirmed') THEN
    RAISE EXCEPTION 'La orden % no está en estado liberable (estado actual: %).', v_order.order_number, v_order.status;
  END IF;

  SELECT id INTO v_holding_acct
  FROM public.ledger_accounts
  WHERE code = 'platform:protected_holding:' || v_order.currency_code;

  SELECT id INTO v_fee_acct
  FROM public.ledger_accounts
  WHERE code = 'platform:fee_revenue:' || v_order.currency_code;

  v_seller_code := 'seller:' || v_order.seller_id::text || ':' || v_order.currency_code;

  INSERT INTO public.ledger_accounts (code, owner_id, account_type, currency_code)
  VALUES (v_seller_code, v_order.seller_id, 'seller_payable', v_order.currency_code)
  ON CONFLICT (code) DO NOTHING;

  SELECT id INTO v_seller_acct
  FROM public.ledger_accounts
  WHERE code = v_seller_code;

  v_total_fee_minor := v_order.buyer_fee_minor + v_order.seller_fee_minor;

  INSERT INTO public.journal_entries (idempotency_key, order_id, entry_type, description)
  VALUES (
    'release:' || v_order.id::text,
    v_order.id,
    'order_released',
    COALESCE(p_description, 'Liberación de Pago Protegido ' || v_order.order_number)
  )
  RETURNING id INTO v_entry_id;

  INSERT INTO public.postings (journal_entry_id, account_id, currency_code, amount_minor)
  VALUES
    (v_entry_id, v_holding_acct, v_order.currency_code, v_order.total_buyer_minor),
    (v_entry_id, v_seller_acct, v_order.currency_code, -v_order.seller_net_minor);

  IF v_total_fee_minor > 0 THEN
    INSERT INTO public.postings (journal_entry_id, account_id, currency_code, amount_minor)
    VALUES (v_entry_id, v_fee_acct, v_order.currency_code, -v_total_fee_minor);
  END IF;

  UPDATE public.orders
  SET
    status = 'released',
    delivered_at = COALESCE(delivered_at, now()),
    released_at = now(),
    auto_release_at = NULL
  WHERE id = v_order.id;

  DELETE FROM public.order_pickup_secrets WHERE order_id = v_order.id;

  RETURN pg_catalog.jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'status', 'released',
    'seller_net_minor', v_order.seller_net_minor,
    'journal_entry_id', v_entry_id
  );
END;
$$;

REVOKE ALL ON FUNCTION private.release_order_funds(UUID, TEXT) FROM PUBLIC, anon, authenticated;

-- 8. RPC create_checkout_atomic
CREATE OR REPLACE FUNCTION public.create_checkout_atomic(
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_buyer_id UUID;
  v_item_count INT;
  v_grand_total_minor BIGINT := 0;
  v_group_id UUID;
  v_order_id UUID;
  v_order_number TEXT;
  v_order_ids UUID[] := ARRAY[]::UUID[];
  v_grp RECORD;
  v_line RECORD;
  v_check RECORD;
  v_seller_fee_minor BIGINT;
  v_buyer_fee_minor BIGINT;
  v_total_buyer_minor BIGINT;
  v_seller_net_minor BIGINT;
BEGIN
  v_buyer_id := auth.uid();
  IF v_buyer_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para realizar una compra.';
  END IF;

  IF p_items IS NULL OR pg_catalog.jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Formato de carrito inválido.';
  END IF;

  v_item_count := pg_catalog.jsonb_array_length(p_items);
  IF v_item_count < 1 OR v_item_count > 20 THEN
    RAISE EXCEPTION 'El carrito debe contener entre 1 y 20 artículos.';
  END IF;

  PERFORM p.id
  FROM public.products p
  WHERE p.id IN (
    SELECT DISTINCT (elem->>'product_id')::UUID
    FROM pg_catalog.jsonb_array_elements(p_items) elem
  )
  ORDER BY p.id
  FOR UPDATE;

  FOR v_check IN
    WITH raw_req AS (
      SELECT
        (elem->>'product_id')::UUID AS product_id,
        (elem->>'quantity')::INT AS quantity,
        (elem->>'delivery_mode')::TEXT AS delivery_mode
      FROM pg_catalog.jsonb_array_elements(p_items) elem
    ),
    per_product AS (
      SELECT
        r.product_id,
        sum(r.quantity)::INT AS total_qty,
        bool_or(r.quantity < 1) AS has_invalid_qty,
        bool_or(r.delivery_mode NOT IN ('pickup', 'shipping')) AS has_invalid_mode,
        array_agg(DISTINCT r.delivery_mode) AS requested_modes
      FROM raw_req r
      GROUP BY r.product_id
    )
    SELECT
      pp.product_id,
      pp.total_qty,
      pp.has_invalid_qty,
      pp.has_invalid_mode,
      pp.requested_modes,
      p.id AS found_id,
      p.title,
      p.seller_id,
      p.status,
      p.stock_qty,
      p.delivery_mode AS product_delivery_mode,
      p.currency_code
    FROM per_product pp
    LEFT JOIN public.products p ON p.id = pp.product_id
  LOOP
    IF v_check.has_invalid_qty THEN
      RAISE EXCEPTION 'Todas las cantidades deben ser mayores o iguales a 1.';
    END IF;
    IF v_check.has_invalid_mode THEN
      RAISE EXCEPTION 'Modalidad de entrega inválida (usa pickup o shipping).';
    END IF;
    IF v_check.found_id IS NULL THEN
      RAISE EXCEPTION 'Uno de los productos del carrito ya no existe.';
    END IF;
    IF v_check.status <> 'active' THEN
      RAISE EXCEPTION 'El producto "%" ya no está disponible.', v_check.title;
    END IF;
    IF v_check.seller_id = v_buyer_id THEN
      RAISE EXCEPTION 'No puedes comprar tu propia publicación ("%").', v_check.title;
    END IF;
    IF v_check.stock_qty < v_check.total_qty THEN
      RAISE EXCEPTION 'Stock insuficiente para "%" (disponible: %).', v_check.title, v_check.stock_qty;
    END IF;
    IF v_check.currency_code <> 'USD' THEN
      RAISE EXCEPTION 'Por ahora el Pago Protegido opera únicamente en USD.';
    END IF;
    IF v_check.product_delivery_mode <> 'both' AND NOT (v_check.requested_modes <@ ARRAY[v_check.product_delivery_mode]) THEN
      RAISE EXCEPTION 'La modalidad elegida no es compatible con "%".', v_check.title;
    END IF;
  END LOOP;

  SELECT sum(
    sub.subtotal_minor + LEAST(pg_catalog.round(sub.subtotal_minor * 0.05)::BIGINT + 50, 2500)
  )::BIGINT
  INTO v_grand_total_minor
  FROM (
    WITH merged AS (
      SELECT
        (elem->>'product_id')::UUID AS product_id,
        sum((elem->>'quantity')::INT)::INT AS quantity,
        (elem->>'delivery_mode')::TEXT AS delivery_mode
      FROM pg_catalog.jsonb_array_elements(p_items) elem
      GROUP BY 1, 3
    )
    SELECT
      p.seller_id,
      m.delivery_mode,
      sum(p.price_minor * m.quantity)::BIGINT AS subtotal_minor
    FROM merged m
    JOIN public.products p ON p.id = m.product_id
    GROUP BY p.seller_id, m.delivery_mode
  ) sub;

  INSERT INTO public.checkout_groups (buyer_id, total_buyer_minor, currency_code, status)
  VALUES (v_buyer_id, v_grand_total_minor, 'USD', 'pending_payment')
  RETURNING id INTO v_group_id;

  FOR v_grp IN
    WITH merged AS (
      SELECT
        (elem->>'product_id')::UUID AS product_id,
        sum((elem->>'quantity')::INT)::INT AS quantity,
        (elem->>'delivery_mode')::TEXT AS delivery_mode
      FROM pg_catalog.jsonb_array_elements(p_items) elem
      GROUP BY 1, 3
    )
    SELECT
      p.seller_id,
      m.delivery_mode,
      sum(p.price_minor * m.quantity)::BIGINT AS subtotal_minor
    FROM merged m
    JOIN public.products p ON p.id = m.product_id
    GROUP BY p.seller_id, m.delivery_mode
    ORDER BY p.seller_id, m.delivery_mode
  LOOP
    v_seller_fee_minor := LEAST(pg_catalog.round(v_grp.subtotal_minor * 0.06)::BIGINT, 2500);
    v_buyer_fee_minor := LEAST(pg_catalog.round(v_grp.subtotal_minor * 0.05)::BIGINT + 50, 2500);
    v_total_buyer_minor := v_grp.subtotal_minor + v_buyer_fee_minor;
    v_seller_net_minor := v_grp.subtotal_minor - v_seller_fee_minor;
    v_order_number := 'APX-' || pg_catalog.to_char(now(), 'YYMMDD') || '-' ||
      pg_catalog.upper(pg_catalog.substr(pg_catalog.encode(extensions.gen_random_bytes(3), 'hex'), 1, 6));

    INSERT INTO public.orders (
      order_number,
      checkout_group_id,
      buyer_id,
      seller_id,
      subtotal_minor,
      buyer_fee_minor,
      seller_fee_minor,
      total_buyer_minor,
      seller_net_minor,
      currency_code,
      delivery_mode,
      status
    )
    VALUES (
      v_order_number,
      v_group_id,
      v_buyer_id,
      v_grp.seller_id,
      v_grp.subtotal_minor,
      v_buyer_fee_minor,
      v_seller_fee_minor,
      v_total_buyer_minor,
      v_seller_net_minor,
      'USD',
      v_grp.delivery_mode,
      'pending_payment'
    )
    RETURNING id INTO v_order_id;

    v_order_ids := pg_catalog.array_append(v_order_ids, v_order_id);

    FOR v_line IN
      WITH merged AS (
        SELECT
          (elem->>'product_id')::UUID AS product_id,
          sum((elem->>'quantity')::INT)::INT AS quantity,
          (elem->>'delivery_mode')::TEXT AS delivery_mode
        FROM pg_catalog.jsonb_array_elements(p_items) elem
        GROUP BY 1, 3
      )
      SELECT
        p.id AS product_id,
        p.slug,
        p.title,
        p.brand,
        p.condition,
        p.city,
        p.price_minor,
        m.quantity,
        (
          SELECT pm.thumb_url FROM public.product_media pm
          WHERE pm.product_id = p.id
          ORDER BY (pm.media_type = 'image') DESC, pm.sort_order ASC
          LIMIT 1
        ) AS cover_thumb_url,
        (
          SELECT pm.full_url FROM public.product_media pm
          WHERE pm.product_id = p.id
          ORDER BY (pm.media_type = 'image') DESC, pm.sort_order ASC
          LIMIT 1
        ) AS cover_full_url
      FROM merged m
      JOIN public.products p ON p.id = m.product_id
      WHERE p.seller_id = v_grp.seller_id
        AND m.delivery_mode = v_grp.delivery_mode
    LOOP
      INSERT INTO public.order_items (
        order_id,
        product_id,
        quantity,
        unit_price_minor,
        line_total_minor,
        product_snapshot
      )
      VALUES (
        v_order_id,
        v_line.product_id,
        v_line.quantity,
        v_line.price_minor,
        v_line.price_minor * v_line.quantity,
        pg_catalog.jsonb_build_object(
          'slug', v_line.slug,
          'title', v_line.title,
          'brand', v_line.brand,
          'condition', v_line.condition,
          'city', v_line.city,
          'cover_thumb_url', v_line.cover_thumb_url,
          'cover_full_url', v_line.cover_full_url
        )
      );

      UPDATE public.products
      SET
        stock_qty = stock_qty - v_line.quantity,
        status = CASE WHEN stock_qty - v_line.quantity = 0 THEN 'reserved' ELSE status END
      WHERE id = v_line.product_id;
    END LOOP;
  END LOOP;

  RETURN pg_catalog.jsonb_build_object(
    'checkout_group_id', v_group_id,
    'order_ids', pg_catalog.to_jsonb(v_order_ids),
    'orders_count', pg_catalog.array_length(v_order_ids, 1),
    'total_buyer_minor', v_grand_total_minor
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_checkout_atomic(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_checkout_atomic(JSONB) TO authenticated;

-- 9. RPC confirm_sandbox_payment_atomic
CREATE OR REPLACE FUNCTION public.confirm_sandbox_payment_atomic(
  p_checkout_group_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_buyer_id UUID;
  v_group public.checkout_groups%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_clearing_acct UUID;
  v_holding_acct UUID;
  v_entry_id UUID;
  v_pin TEXT;
  v_pin_hash TEXT;
  v_qr_payload TEXT;
  v_paid_count INT := 0;
BEGIN
  v_buyer_id := auth.uid();
  IF v_buyer_id IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  SELECT * INTO v_group
  FROM public.checkout_groups
  WHERE id = p_checkout_group_id
  FOR UPDATE;

  IF NOT FOUND OR v_group.buyer_id <> v_buyer_id THEN
    RAISE EXCEPTION 'Checkout no encontrado o sin permisos.';
  END IF;

  IF v_group.status <> 'pending_payment' THEN
    RAISE EXCEPTION 'Este checkout ya fue procesado (estado: %).', v_group.status;
  END IF;

  SELECT id INTO v_clearing_acct
  FROM public.ledger_accounts
  WHERE code = 'platform:gateway_clearing:' || v_group.currency_code;

  SELECT id INTO v_holding_acct
  FROM public.ledger_accounts
  WHERE code = 'platform:protected_holding:' || v_group.currency_code;

  FOR v_order IN
    SELECT * FROM public.orders
    WHERE checkout_group_id = p_checkout_group_id
      AND status = 'pending_payment'
    ORDER BY id
    FOR UPDATE
  LOOP
    v_pin := NULL;
    v_pin_hash := NULL;

    IF v_order.delivery_mode = 'pickup' THEN
      v_pin := pg_catalog.lpad(
        ((('x' || pg_catalog.substr(pg_catalog.encode(extensions.gen_random_bytes(4), 'hex'), 1, 7))::bit(28)::int) % 1000000)::text,
        6,
        '0'
      );
      v_pin_hash := pg_catalog.encode(
        extensions.digest(pg_catalog.convert_to(v_order.id::text || ':' || v_pin, 'UTF8'), 'sha256'),
        'hex'
      );
      v_qr_payload := 'APEX-PICKUP:' || v_order.id::text || ':' || v_pin;

      INSERT INTO public.order_pickup_secrets (order_id, buyer_id, pin_code, qr_payload)
      VALUES (v_order.id, v_buyer_id, v_pin, v_qr_payload)
      ON CONFLICT (order_id) DO NOTHING;
    END IF;

    UPDATE public.orders
    SET
      status = 'paid_held',
      pickup_code_hash = v_pin_hash
    WHERE id = v_order.id;

    INSERT INTO public.journal_entries (idempotency_key, order_id, entry_type, description)
    VALUES (
      'hold:' || v_order.id::text,
      v_order.id,
      'payment_held',
      'Pago Protegido retenido para orden ' || v_order.order_number
    )
    RETURNING id INTO v_entry_id;

    INSERT INTO public.postings (journal_entry_id, account_id, currency_code, amount_minor)
    VALUES
      (v_entry_id, v_clearing_acct, v_order.currency_code, v_order.total_buyer_minor),
      (v_entry_id, v_holding_acct, v_order.currency_code, -v_order.total_buyer_minor);

    UPDATE public.products p
    SET status = 'sold'
    FROM public.order_items oi
    WHERE oi.order_id = v_order.id
      AND p.id = oi.product_id
      AND p.stock_qty = 0
      AND p.status = 'reserved';

    v_paid_count := v_paid_count + 1;
  END LOOP;

  UPDATE public.checkout_groups
  SET status = 'paid'
  WHERE id = p_checkout_group_id;

  RETURN pg_catalog.jsonb_build_object(
    'checkout_group_id', p_checkout_group_id,
    'status', 'paid',
    'orders_paid', v_paid_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_sandbox_payment_atomic(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_sandbox_payment_atomic(UUID) TO authenticated;

-- 10. RPC cancel_pending_order_atomic
CREATE OR REPLACE FUNCTION public.cancel_pending_order_atomic(
  p_order_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_order public.orders%ROWTYPE;
  v_item RECORD;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.buyer_id <> v_uid THEN
    RAISE EXCEPTION 'Orden no encontrada o sin permisos.';
  END IF;

  IF v_order.status <> 'pending_payment' THEN
    RAISE EXCEPTION 'Solo pueden cancelarse órdenes en estado pendiente de pago.';
  END IF;

  FOR v_item IN
    SELECT product_id, quantity FROM public.order_items WHERE order_id = v_order.id
  LOOP
    UPDATE public.products
    SET
      stock_qty = stock_qty + v_item.quantity,
      status = CASE WHEN status = 'reserved' THEN 'active' ELSE status END
    WHERE id = v_item.product_id;
  END LOOP;

  UPDATE public.orders
  SET status = 'cancelled'
  WHERE id = v_order.id;

  IF NOT EXISTS (
    SELECT 1 FROM public.orders
    WHERE checkout_group_id = v_order.checkout_group_id
      AND status <> 'cancelled'
  ) THEN
    UPDATE public.checkout_groups
    SET status = 'cancelled'
    WHERE id = v_order.checkout_group_id;
  END IF;

  RETURN pg_catalog.jsonb_build_object('order_id', v_order.id, 'status', 'cancelled');
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_pending_order_atomic(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_pending_order_atomic(UUID) TO authenticated;

-- 11. RPC verify_pickup_pin_atomic
CREATE OR REPLACE FUNCTION public.verify_pickup_pin_atomic(
  p_order_id UUID,
  p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_order public.orders%ROWTYPE;
  v_clean_pin TEXT;
  v_computed_hash TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  v_clean_pin := pg_catalog.btrim(COALESCE(p_pin, ''));
  IF v_clean_pin !~ '^[0-9]{6}$' THEN
    RAISE EXCEPTION 'El PIN debe tener exactamente 6 dígitos numéricos.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.seller_id <> v_uid THEN
    RAISE EXCEPTION 'Solo el vendedor de esta orden puede verificar el código de entrega.';
  END IF;

  IF v_order.delivery_mode <> 'pickup' THEN
    RAISE EXCEPTION 'Esta orden no corresponde a entrega presencial.';
  END IF;

  IF v_order.status <> 'paid_held' THEN
    RAISE EXCEPTION 'Esta orden no está pendiente de entrega presencial (estado: %).', v_order.status;
  END IF;

  v_computed_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_order.id::text || ':' || v_clean_pin, 'UTF8'), 'sha256'),
    'hex'
  );

  IF v_order.pickup_code_hash IS NULL OR v_computed_hash <> v_order.pickup_code_hash THEN
    RAISE EXCEPTION 'PIN incorrecto. Confirma los 6 dígitos con el comprador.';
  END IF;

  RETURN private.release_order_funds(
    v_order.id,
    'Entrega presencial verificada por QR/PIN para orden ' || v_order.order_number
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_pickup_pin_atomic(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_pickup_pin_atomic(UUID, TEXT) TO authenticated;

-- 12. RPCs Ruta Envío Acordado
CREATE OR REPLACE FUNCTION public.mark_order_shipped_atomic(
  p_order_id UUID,
  p_carrier TEXT,
  p_tracking_code TEXT,
  p_proof_path TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_order public.orders%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  IF pg_catalog.char_length(pg_catalog.btrim(COALESCE(p_carrier, ''))) < 2 THEN
    RAISE EXCEPTION 'Indica la empresa de envío o mensajería.';
  END IF;
  IF pg_catalog.char_length(pg_catalog.btrim(COALESCE(p_tracking_code, ''))) < 3 THEN
    RAISE EXCEPTION 'Indica un número de guía o referencia válida.';
  END IF;
  IF pg_catalog.char_length(pg_catalog.btrim(COALESCE(p_proof_path, ''))) < 5 THEN
    RAISE EXCEPTION 'Sube la foto del paquete sellado antes de marcar el envío.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.seller_id <> v_uid THEN
    RAISE EXCEPTION 'Solo el vendedor puede registrar el envío.';
  END IF;

  IF v_order.delivery_mode <> 'shipping' OR v_order.status <> 'paid_held' THEN
    RAISE EXCEPTION 'Esta orden no admite despacho en su estado actual.';
  END IF;

  UPDATE public.orders
  SET
    status = 'shipped',
    shipping_carrier = pg_catalog.left(pg_catalog.btrim(p_carrier), 60),
    shipping_tracking_code = pg_catalog.left(pg_catalog.btrim(p_tracking_code), 80),
    shipping_proof_path = pg_catalog.btrim(p_proof_path),
    shipped_at = now(),
    auto_release_at = now() + interval '14 days'
  WHERE id = v_order.id;

  RETURN pg_catalog.jsonb_build_object(
    'order_id', v_order.id,
    'status', 'shipped',
    'auto_release_at', now() + interval '14 days'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mark_order_shipped_atomic(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_order_shipped_atomic(UUID, TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_shipping_delivered_atomic(
  p_order_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_order public.orders%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.seller_id <> v_uid THEN
    RAISE EXCEPTION 'Solo el vendedor puede marcar la llegada del paquete.';
  END IF;

  IF v_order.delivery_mode <> 'shipping' OR v_order.status <> 'shipped' THEN
    RAISE EXCEPTION 'La orden debe estar en estado enviado.';
  END IF;

  UPDATE public.orders
  SET
    status = 'delivered_confirmed',
    delivered_at = now(),
    auto_release_at = now() + interval '48 hours'
  WHERE id = v_order.id;

  RETURN pg_catalog.jsonb_build_object(
    'order_id', v_order.id,
    'status', 'delivered_confirmed',
    'auto_release_at', now() + interval '48 hours'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mark_shipping_delivered_atomic(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_shipping_delivered_atomic(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.confirm_delivery_and_release_atomic(
  p_order_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_order public.orders%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.buyer_id <> v_uid THEN
    RAISE EXCEPTION 'Solo el comprador puede confirmar la recepción conforme.';
  END IF;

  IF v_order.delivery_mode <> 'shipping' OR v_order.status NOT IN ('shipped', 'delivered_confirmed') THEN
    RAISE EXCEPTION 'Esta orden no puede liberarse en su estado actual.';
  END IF;

  RETURN private.release_order_funds(
    v_order.id,
    'Recepción de envío confirmada por el comprador para orden ' || v_order.order_number
  );
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_delivery_and_release_atomic(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_delivery_and_release_atomic(UUID) TO authenticated;

-- 13. Auto-liberación programada (ventana 48h tras entrega sin disputa)
CREATE OR REPLACE FUNCTION private.process_due_auto_releases()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order_id UUID;
  v_released INT := 0;
BEGIN
  FOR v_order_id IN
    SELECT id
    FROM public.orders
    WHERE status IN ('shipped', 'delivered_confirmed')
      AND auto_release_at IS NOT NULL
      AND auto_release_at <= now()
    ORDER BY auto_release_at ASC
    LIMIT 50
  LOOP
    PERFORM private.release_order_funds(
      v_order_id,
      'Auto-liberación automática tras vencimiento de ventana de 48 horas sin disputa'
    );
    v_released := v_released + 1;
  END LOOP;

  RETURN v_released;
END;
$$;

REVOKE ALL ON FUNCTION private.process_due_auto_releases() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('apex_auto_release_orders')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'apex_auto_release_orders');

    PERFORM cron.schedule(
      'apex_auto_release_orders',
      '15 * * * *',
      'SELECT private.process_due_auto_releases();'
    );
  END IF;
END
$$;

-- 14. Bucket privado `order-proofs` para fotos de empaque sellado (Signed URLs)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'order-proofs',
  'order-proofs',
  false,
  5242880,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "order_proofs_seller_upload" ON storage.objects;
DROP POLICY IF EXISTS "order_proofs_party_read" ON storage.objects;

CREATE POLICY "order_proofs_seller_upload"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'order-proofs'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = ((storage.foldername(name))[2])::UUID
        AND o.seller_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "order_proofs_party_read"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'order-proofs'
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = ((storage.foldername(name))[2])::UUID
        AND (
          o.buyer_id = (SELECT auth.uid())
          OR o.seller_id = (SELECT auth.uid())
          OR (SELECT private.is_admin())
        )
    )
  );

-- 15. RPC get_order_ledger_audit (auditoría de asiento doble entrada para partes de la orden)
CREATE OR REPLACE FUNCTION public.get_order_ledger_audit(
  p_order_id UUID
)
RETURNS TABLE (
  journal_entry_id UUID,
  entry_type TEXT,
  description TEXT,
  entry_created_at TIMESTAMPTZ,
  posting_id BIGINT,
  account_code TEXT,
  account_type TEXT,
  currency_code TEXT,
  amount_minor BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = p_order_id
      AND (
        o.buyer_id = v_uid
        OR o.seller_id = v_uid
        OR private.is_admin()
      )
  ) THEN
    RAISE EXCEPTION 'No tienes permiso para auditar los asientos de esta orden.';
  END IF;

  RETURN QUERY
  SELECT
    je.id AS journal_entry_id,
    je.entry_type,
    je.description,
    je.created_at AS entry_created_at,
    pt.id AS posting_id,
    CASE
      WHEN la.account_type = 'seller_payable' THEN 'seller:payable:' || la.currency_code
      ELSE la.code
    END AS account_code,
    la.account_type,
    pt.currency_code,
    pt.amount_minor
  FROM public.journal_entries je
  JOIN public.postings pt ON pt.journal_entry_id = je.id
  JOIN public.ledger_accounts la ON la.id = pt.account_id
  WHERE je.order_id = p_order_id
  ORDER BY je.created_at ASC, pt.id ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_order_ledger_audit(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_order_ledger_audit(UUID) TO authenticated;
