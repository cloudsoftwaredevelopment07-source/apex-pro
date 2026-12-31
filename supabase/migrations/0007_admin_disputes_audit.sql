-- ============================================================================
-- APEX PRO — Migración 0007: Insignias Verificadas, Sala de Disputas (SLA 48h),
--            Panel Admin Live, Antifraude y Bitácora de Auditoría Inmutable
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN NOT NULL DEFAULT false;

GRANT SELECT (is_suspended) ON TABLE public.profiles TO anon, authenticated;

CREATE OR REPLACE FUNCTION private.sync_user_email_verified()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL AND OLD.email_confirmed_at IS NULL THEN
    UPDATE public.profiles
    SET verified_flags = COALESCE(verified_flags, '{}'::jsonb) || pg_catalog.jsonb_build_object('email', true)
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.sync_user_email_verified() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_user_email_verified();

UPDATE public.profiles p
SET verified_flags = COALESCE(p.verified_flags, '{}'::jsonb) || pg_catalog.jsonb_build_object('email', true)
FROM auth.users u
WHERE u.id = p.id
  AND u.email_confirmed_at IS NOT NULL;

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

  IF v_order.status NOT IN ('paid_held', 'shipped', 'delivered_confirmed', 'disputed') THEN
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

CREATE TABLE IF NOT EXISTS public.disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID UNIQUE NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  opened_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL CHECK (
    reason IN ('not_received', 'damaged', 'not_as_described', 'wrong_item', 'other')
  ),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 10 AND 2000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'under_review', 'resolved')
  ),
  resolution TEXT CHECK (
    resolution IS NULL OR resolution IN ('release_to_seller', 'refund_buyer', 'partial_refund')
  ),
  refund_minor BIGINT CHECK (refund_minor IS NULL OR refund_minor >= 0),
  resolution_notes TEXT NOT NULL DEFAULT '' CHECK (char_length(resolution_notes) <= 2000),
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  sla_due_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '48 hours'),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_disputes_status_sla ON public.disputes(status, sla_due_at ASC);
CREATE INDEX IF NOT EXISTS idx_disputes_buyer_id ON public.disputes(buyer_id);
CREATE INDEX IF NOT EXISTS idx_disputes_seller_id ON public.disputes(seller_id);

DROP TRIGGER IF EXISTS trg_disputes_updated_at ON public.disputes;
CREATE TRIGGER trg_disputes_updated_at
  BEFORE UPDATE ON public.disputes
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.disputes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.disputes TO authenticated;

DROP POLICY IF EXISTS "disputes_select_party_or_admin" ON public.disputes;
CREATE POLICY "disputes_select_party_or_admin"
  ON public.disputes
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = buyer_id
    OR (SELECT auth.uid()) = seller_id
    OR (SELECT private.is_admin())
  );

CREATE TABLE IF NOT EXISTS public.dispute_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id UUID NOT NULL REFERENCES public.disputes(id) ON DELETE CASCADE,
  submitted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 1000),
  storage_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dispute_evidence_dispute_created
  ON public.dispute_evidence(dispute_id, created_at ASC);

ALTER TABLE public.dispute_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispute_evidence FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.dispute_evidence FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.dispute_evidence TO authenticated;

