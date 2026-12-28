-- ============================================================================
-- APEX PRO — Migración 0005: Chat Privado Estilo WhatsApp, Cursores seq,
--            Ofertas Estructuradas Vinculadas a Checkout, Realtime Privado
--            y Bucket Privado chat-media
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.chats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  last_seq BIGINT NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_message_preview TEXT NOT NULL DEFAULT '' CHECK (char_length(last_message_preview) <= 180),
  last_message_sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chats_distinct_parties CHECK (buyer_id <> seller_id),
  CONSTRAINT chats_unique_product_buyer UNIQUE (product_id, buyer_id)
);

CREATE INDEX IF NOT EXISTS idx_chats_buyer_last ON public.chats(buyer_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_chats_seller_last ON public.chats(seller_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_chats_order_id ON public.chats(order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_chats_product_id ON public.chats(product_id);

DROP TRIGGER IF EXISTS trg_chats_updated_at ON public.chats;
CREATE TRIGGER trg_chats_updated_at
  BEFORE UPDATE ON public.chats
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TABLE IF NOT EXISTS public.chat_participants (
  chat_id UUID NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('buyer', 'seller')),
  delivered_up_to_seq BIGINT NOT NULL DEFAULT 0 CHECK (delivered_up_to_seq >= 0),
  read_up_to_seq BIGINT NOT NULL DEFAULT 0 CHECK (read_up_to_seq >= 0),
  muted BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (chat_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_participants_user_chat
  ON public.chat_participants(user_id, chat_id);

DROP TRIGGER IF EXISTS trg_chat_participants_updated_at ON public.chat_participants;
CREATE TRIGGER trg_chat_participants_updated_at
  BEFORE UPDATE ON public.chat_participants
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE OR REPLACE FUNCTION private.is_chat_member(p_chat_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.chat_participants cp
    WHERE cp.chat_id = p_chat_id
      AND cp.user_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION private.is_chat_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_chat_member(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.emit_realtime_broadcast(
  p_topic TEXT,
  p_event TEXT,
  p_payload JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM realtime.send(p_payload, p_event, p_topic, true);
EXCEPTION
  WHEN undefined_function OR undefined_table OR insufficient_privilege THEN
    NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.emit_realtime_broadcast(TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id UUID NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  seq BIGINT NOT NULL CHECK (seq > 0),
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  client_msg_id UUID UNIQUE NOT NULL,
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (
    message_type IN ('text', 'image', 'offer', 'system_event')
  ),
  body TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 2000),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  flagged_risk BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT messages_chat_seq_unique UNIQUE (chat_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_messages_chat_seq_desc ON public.messages(chat_id, seq DESC);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON public.messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_flagged_risk ON public.messages(created_at DESC) WHERE flagged_risk = true;

CREATE TABLE IF NOT EXISTS public.chat_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id UUID NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  message_id UUID UNIQUE REFERENCES public.messages(id) ON DELETE SET NULL,
  proposer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency_code TEXT NOT NULL DEFAULT 'USD' CHECK (currency_code ~ '^[A-Z]{3}$'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'accepted', 'rejected', 'countered', 'expired', 'converted')
  ),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '48 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chat_offers_distinct_parties CHECK (proposer_id <> recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_offers_chat_id ON public.chat_offers(chat_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_offers_product_id ON public.chat_offers(product_id);

DROP TRIGGER IF EXISTS trg_chat_offers_updated_at ON public.chat_offers;
CREATE TRIGGER trg_chat_offers_updated_at
  BEFORE UPDATE ON public.chat_offers
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chats FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.chats FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.chats TO authenticated;

DROP POLICY IF EXISTS "chats_select_member_or_admin" ON public.chats;
CREATE POLICY "chats_select_member_or_admin"
  ON public.chats
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_chat_member(id))
    OR (SELECT private.is_admin())
  );

ALTER TABLE public.chat_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_participants FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.chat_participants FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.chat_participants TO authenticated;

DROP POLICY IF EXISTS "chat_participants_select_member_or_admin" ON public.chat_participants;
CREATE POLICY "chat_participants_select_member_or_admin"
  ON public.chat_participants
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_chat_member(chat_id))
    OR (SELECT private.is_admin())
  );

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.messages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.messages TO authenticated;

DROP POLICY IF EXISTS "messages_select_member_or_admin" ON public.messages;
CREATE POLICY "messages_select_member_or_admin"
  ON public.messages
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_chat_member(chat_id))
    OR (SELECT private.is_admin())
  );

ALTER TABLE public.chat_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_offers FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.chat_offers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.chat_offers TO authenticated;

DROP POLICY IF EXISTS "chat_offers_select_member_or_admin" ON public.chat_offers;
CREATE POLICY "chat_offers_select_member_or_admin"
  ON public.chat_offers
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_chat_member(chat_id))
    OR (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS "realtime_chat_inbox_select" ON realtime.messages;
CREATE POLICY "realtime_chat_inbox_select"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    (
      pg_catalog.split_part(realtime.topic(), ':', 1) = 'chat'
      AND pg_catalog.split_part(realtime.topic(), ':', 2) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      AND (SELECT private.is_chat_member((pg_catalog.split_part(realtime.topic(), ':', 2))::UUID))
    )
    OR (
      pg_catalog.split_part(realtime.topic(), ':', 1) = 'user_inbox'
      AND pg_catalog.split_part(realtime.topic(), ':', 2) = (SELECT auth.uid())::text
    )
  );