DROP POLICY IF EXISTS "dispute_evidence_select_party_or_admin" ON public.dispute_evidence;
CREATE POLICY "dispute_evidence_select_party_or_admin"
  ON public.dispute_evidence
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.disputes d
      WHERE d.id = dispute_id
        AND (
          d.buyer_id = (SELECT auth.uid())
          OR d.seller_id = (SELECT auth.uid())
          OR (SELECT private.is_admin())
        )
    )
  );

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (char_length(action) BETWEEN 3 AND 80),
  target_type TEXT NOT NULL CHECK (target_type IN ('dispute', 'order', 'product', 'user', 'system')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '' CHECK (char_length(reason) <= 1000),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_desc
  ON public.admin_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_target
  ON public.admin_audit_logs(target_type, target_id);

CREATE OR REPLACE FUNCTION private.forbid_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'La bitácora admin_audit_logs es estrictamente inmutable (append-only).';
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_audit_logs_immutable ON public.admin_audit_logs;
CREATE TRIGGER trg_admin_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.admin_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION private.forbid_audit_mutation();

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.admin_audit_logs TO authenticated;

DROP POLICY IF EXISTS "admin_audit_logs_select_admin_only" ON public.admin_audit_logs;
CREATE POLICY "admin_audit_logs_select_admin_only"
  ON public.admin_audit_logs
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

CREATE TABLE IF NOT EXISTS public.platform_live_stats (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  total_users INT NOT NULL DEFAULT 0,
  active_products INT NOT NULL DEFAULT 0,
  open_disputes INT NOT NULL DEFAULT 0,
  gmv_minor BIGINT NOT NULL DEFAULT 0,
  protected_holding_minor BIGINT NOT NULL DEFAULT 0,
  fee_revenue_minor BIGINT NOT NULL DEFAULT 0,
  flagged_messages_7d INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.platform_live_stats (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_live_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_live_stats FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_live_stats FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.platform_live_stats TO authenticated;

DROP POLICY IF EXISTS "platform_live_stats_select_admin_only" ON public.platform_live_stats;
CREATE POLICY "platform_live_stats_select_admin_only"
  ON public.platform_live_stats
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "realtime_admin_live_select" ON realtime.messages;
CREATE POLICY "realtime_admin_live_select"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    pg_catalog.split_part(realtime.topic(), ':', 1) = 'admin'
    AND (SELECT private.is_admin())
  );

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dispute-evidence',
  'dispute-evidence',
  false,
  5242880,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "dispute_evidence_party_upload" ON storage.objects;
DROP POLICY IF EXISTS "dispute_evidence_party_or_admin_read" ON storage.objects;

CREATE POLICY "dispute_evidence_party_upload"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'dispute-evidence'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = ((storage.foldername(name))[1])::UUID
        AND (o.buyer_id = (SELECT auth.uid()) OR o.seller_id = (SELECT auth.uid()))
    )
  );

CREATE POLICY "dispute_evidence_party_or_admin_read"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'dispute-evidence'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = ((storage.foldername(name))[1])::UUID
        AND (
          o.buyer_id = (SELECT auth.uid())
          OR o.seller_id = (SELECT auth.uid())
          OR (SELECT private.is_admin())
        )
    )
  );

CREATE OR REPLACE FUNCTION public.open_order_dispute_atomic(
  p_order_id UUID,
  p_reason TEXT,
  p_description TEXT,
  p_evidence_paths TEXT[] DEFAULT ARRAY[]::TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_order public.orders%ROWTYPE;
  v_clean_desc TEXT;
  v_dispute_id UUID;
  v_sla_due TIMESTAMPTZ := now() + interval '48 hours';
  v_path TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para abrir una disputa.';
  END IF;

  IF p_reason NOT IN ('not_received', 'damaged', 'not_as_described', 'wrong_item', 'other') THEN
    RAISE EXCEPTION 'Motivo de disputa inválido.';
  END IF;

  v_clean_desc := pg_catalog.btrim(COALESCE(p_description, ''));
  IF pg_catalog.char_length(v_clean_desc) < 10 OR pg_catalog.char_length(v_clean_desc) > 2000 THEN
    RAISE EXCEPTION 'Describe el problema con al menos 10 caracteres (máx. 2000).';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orden no encontrada.';
  END IF;

  IF v_order.buyer_id <> v_uid AND v_order.seller_id <> v_uid THEN
    RAISE EXCEPTION 'Solo el comprador o vendedor pueden abrir una disputa sobre esta orden.';
  END IF;

  IF v_order.status NOT IN ('paid_held', 'shipped', 'delivered_confirmed') THEN
    RAISE EXCEPTION 'No es posible abrir disputa en el estado actual (%).', v_order.status;
  END IF;

  INSERT INTO public.disputes (
    order_id, opened_by, buyer_id, seller_id, reason, description, status, sla_due_at
  )
  VALUES (
    v_order.id, v_uid, v_order.buyer_id, v_order.seller_id, p_reason, v_clean_desc, 'open', v_sla_due
  )
  RETURNING id INTO v_dispute_id;

  UPDATE public.orders
  SET
    status = 'disputed',
    auto_release_at = NULL
  WHERE id = v_order.id;

  IF p_evidence_paths IS NOT NULL AND pg_catalog.array_length(p_evidence_paths, 1) > 0 THEN
    FOREACH v_path IN ARRAY p_evidence_paths
    LOOP
      IF pg_catalog.btrim(COALESCE(v_path, '')) <> '' THEN
        INSERT INTO public.dispute_evidence (dispute_id, submitted_by, note, storage_path)
        VALUES (v_dispute_id, v_uid, 'Evidencia inicial de apertura', pg_catalog.btrim(v_path));
      END IF;
    END LOOP;
  END IF;

  PERFORM private.emit_realtime_broadcast(
    'admin:live',
    'dispute_opened',
    pg_catalog.jsonb_build_object(
      'dispute_id', v_dispute_id,
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'reason', p_reason,
      'sla_due_at', v_sla_due
    )
  );

  RETURN pg_catalog.jsonb_build_object(
    'dispute_id', v_dispute_id,
    'order_id', v_order.id,
    'status', 'open',
    'sla_due_at', v_sla_due
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Ya existe una disputa registrada para esta orden.';
END;
$$;

REVOKE ALL ON FUNCTION public.open_order_dispute_atomic(UUID, TEXT, TEXT, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_order_dispute_atomic(UUID, TEXT, TEXT, TEXT[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.add_dispute_evidence_atomic(
  p_dispute_id UUID,
  p_note TEXT,
  p_storage_path TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_dispute public.disputes%ROWTYPE;
  v_clean_note TEXT;
  v_clean_path TEXT;
  v_ev_id UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  SELECT * INTO v_dispute
  FROM public.disputes
  WHERE id = p_dispute_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Disputa no encontrada.';
  END IF;

  IF v_dispute.buyer_id <> v_uid AND v_dispute.seller_id <> v_uid AND NOT private.is_admin() THEN
    RAISE EXCEPTION 'Sin permisos para aportar evidencia a esta disputa.';
  END IF;

  IF v_dispute.status NOT IN ('open', 'under_review') THEN
    RAISE EXCEPTION 'Esta disputa ya fue resuelta.';
  END IF;

  v_clean_note := pg_catalog.btrim(COALESCE(p_note, ''));
  v_clean_path := NULLIF(pg_catalog.btrim(COALESCE(p_storage_path, '')), '');

  IF v_clean_note = '' AND v_clean_path IS NULL THEN
    RAISE EXCEPTION 'Agrega un comentario o una foto de evidencia.';
  END IF;

  INSERT INTO public.dispute_evidence (dispute_id, submitted_by, note, storage_path)
  VALUES (v_dispute_id, v_uid, pg_catalog.left(v_clean_note, 1000), v_clean_path)
  RETURNING id INTO v_ev_id;

  PERFORM private.emit_realtime_broadcast(
    'admin:live',
    'dispute_updated',
    pg_catalog.jsonb_build_object('dispute_id', v_dispute_id, 'evidence_id', v_ev_id)
  );

  RETURN pg_catalog.jsonb_build_object('evidence_id', v_ev_id, 'dispute_id', v_dispute_id);
END;
$$;

REVOKE ALL ON FUNCTION public.add_dispute_evidence_atomic(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_dispute_evidence_atomic(UUID, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_resolve_dispute_atomic(
  p_dispute_id UUID,
  p_resolution TEXT,
  p_resolution_notes TEXT,
  p_refund_minor BIGINT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_dispute public.disputes%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_clean_notes TEXT;
  v_clearing_acct UUID;
  v_holding_acct UUID;
  v_seller_acct UUID;
  v_seller_code TEXT;
  v_entry_id UUID;
  v_refund_minor BIGINT := 0;
  v_seller_share_minor BIGINT := 0;
  v_group_all_refunded BOOLEAN;
  v_release_result JSONB;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT private.is_admin() THEN
    RAISE EXCEPTION 'Acceso denegado: se requiere rol de administrador.';
  END IF;

  IF p_resolution NOT IN ('release_to_seller', 'refund_buyer', 'partial_refund') THEN
    RAISE EXCEPTION 'Resolución inválida.';
  END IF;

  v_clean_notes := pg_catalog.btrim(COALESCE(p_resolution_notes, ''));
  IF pg_catalog.char_length(v_clean_notes) < 8 THEN
    RAISE EXCEPTION 'Debes redactar una justificación de resolución (mín. 8 caracteres).';
  END IF;

  SELECT * INTO v_dispute
  FROM public.disputes
  WHERE id = p_dispute_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Disputa no encontrada.';
  END IF;

  IF v_dispute.status = 'resolved' THEN
    RAISE EXCEPTION 'Esta disputa ya fue resuelta.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_dispute.order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.status <> 'disputed' THEN
    RAISE EXCEPTION 'La orden asociada no se encuentra en estado disputado.';
  END IF;

  IF p_resolution = 'release_to_seller' THEN
    v_refund_minor := 0;
    v_release_result := private.release_order_funds(
      v_order.id,
      'Resolución de disputa a favor del vendedor — Orden ' || v_order.order_number
    );
    v_entry_id := (v_release_result->>'journal_entry_id')::UUID;
  ELSE
    SELECT id INTO v_clearing_acct
    FROM public.ledger_accounts
    WHERE code = 'platform:gateway_clearing:' || v_order.currency_code;

    SELECT id INTO v_holding_acct
    FROM public.ledger_accounts
    WHERE code = 'platform:protected_holding:' || v_order.currency_code;

    IF p_resolution = 'refund_buyer' THEN
      v_refund_minor := v_order.total_buyer_minor;

      INSERT INTO public.journal_entries (idempotency_key, order_id, entry_type, description)
      VALUES (
        'refund:' || v_order.id::text,
        v_order.id,
        'order_refunded',
        'Reembolso total por disputa resuelta a favor del comprador — Orden ' || v_order.order_number
      )
      RETURNING id INTO v_entry_id;

      INSERT INTO public.postings (journal_entry_id, account_id, currency_code, amount_minor)
      VALUES
        (v_entry_id, v_holding_acct, v_order.currency_code, v_order.total_buyer_minor),
        (v_entry_id, v_clearing_acct, v_order.currency_code, -v_order.total_buyer_minor);
    ELSE
      IF p_refund_minor IS NULL OR p_refund_minor < 1 OR p_refund_minor >= v_order.total_buyer_minor THEN
        RAISE EXCEPTION 'El monto de reembolso parcial debe estar entre $0.01 y menos del total pagado.';
      END IF;

      v_refund_minor := p_refund_minor;
      v_seller_share_minor := v_order.total_buyer_minor - v_refund_minor;
      v_seller_code := 'seller:' || v_order.seller_id::text || ':' || v_order.currency_code;

      INSERT INTO public.ledger_accounts (code, owner_id, account_type, currency_code)
      VALUES (v_seller_code, v_order.seller_id, 'seller_payable', v_order.currency_code)
      ON CONFLICT (code) DO NOTHING;

      SELECT id INTO v_seller_acct
      FROM public.ledger_accounts
      WHERE code = v_seller_code;

      INSERT INTO public.journal_entries (idempotency_key, order_id, entry_type, description)
      VALUES (
        'refund:' || v_order.id::text,
        v_order.id,
        'order_refunded',
        'Reembolso parcial por disputa — Orden ' || v_order.order_number
      )
      RETURNING id INTO v_entry_id;

      INSERT INTO public.postings (journal_entry_id, account_id, currency_code, amount_minor)
      VALUES
        (v_entry_id, v_holding_acct, v_order.currency_code, v_order.total_buyer_minor),
        (v_entry_id, v_clearing_acct, v_order.currency_code, -v_refund_minor),
        (v_entry_id, v_seller_acct, v_order.currency_code, -v_seller_share_minor);
    END IF;

    UPDATE public.orders
    SET
      status = 'refunded',
      auto_release_at = NULL
    WHERE id = v_order.id;

    DELETE FROM public.order_pickup_secrets WHERE order_id = v_order.id;

    SELECT NOT EXISTS (
      SELECT 1 FROM public.orders
      WHERE checkout_group_id = v_order.checkout_group_id
        AND status <> 'refunded'
    ) INTO v_group_all_refunded;

    UPDATE public.checkout_groups
    SET status = CASE
      WHEN v_group_all_refunded AND p_resolution = 'refund_buyer' THEN 'refunded'
      ELSE 'partially_refunded'
    END
    WHERE id = v_order.checkout_group_id;
  END IF;

  UPDATE public.disputes
  SET
    status = 'resolved',
    resolution = p_resolution,
    refund_minor = v_refund_minor,
    resolution_notes = pg_catalog.left(v_clean_notes, 2000),
    resolved_by = v_uid,
    resolved_at = now()
  WHERE id = v_dispute.id;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, reason, metadata)
  VALUES (
    v_uid,
    'dispute_resolved_' || p_resolution,
    'dispute',
    v_dispute.id::text,
    pg_catalog.left(v_clean_notes, 1000),
    pg_catalog.jsonb_build_object(
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'resolution', p_resolution,
      'refund_minor', v_refund_minor,
      'seller_share_minor', v_seller_share_minor,
      'journal_entry_id', v_entry_id
    )
  );

  PERFORM private.emit_realtime_broadcast(
    'admin:live',
    'dispute_resolved',
    pg_catalog.jsonb_build_object(
      'dispute_id', v_dispute.id,
      'order_id', v_order.id,
      'resolution', p_resolution
    )
  );

  RETURN pg_catalog.jsonb_build_object(
    'dispute_id', v_dispute.id,
    'order_id', v_order.id,
    'resolution', p_resolution,
    'refund_minor', v_refund_minor,
    'journal_entry_id', v_entry_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_resolve_dispute_atomic(UUID, TEXT, TEXT, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_resolve_dispute_atomic(UUID, TEXT, TEXT, BIGINT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_moderate_product_atomic(
  p_product_id UUID,
  p_new_status TEXT,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_prod public.products%ROWTYPE;
  v_clean_reason TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT private.is_admin() THEN
    RAISE EXCEPTION 'Acceso denegado: se requiere rol de administrador.';
  END IF;

  IF p_new_status NOT IN ('active', 'archived', 'removed') THEN
    RAISE EXCEPTION 'Estado de moderación inválido.';
  END IF;

  v_clean_reason := pg_catalog.btrim(COALESCE(p_reason, ''));
  IF pg_catalog.char_length(v_clean_reason) < 5 THEN
    RAISE EXCEPTION 'Indica un motivo de moderación (mín. 5 caracteres).';
  END IF;

  SELECT * INTO v_prod
  FROM public.products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Producto no encontrado.';
  END IF;

  UPDATE public.products
  SET status = p_new_status
  WHERE id = v_prod.id;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, reason, metadata)
  VALUES (
    v_uid,
    'product_status_' || p_new_status,
    'product',
    v_prod.id::text,
    pg_catalog.left(v_clean_reason, 1000),
    pg_catalog.jsonb_build_object(
      'previous_status', v_prod.status,
      'new_status', p_new_status,
      'title', v_prod.title,
      'seller_id', v_prod.seller_id
    )
  );

  PERFORM private.emit_realtime_broadcast(
    'admin:live',
    'stats_updated',
    pg_catalog.jsonb_build_object('source', 'product_moderation', 'product_id', v_prod.id)
  );

  RETURN pg_catalog.jsonb_build_object(
    'product_id', v_prod.id,
    'previous_status', v_prod.status,
    'status', p_new_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_moderate_product_atomic(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_moderate_product_atomic(UUID, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_user_governance_atomic(
  p_target_user_id UUID,
  p_role TEXT DEFAULT NULL,
  p_verified_flags JSONB DEFAULT NULL,
  p_is_suspended BOOLEAN DEFAULT NULL,
  p_reason TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_profile public.profiles%ROWTYPE;
  v_current_role TEXT;
  v_admin_count INT;
  v_clean_reason TEXT;
  v_merged_flags JSONB;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT private.is_admin() THEN
    RAISE EXCEPTION 'Acceso denegado: se requiere rol de administrador.';
  END IF;

  v_clean_reason := pg_catalog.btrim(COALESCE(p_reason, ''));
  IF pg_catalog.char_length(v_clean_reason) < 5 THEN
    RAISE EXCEPTION 'Indica un motivo para el registro de auditoría (mín. 5 caracteres).';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = p_target_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Usuario no encontrado.';
  END IF;

  SELECT role INTO v_current_role
  FROM public.user_roles
  WHERE user_id = p_target_user_id
  FOR UPDATE;

  IF p_role IS NOT NULL THEN
    IF p_role NOT IN ('user', 'moderator', 'admin') THEN
      RAISE EXCEPTION 'Rol inválido.';
    END IF;

    IF v_current_role = 'admin' AND p_role <> 'admin' THEN
      SELECT count(*) INTO v_admin_count
      FROM public.user_roles
      WHERE role = 'admin';
      IF v_admin_count <= 1 THEN
        RAISE EXCEPTION 'No puedes quitar el rol de administrador al último admin activo.';
      END IF;
    END IF;

    UPDATE public.user_roles
    SET role = p_role
    WHERE user_id = p_target_user_id;
  END IF;

  IF p_is_suspended IS NOT NULL THEN
    IF p_target_user_id = v_uid AND p_is_suspended = true THEN
      RAISE EXCEPTION 'No puedes suspender tu propia cuenta de administrador.';
    END IF;

    UPDATE public.profiles
    SET is_suspended = p_is_suspended
    WHERE id = p_target_user_id;
  END IF;

  v_merged_flags := COALESCE(v_profile.verified_flags, '{"email": false, "phone": false, "identity": false}'::jsonb);
  IF p_verified_flags IS NOT NULL AND pg_catalog.jsonb_typeof(p_verified_flags) = 'object' THEN
    IF p_verified_flags ? 'email' THEN
      v_merged_flags := v_merged_flags || pg_catalog.jsonb_build_object('email', COALESCE((p_verified_flags->>'email')::BOOLEAN, false));
    END IF;
    IF p_verified_flags ? 'phone' THEN
      v_merged_flags := v_merged_flags || pg_catalog.jsonb_build_object('phone', COALESCE((p_verified_flags->>'phone')::BOOLEAN, false));
    END IF;
    IF p_verified_flags ? 'identity' THEN
      v_merged_flags := v_merged_flags || pg_catalog.jsonb_build_object('identity', COALESCE((p_verified_flags->>'identity')::BOOLEAN, false));
    END IF;

    UPDATE public.profiles
    SET verified_flags = v_merged_flags
    WHERE id = p_target_user_id;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, reason, metadata)
  VALUES (
    v_uid,
    'user_governance_updated',
    'user',
    p_target_user_id::text,
    pg_catalog.left(v_clean_reason, 1000),
    pg_catalog.jsonb_build_object(
      'username', v_profile.username,
      'previous_role', v_current_role,
      'new_role', COALESCE(p_role, v_current_role),
      'verified_flags', v_merged_flags,
      'is_suspended', COALESCE(p_is_suspended, v_profile.is_suspended)
    )
  );

  PERFORM private.emit_realtime_broadcast(
    'admin:live',
    'stats_updated',
    pg_catalog.jsonb_build_object('source', 'user_governance', 'user_id', p_target_user_id)
  );

  RETURN pg_catalog.jsonb_build_object(
    'user_id', p_target_user_id,
    'role', COALESCE(p_role, v_current_role),
    'verified_flags', v_merged_flags,
    'is_suspended', COALESCE(p_is_suspended, v_profile.is_suspended)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_user_governance_atomic(UUID, TEXT, JSONB, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_user_governance_atomic(UUID, TEXT, JSONB, BOOLEAN, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_get_dashboard_snapshot()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total_users INT;
  v_active_products INT;
  v_total_orders INT;
  v_paid_held_orders INT;
  v_disputed_orders INT;
  v_released_orders INT;
  v_open_disputes INT;
  v_overdue_disputes INT;
  v_gmv_minor BIGINT;
  v_holding_minor BIGINT;
  v_fee_rev_minor BIGINT;
  v_flagged_7d INT;
  v_pin_locked INT;
  v_flagged_messages JSONB;
  v_pin_alerts JSONB;
  v_collusion_alerts JSONB;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_admin() THEN
    RAISE EXCEPTION 'Acceso denegado: se requiere rol de administrador.';
  END IF;

  SELECT count(*)::INT INTO v_total_users FROM public.profiles;
  SELECT count(*)::INT INTO v_active_products FROM public.products WHERE status = 'active';
  SELECT count(*)::INT INTO v_total_orders FROM public.orders;
  SELECT count(*)::INT INTO v_paid_held_orders FROM public.orders WHERE status IN ('paid_held', 'shipped', 'delivered_confirmed');
  SELECT count(*)::INT INTO v_disputed_orders FROM public.orders WHERE status = 'disputed';
  SELECT count(*)::INT INTO v_released_orders FROM public.orders WHERE status = 'released';
  SELECT count(*)::INT INTO v_open_disputes FROM public.disputes WHERE status IN ('open', 'under_review');
  SELECT count(*)::INT INTO v_overdue_disputes FROM public.disputes WHERE status IN ('open', 'under_review') AND sla_due_at < now();

  SELECT COALESCE(sum(subtotal_minor), 0)::BIGINT INTO v_gmv_minor
  FROM public.orders
  WHERE status IN ('paid_held', 'shipped', 'delivered_confirmed', 'disputed', 'released');

  SELECT COALESCE(-sum(pt.amount_minor), 0)::BIGINT INTO v_holding_minor
  FROM public.postings pt
  JOIN public.ledger_accounts la ON la.id = pt.account_id
  WHERE la.code = 'platform:protected_holding:USD';

  SELECT COALESCE(-sum(pt.amount_minor), 0)::BIGINT INTO v_fee_rev_minor
  FROM public.postings pt
  JOIN public.ledger_accounts la ON la.id = pt.account_id
  WHERE la.code = 'platform:fee_revenue:USD';

  SELECT count(*)::INT INTO v_flagged_7d
  FROM public.messages
  WHERE flagged_risk = true
    AND created_at >= now() - interval '7 days';

  SELECT count(*)::INT INTO v_pin_locked
  FROM public.orders
  WHERE pickup_pin_attempts >= 3
     OR (pickup_pin_locked_until IS NOT NULL AND pickup_pin_locked_until > now());

  UPDATE public.platform_live_stats
  SET
    total_users = v_total_users,
    active_products = v_active_products,
    open_disputes = v_open_disputes,
    gmv_minor = v_gmv_minor,
    protected_holding_minor = GREATEST(v_holding_minor, 0),
    fee_revenue_minor = GREATEST(v_fee_rev_minor, 0),
    flagged_messages_7d = v_flagged_7d,
    updated_at = now()
  WHERE id = 1;

  SELECT COALESCE(pg_catalog.jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_flagged_messages
  FROM (
    SELECT
      m.id,
      m.chat_id,
      m.body,
      m.created_at,
      pr.username AS sender_username
    FROM public.messages m
    JOIN public.profiles pr ON pr.id = m.sender_id
    WHERE m.flagged_risk = true
    ORDER BY m.created_at DESC
    LIMIT 15
  ) t;

  SELECT COALESCE(pg_catalog.jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_pin_alerts
  FROM (
    SELECT
      o.id AS order_id,
      o.order_number,
      o.pickup_pin_attempts,
      o.pickup_pin_locked_until,
      ps.username AS seller_username,
      pb.username AS buyer_username
    FROM public.orders o
    JOIN public.profiles ps ON ps.id = o.seller_id
    JOIN public.profiles pb ON pb.id = o.buyer_id
    WHERE o.pickup_pin_attempts >= 3
       OR (o.pickup_pin_locked_until IS NOT NULL AND o.pickup_pin_locked_until > now())
    ORDER BY o.updated_at DESC
    LIMIT 15
  ) t;

  SELECT COALESCE(pg_catalog.jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_collusion_alerts
  FROM (
    SELECT
      o.buyer_id,
      o.seller_id,
      pb.username AS buyer_username,
      ps.username AS seller_username,
      count(*)::INT AS orders_7d,
      sum(o.total_buyer_minor)::BIGINT AS total_minor_7d
    FROM public.orders o
    JOIN public.profiles pb ON pb.id = o.buyer_id
    JOIN public.profiles ps ON ps.id = o.seller_id
    WHERE o.created_at >= now() - interval '7 days'
    GROUP BY o.buyer_id, o.seller_id, pb.username, ps.username
    HAVING count(*) >= 3
    ORDER BY count(*) DESC
    LIMIT 10
  ) t;

  RETURN pg_catalog.jsonb_build_object(
    'metrics', pg_catalog.jsonb_build_object(
      'total_users', v_total_users,
      'active_products', v_active_products,
      'total_orders', v_total_orders,
      'paid_held_orders', v_paid_held_orders,
      'disputed_orders', v_disputed_orders,
      'released_orders', v_released_orders,
      'open_disputes', v_open_disputes,
      'overdue_disputes', v_overdue_disputes,
      'gmv_minor', v_gmv_minor,
      'protected_holding_minor', GREATEST(v_holding_minor, 0),
      'fee_revenue_minor', GREATEST(v_fee_rev_minor, 0),
      'flagged_messages_7d', v_flagged_7d,
      'pin_locked_orders', v_pin_locked
    ),
    'alerts', pg_catalog.jsonb_build_object(
      'flagged_messages', v_flagged_messages,
      'pin_lockouts', v_pin_alerts,
      'collusion_pairs', v_collusion_alerts
    ),
    'generated_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_dashboard_snapshot() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_dashboard_snapshot() TO authenticated;