DROP POLICY IF EXISTS "realtime_chat_ephemeral_insert" ON realtime.messages;
CREATE POLICY "realtime_chat_ephemeral_insert"
  ON realtime.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    extension IN ('broadcast', 'presence')
    AND pg_catalog.split_part(realtime.topic(), ':', 1) = 'chat'
    AND pg_catalog.split_part(realtime.topic(), ':', 2) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND (SELECT private.is_chat_member((pg_catalog.split_part(realtime.topic(), ':', 2))::UUID))
  );

CREATE OR REPLACE FUNCTION public.get_or_create_chat_atomic(
  p_product_id UUID,
  p_order_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_product RECORD;
  v_order RECORD;
  v_buyer_id UUID;
  v_seller_id UUID;
  v_chat_id UUID;
  v_created BOOLEAN := false;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para abrir una conversación.';
  END IF;

  IF p_order_id IS NOT NULL THEN
    SELECT id, buyer_id, seller_id INTO v_order
    FROM public.orders
    WHERE id = p_order_id;

    IF NOT FOUND OR (v_order.buyer_id <> v_uid AND v_order.seller_id <> v_uid) THEN
      RAISE EXCEPTION 'Orden no encontrada o sin permisos para abrir chat.';
    END IF;

    v_buyer_id := v_order.buyer_id;
    v_seller_id := v_order.seller_id;

    IF p_product_id IS NULL THEN
      SELECT oi.product_id INTO p_product_id
      FROM public.order_items oi
      WHERE oi.order_id = p_order_id
      LIMIT 1;
    END IF;
  END IF;

  SELECT id, seller_id, status INTO v_product
  FROM public.products
  WHERE id = p_product_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El producto no existe.';
  END IF;

  IF p_order_id IS NULL THEN
    IF v_product.seller_id = v_uid THEN
      RAISE EXCEPTION 'No puedes iniciar una conversación contigo mismo sobre tu propia publicación.';
    END IF;
    IF v_product.status NOT IN ('active', 'reserved', 'sold') THEN
      RAISE EXCEPTION 'Esta publicación no admite mensajes actualmente.';
    END IF;
    v_buyer_id := v_uid;
    v_seller_id := v_product.seller_id;
  END IF;

  SELECT id INTO v_chat_id
  FROM public.chats
  WHERE product_id = p_product_id
    AND buyer_id = v_buyer_id;

  IF v_chat_id IS NULL THEN
    INSERT INTO public.chats (product_id, buyer_id, seller_id, order_id)
    VALUES (p_product_id, v_buyer_id, v_seller_id, p_order_id)
    ON CONFLICT (product_id, buyer_id) DO UPDATE
      SET order_id = COALESCE(EXCLUDED.order_id, public.chats.order_id)
    RETURNING id INTO v_chat_id;

    INSERT INTO public.chat_participants (chat_id, user_id, role)
    VALUES
      (v_chat_id, v_buyer_id, 'buyer'),
      (v_chat_id, v_seller_id, 'seller')
    ON CONFLICT (chat_id, user_id) DO NOTHING;

    v_created := true;
  ELSIF p_order_id IS NOT NULL THEN
    UPDATE public.chats
    SET order_id = p_order_id
    WHERE id = v_chat_id
      AND order_id IS DISTINCT FROM p_order_id;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'chat_id', v_chat_id,
    'created', v_created,
    'buyer_id', v_buyer_id,
    'seller_id', v_seller_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_or_create_chat_atomic(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_chat_atomic(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.send_chat_message_atomic(
  p_chat_id UUID,
  p_client_msg_id UUID,
  p_message_type TEXT DEFAULT 'text',
  p_body TEXT DEFAULT '',
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_chat public.chats%ROWTYPE;
  v_existing public.messages%ROWTYPE;
  v_msg public.messages%ROWTYPE;
  v_clean_body TEXT;
  v_preview TEXT;
  v_recipient_id UUID;
  v_flagged BOOLEAN := false;
  v_next_seq BIGINT;
  v_msg_json JSONB;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  IF p_client_msg_id IS NULL THEN
    RAISE EXCEPTION 'Se requiere client_msg_id para envío idempotente.';
  END IF;

  IF p_message_type NOT IN ('text', 'image') THEN
    RAISE EXCEPTION 'Tipo de mensaje no permitido desde este endpoint.';
  END IF;

  SELECT * INTO v_existing
  FROM public.messages
  WHERE client_msg_id = p_client_msg_id;

  IF FOUND THEN
    IF v_existing.sender_id <> v_uid OR v_existing.chat_id <> p_chat_id THEN
      RAISE EXCEPTION 'Conflicto de identificador de mensaje.';
    END IF;
    RETURN pg_catalog.to_jsonb(v_existing);
  END IF;

  SELECT * INTO v_chat
  FROM public.chats
  WHERE id = p_chat_id
  FOR UPDATE;

  IF NOT FOUND OR (v_chat.buyer_id <> v_uid AND v_chat.seller_id <> v_uid) THEN
    RAISE EXCEPTION 'Conversación no encontrada o sin permisos.';
  END IF;

  v_clean_body := pg_catalog.btrim(COALESCE(p_body, ''));
  IF p_message_type = 'text' AND pg_catalog.char_length(v_clean_body) = 0 THEN
    RAISE EXCEPTION 'El mensaje de texto no puede estar vacío.';
  END IF;
  IF pg_catalog.char_length(v_clean_body) > 2000 THEN
    RAISE EXCEPTION 'El mensaje supera el máximo de 2000 caracteres.';
  END IF;

  IF p_message_type = 'image' AND COALESCE(p_payload->>'storage_path', '') = '' THEN
    RAISE EXCEPTION 'Falta la ruta privada de la imagen (storage_path).';
  END IF;

  IF v_clean_body ~* '(https?://|www\.|wa\.me|whatsapp|telegram|t\.me|cvv|c[oó]digo\s+de\s+seguridad|link\s+de\s+pago|soporte\s+apex|\+?[0-9][0-9\s\-]{7,}[0-9])' THEN
    v_flagged := true;
  END IF;

  v_next_seq := v_chat.last_seq + 1;
  v_preview := CASE
    WHEN p_message_type = 'image' THEN '📷 Imagen' || CASE WHEN v_clean_body <> '' THEN ': ' || pg_catalog.left(v_clean_body, 140) ELSE '' END
    ELSE pg_catalog.left(v_clean_body, 160)
  END;

  INSERT INTO public.messages (
    chat_id, seq, sender_id, client_msg_id, message_type, body, payload, flagged_risk
  )
  VALUES (
    p_chat_id, v_next_seq, v_uid, p_client_msg_id, p_message_type, v_clean_body, COALESCE(p_payload, '{}'::jsonb), v_flagged
  )
  RETURNING * INTO v_msg;

  UPDATE public.chats
  SET
    last_seq = v_next_seq,
    last_message_at = v_msg.created_at,
    last_message_preview = v_preview,
    last_message_sender_id = v_uid
  WHERE id = p_chat_id;

  UPDATE public.chat_participants
  SET
    delivered_up_to_seq = GREATEST(delivered_up_to_seq, v_next_seq),
    read_up_to_seq = GREATEST(read_up_to_seq, v_next_seq)
  WHERE chat_id = p_chat_id
    AND user_id = v_uid;

  v_recipient_id := CASE WHEN v_chat.buyer_id = v_uid THEN v_chat.seller_id ELSE v_chat.buyer_id END;
  v_msg_json := pg_catalog.to_jsonb(v_msg);

  PERFORM private.emit_realtime_broadcast('chat:' || p_chat_id::text, 'new_message', v_msg_json);
  PERFORM private.emit_realtime_broadcast(
    'user_inbox:' || v_recipient_id::text,
    'inbox_update',
    pg_catalog.jsonb_build_object(
      'chat_id', p_chat_id,
      'last_seq', v_next_seq,
      'last_message_at', v_msg.created_at,
      'last_message_preview', v_preview,
      'sender_id', v_uid
    )
  );

  RETURN v_msg_json;
END;
$$;

REVOKE ALL ON FUNCTION public.send_chat_message_atomic(UUID, UUID, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_chat_message_atomic(UUID, UUID, TEXT, TEXT, JSONB) TO authenticated;

CREATE OR REPLACE FUNCTION public.advance_chat_cursor_atomic(
  p_chat_id UUID,
  p_delivered_seq BIGINT DEFAULT NULL,
  p_read_seq BIGINT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_max_seq BIGINT;
  v_new_delivered BIGINT;
  v_new_read BIGINT;
  v_part public.chat_participants%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  SELECT last_seq INTO v_max_seq
  FROM public.chats
  WHERE id = p_chat_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversación no encontrada.';
  END IF;

  SELECT * INTO v_part
  FROM public.chat_participants
  WHERE chat_id = p_chat_id
    AND user_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sin permisos en esta conversación.';
  END IF;

  v_new_read := LEAST(GREATEST(v_part.read_up_to_seq, COALESCE(p_read_seq, 0)), v_max_seq);
  v_new_delivered := LEAST(GREATEST(v_part.delivered_up_to_seq, COALESCE(p_delivered_seq, 0), v_new_read), v_max_seq);

  IF v_new_delivered > v_part.delivered_up_to_seq OR v_new_read > v_part.read_up_to_seq THEN
    UPDATE public.chat_participants
    SET
      delivered_up_to_seq = v_new_delivered,
      read_up_to_seq = v_new_read
    WHERE chat_id = p_chat_id
      AND user_id = v_uid;

    PERFORM private.emit_realtime_broadcast(
      'chat:' || p_chat_id::text,
      'cursor_updated',
      pg_catalog.jsonb_build_object(
        'chat_id', p_chat_id,
        'user_id', v_uid,
        'delivered_up_to_seq', v_new_delivered,
        'read_up_to_seq', v_new_read
      )
    );
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'chat_id', p_chat_id,
    'delivered_up_to_seq', v_new_delivered,
    'read_up_to_seq', v_new_read
  );
END;
$$;

REVOKE ALL ON FUNCTION public.advance_chat_cursor_atomic(UUID, BIGINT, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.advance_chat_cursor_atomic(UUID, BIGINT, BIGINT) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_chat_offer_atomic(
  p_chat_id UUID,
  p_client_msg_id UUID,
  p_amount_minor BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_chat public.chats%ROWTYPE;
  v_product RECORD;
  v_min_allowed BIGINT;
  v_recipient_id UUID;
  v_next_seq BIGINT;
  v_offer_id UUID;
  v_msg public.messages%ROWTYPE;
  v_preview TEXT;
  v_expires_at TIMESTAMPTZ := now() + interval '48 hours';
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  SELECT * INTO v_chat
  FROM public.chats
  WHERE id = p_chat_id
  FOR UPDATE;

  IF NOT FOUND OR (v_chat.buyer_id <> v_uid AND v_chat.seller_id <> v_uid) THEN
    RAISE EXCEPTION 'Conversación no encontrada o sin permisos.';
  END IF;

  SELECT id, title, price_minor, currency_code, status, stock_qty INTO v_product
  FROM public.products
  WHERE id = v_chat.product_id;

  IF NOT FOUND OR v_product.status <> 'active' OR v_product.stock_qty < 1 THEN
    RAISE EXCEPTION 'Este artículo ya no está disponible para ofertas.';
  END IF;

  v_min_allowed := GREATEST(100, pg_catalog.round(v_product.price_minor * 0.60)::BIGINT);
  IF p_amount_minor IS NULL OR p_amount_minor < v_min_allowed THEN
    RAISE EXCEPTION 'La oferta mínima permitida es el 60%% del precio publicado.';
  END IF;

  IF p_amount_minor >= v_product.price_minor THEN
    RAISE EXCEPTION 'Tu oferta debe ser menor al precio publicado; si deseas comprarlo al precio actual usa Pago Protegido.';
  END IF;

  v_recipient_id := CASE WHEN v_chat.buyer_id = v_uid THEN v_chat.seller_id ELSE v_chat.buyer_id END;

  UPDATE public.chat_offers
  SET status = 'expired'
  WHERE chat_id = p_chat_id
    AND status = 'pending';

  v_offer_id := gen_random_uuid();
  v_next_seq := v_chat.last_seq + 1;
  v_preview := '🏷️ Oferta: $' || pg_catalog.to_char(p_amount_minor::numeric / 100.0, 'FM999999990.00');

  INSERT INTO public.messages (
    chat_id, seq, sender_id, client_msg_id, message_type, body, payload
  )
  VALUES (
    p_chat_id,
    v_next_seq,
    v_uid,
    COALESCE(p_client_msg_id, gen_random_uuid()),
    'offer',
    v_preview,
    pg_catalog.jsonb_build_object(
      'offer_id', v_offer_id,
      'amount_minor', p_amount_minor,
      'original_price_minor', v_product.price_minor,
      'currency_code', v_product.currency_code,
      'proposer_id', v_uid,
      'recipient_id', v_recipient_id,
      'status', 'pending',
      'expires_at', v_expires_at
    )
  )
  RETURNING * INTO v_msg;

  INSERT INTO public.chat_offers (
    id, chat_id, product_id, message_id, proposer_id, recipient_id,
    amount_minor, currency_code, status, expires_at
  )
  VALUES (
    v_offer_id, p_chat_id, v_chat.product_id, v_msg.id, v_uid, v_recipient_id,
    p_amount_minor, v_product.currency_code, 'pending', v_expires_at
  );

  UPDATE public.chats
  SET
    last_seq = v_next_seq,
    last_message_at = v_msg.created_at,
    last_message_preview = v_preview,
    last_message_sender_id = v_uid
  WHERE id = p_chat_id;

  UPDATE public.chat_participants
  SET
    delivered_up_to_seq = GREATEST(delivered_up_to_seq, v_next_seq),
    read_up_to_seq = GREATEST(read_up_to_seq, v_next_seq)
  WHERE chat_id = p_chat_id
    AND user_id = v_uid;

  PERFORM private.emit_realtime_broadcast('chat:' || p_chat_id::text, 'new_message', pg_catalog.to_jsonb(v_msg));
  PERFORM private.emit_realtime_broadcast(
    'user_inbox:' || v_recipient_id::text,
    'inbox_update',
    pg_catalog.jsonb_build_object(
      'chat_id', p_chat_id,
      'last_seq', v_next_seq,
      'last_message_at', v_msg.created_at,
      'last_message_preview', v_preview,
      'sender_id', v_uid
    )
  );

  RETURN pg_catalog.jsonb_build_object(
    'offer_id', v_offer_id,
    'message', pg_catalog.to_jsonb(v_msg)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_chat_offer_atomic(UUID, UUID, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_chat_offer_atomic(UUID, UUID, BIGINT) TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_chat_offer_atomic(
  p_offer_id UUID,
  p_action TEXT,
  p_counter_amount_minor BIGINT DEFAULT NULL,
  p_client_msg_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_offer public.chat_offers%ROWTYPE;
  v_chat public.chats%ROWTYPE;
  v_product RECORD;
  v_min_allowed BIGINT;
  v_next_seq BIGINT;
  v_new_offer_id UUID;
  v_sys_msg public.messages%ROWTYPE;
  v_other_id UUID;
  v_preview TEXT;
  v_new_status TEXT;
  v_expires_at TIMESTAMPTZ := now() + interval '48 hours';
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  IF p_action NOT IN ('accept', 'reject', 'counter') THEN
    RAISE EXCEPTION 'Acción de oferta inválida.';
  END IF;

  SELECT * INTO v_offer
  FROM public.chat_offers
  WHERE id = p_offer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Oferta no encontrada.';
  END IF;

  IF v_offer.recipient_id <> v_uid THEN
    RAISE EXCEPTION 'Solo el destinatario de la oferta puede responderla.';
  END IF;

  IF v_offer.status <> 'pending' THEN
    RAISE EXCEPTION 'Esta oferta ya fue procesada (estado: %).', v_offer.status;
  END IF;

  IF v_offer.expires_at <= now() THEN
    UPDATE public.chat_offers SET status = 'expired' WHERE id = v_offer.id;
    RAISE EXCEPTION 'Esta oferta expiró.';
  END IF;

  SELECT * INTO v_chat
  FROM public.chats
  WHERE id = v_offer.chat_id
  FOR UPDATE;

  SELECT id, price_minor, currency_code, status, stock_qty INTO v_product
  FROM public.products
  WHERE id = v_offer.product_id;

  v_other_id := v_offer.proposer_id;
  v_new_status := CASE p_action
    WHEN 'accept' THEN 'accepted'
    WHEN 'reject' THEN 'rejected'
    ELSE 'countered'
  END;

  UPDATE public.chat_offers
  SET status = v_new_status
  WHERE id = v_offer.id;

  IF v_offer.message_id IS NOT NULL THEN
    UPDATE public.messages
    SET payload = payload || pg_catalog.jsonb_build_object('status', v_new_status)
    WHERE id = v_offer.message_id;
  END IF;

  PERFORM private.emit_realtime_broadcast(
    'chat:' || v_chat.id::text,
    'offer_updated',
    pg_catalog.jsonb_build_object(
      'offer_id', v_offer.id,
      'message_id', v_offer.message_id,
      'status', v_new_status
    )
  );

  v_next_seq := v_chat.last_seq + 1;

  IF p_action = 'counter' THEN
    v_min_allowed := GREATEST(100, pg_catalog.round(v_product.price_minor * 0.60)::BIGINT);
    IF p_counter_amount_minor IS NULL OR p_counter_amount_minor < v_min_allowed OR p_counter_amount_minor >= v_product.price_minor THEN
      RAISE EXCEPTION 'La contraoferta debe estar entre el 60%% y menos del 100%% del precio publicado.';
    END IF;

    v_new_offer_id := gen_random_uuid();
    v_preview := '🔄 Contraoferta: $' || pg_catalog.to_char(p_counter_amount_minor::numeric / 100.0, 'FM999999990.00');

    INSERT INTO public.messages (
      chat_id, seq, sender_id, client_msg_id, message_type, body, payload
    )
    VALUES (
      v_chat.id,
      v_next_seq,
      v_uid,
      COALESCE(p_client_msg_id, gen_random_uuid()),
      'offer',
      v_preview,
      pg_catalog.jsonb_build_object(
        'offer_id', v_new_offer_id,
        'amount_minor', p_counter_amount_minor,
        'original_price_minor', v_product.price_minor,
        'currency_code', v_product.currency_code,
        'proposer_id', v_uid,
        'recipient_id', v_other_id,
        'status', 'pending',
        'expires_at', v_expires_at,
        'is_counter', true
      )
    )
    RETURNING * INTO v_sys_msg;

    INSERT INTO public.chat_offers (
      id, chat_id, product_id, message_id, proposer_id, recipient_id,
      amount_minor, currency_code, status, expires_at
    )
    VALUES (
      v_new_offer_id, v_chat.id, v_offer.product_id, v_sys_msg.id, v_uid, v_other_id,
      p_counter_amount_minor, v_product.currency_code, 'pending', v_expires_at
    );
  ELSE
    v_preview := CASE p_action
      WHEN 'accept' THEN '✅ Oferta aceptada por $' || pg_catalog.to_char(v_offer.amount_minor::numeric / 100.0, 'FM999999990.00')
      ELSE '❌ Oferta rechazada'
    END;

    INSERT INTO public.messages (
      chat_id, seq, sender_id, client_msg_id, message_type, body, payload
    )
    VALUES (
      v_chat.id,
      v_next_seq,
      v_uid,
      COALESCE(p_client_msg_id, gen_random_uuid()),
      'system_event',
      v_preview,
      pg_catalog.jsonb_build_object(
        'event', 'offer_' || v_new_status,
        'offer_id', v_offer.id,
        'amount_minor', v_offer.amount_minor
      )
    )
    RETURNING * INTO v_sys_msg;
  END IF;

  UPDATE public.chats
  SET
    last_seq = v_next_seq,
    last_message_at = v_sys_msg.created_at,
    last_message_preview = v_preview,
    last_message_sender_id = v_uid
  WHERE id = v_chat.id;

  UPDATE public.chat_participants
  SET
    delivered_up_to_seq = GREATEST(delivered_up_to_seq, v_next_seq),
    read_up_to_seq = GREATEST(read_up_to_seq, v_next_seq)
  WHERE chat_id = v_chat.id
    AND user_id = v_uid;

  PERFORM private.emit_realtime_broadcast('chat:' || v_chat.id::text, 'new_message', pg_catalog.to_jsonb(v_sys_msg));
  PERFORM private.emit_realtime_broadcast(
    'user_inbox:' || v_other_id::text,
    'inbox_update',
    pg_catalog.jsonb_build_object(
      'chat_id', v_chat.id,
      'last_seq', v_next_seq,
      'last_message_at', v_sys_msg.created_at,
      'last_message_preview', v_preview,
      'sender_id', v_uid
    )
  );

  RETURN pg_catalog.jsonb_build_object(
    'offer_id', v_offer.id,
    'status', v_new_status,
    'counter_offer_id', v_new_offer_id,
    'message', pg_catalog.to_jsonb(v_sys_msg)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.respond_chat_offer_atomic(UUID, TEXT, BIGINT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_chat_offer_atomic(UUID, TEXT, BIGINT, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_offer_checkout_atomic(
  p_offer_id UUID,
  p_delivery_mode TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_offer public.chat_offers%ROWTYPE;
  v_chat public.chats%ROWTYPE;
  v_product RECORD;
  v_cover_thumb TEXT;
  v_cover_full TEXT;
  v_seller_fee_minor BIGINT;
  v_buyer_fee_minor BIGINT;
  v_total_buyer_minor BIGINT;
  v_seller_net_minor BIGINT;
  v_group_id UUID;
  v_order_id UUID;
  v_order_number TEXT;
  v_next_seq BIGINT;
  v_sys_msg public.messages%ROWTYPE;
  v_preview TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  IF p_delivery_mode NOT IN ('pickup', 'shipping') THEN
    RAISE EXCEPTION 'Modalidad inválida (usa pickup o shipping).';
  END IF;

  SELECT * INTO v_offer
  FROM public.chat_offers
  WHERE id = p_offer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Oferta no encontrada.';
  END IF;

  SELECT * INTO v_chat
  FROM public.chats
  WHERE id = v_offer.chat_id
  FOR UPDATE;

  IF v_chat.buyer_id <> v_uid THEN
    RAISE EXCEPTION 'Solo el comprador puede iniciar el pago de esta oferta aceptada.';
  END IF;

  IF v_offer.status <> 'accepted' OR v_offer.order_id IS NOT NULL THEN
    RAISE EXCEPTION 'Esta oferta no está disponible para checkout (estado: %).', v_offer.status;
  END IF;

  SELECT * INTO v_product
  FROM public.products
  WHERE id = v_offer.product_id
  FOR UPDATE;

  IF NOT FOUND OR v_product.status <> 'active' OR v_product.stock_qty < 1 THEN
    RAISE EXCEPTION 'El producto ya no tiene stock disponible.';
  END IF;

  IF v_product.delivery_mode <> 'both' AND v_product.delivery_mode <> p_delivery_mode THEN
    RAISE EXCEPTION 'La modalidad de entrega elegida no es compatible con este producto.';
  END IF;

  v_seller_fee_minor := LEAST(pg_catalog.round(v_offer.amount_minor * 0.06)::BIGINT, 2500);
  v_buyer_fee_minor := LEAST(pg_catalog.round(v_offer.amount_minor * 0.05)::BIGINT + 50, 2500);
  v_total_buyer_minor := v_offer.amount_minor + v_buyer_fee_minor;
  v_seller_net_minor := v_offer.amount_minor - v_seller_fee_minor;

  INSERT INTO public.checkout_groups (buyer_id, total_buyer_minor, currency_code, status)
  VALUES (v_uid, v_total_buyer_minor, v_offer.currency_code, 'pending_payment')
  RETURNING id INTO v_group_id;

  v_order_number := 'APX-' || pg_catalog.to_char(now(), 'YYMMDD') || '-' ||
    pg_catalog.upper(pg_catalog.substr(pg_catalog.encode(extensions.gen_random_bytes(3), 'hex'), 1, 6));

  INSERT INTO public.orders (
    order_number, checkout_group_id, buyer_id, seller_id,
    subtotal_minor, buyer_fee_minor, seller_fee_minor,
    total_buyer_minor, seller_net_minor, currency_code, delivery_mode, status
  )
  VALUES (
    v_order_number, v_group_id, v_chat.buyer_id, v_chat.seller_id,
    v_offer.amount_minor, v_buyer_fee_minor, v_seller_fee_minor,
    v_total_buyer_minor, v_seller_net_minor, v_offer.currency_code, p_delivery_mode, 'pending_payment'
  )
  RETURNING id INTO v_order_id;

  SELECT pm.thumb_url, pm.full_url INTO v_cover_thumb, v_cover_full
  FROM public.product_media pm
  WHERE pm.product_id = v_product.id
  ORDER BY (pm.media_type = 'image') DESC, pm.sort_order ASC
  LIMIT 1;

  INSERT INTO public.order_items (
    order_id, product_id, quantity, unit_price_minor, line_total_minor, product_snapshot
  )
  VALUES (
    v_order_id,
    v_product.id,
    1,
    v_offer.amount_minor,
    v_offer.amount_minor,
    pg_catalog.jsonb_build_object(
      'slug', v_product.slug,
      'title', v_product.title,
      'brand', v_product.brand,
      'condition', v_product.condition,
      'city', v_product.city,
      'cover_thumb_url', v_cover_thumb,
      'cover_full_url', v_cover_full,
      'negotiated_offer_id', v_offer.id
    )
  );

  UPDATE public.products
  SET
    stock_qty = stock_qty - 1,
    status = CASE WHEN stock_qty - 1 = 0 THEN 'reserved' ELSE status END
  WHERE id = v_product.id;

  UPDATE public.chat_offers
  SET
    status = 'converted',
    order_id = v_order_id
  WHERE id = v_offer.id;

  IF v_offer.message_id IS NOT NULL THEN
    UPDATE public.messages
    SET payload = payload || pg_catalog.jsonb_build_object('status', 'converted', 'order_id', v_order_id)
    WHERE id = v_offer.message_id;
  END IF;

  v_next_seq := v_chat.last_seq + 1;
  v_preview := '🛡️ Orden ' || v_order_number || ' creada con Pago Protegido';

  INSERT INTO public.messages (
    chat_id, seq, sender_id, client_msg_id, message_type, body, payload
  )
  VALUES (
    v_chat.id,
    v_next_seq,
    v_uid,
    gen_random_uuid(),
    'system_event',
    v_preview,
    pg_catalog.jsonb_build_object(
      'event', 'order_created',
      'order_id', v_order_id,
      'order_number', v_order_number,
      'offer_id', v_offer.id
    )
  )
  RETURNING * INTO v_sys_msg;

  UPDATE public.chats
  SET
    order_id = v_order_id,
    last_seq = v_next_seq,
    last_message_at = v_sys_msg.created_at,
    last_message_preview = v_preview,
    last_message_sender_id = v_uid
  WHERE id = v_chat.id;

  PERFORM private.emit_realtime_broadcast(
    'chat:' || v_chat.id::text,
    'offer_updated',
    pg_catalog.jsonb_build_object('offer_id', v_offer.id, 'message_id', v_offer.message_id, 'status', 'converted', 'order_id', v_order_id)
  );
  PERFORM private.emit_realtime_broadcast('chat:' || v_chat.id::text, 'new_message', pg_catalog.to_jsonb(v_sys_msg));
  PERFORM private.emit_realtime_broadcast(
    'user_inbox:' || v_chat.seller_id::text,
    'inbox_update',
    pg_catalog.jsonb_build_object(
      'chat_id', v_chat.id,
      'last_seq', v_next_seq,
      'last_message_at', v_sys_msg.created_at,
      'last_message_preview', v_preview,
      'sender_id', v_uid
    )
  );

  RETURN pg_catalog.jsonb_build_object(
    'checkout_group_id', v_group_id,
    'order_id', v_order_id,
    'order_number', v_order_number,
    'total_buyer_minor', v_total_buyer_minor
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_offer_checkout_atomic(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_offer_checkout_atomic(UUID, TEXT) TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat-media',
  'chat-media',
  false,
  5242880,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "chat_media_member_upload" ON storage.objects;
DROP POLICY IF EXISTS "chat_media_member_read" ON storage.objects;

CREATE POLICY "chat_media_member_upload"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'chat-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
    AND (SELECT private.is_chat_member(((storage.foldername(name))[1])::UUID))
  );

CREATE POLICY "chat_media_member_read"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'chat-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND (
      (SELECT private.is_chat_member(((storage.foldername(name))[1])::UUID))
      OR (SELECT private.is_admin())
    )
  );
