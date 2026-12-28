-- ============================================================================
-- APEX PRO — Migración 0004b: Protección Anti-Fuerza Bruta en PIN Presencial
-- ============================================================================

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS pickup_pin_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (pickup_pin_attempts >= 0),
  ADD COLUMN IF NOT EXISTS pickup_pin_locked_until TIMESTAMPTZ;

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
  v_next_attempts SMALLINT;
  v_locked_until TIMESTAMPTZ;
  v_release_result JSONB;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida.';
  END IF;

  v_clean_pin := pg_catalog.btrim(COALESCE(p_pin, ''));
  IF v_clean_pin !~ '^[0-9]{6}$' THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'invalid_format',
      'error', 'El PIN debe tener exactamente 6 dígitos numéricos.'
    );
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

  IF v_order.pickup_pin_locked_until IS NOT NULL AND v_order.pickup_pin_locked_until > now() THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'locked',
      'error', 'Demasiados intentos fallidos. Espera 15 minutos antes de volver a intentar.',
      'locked_until', v_order.pickup_pin_locked_until,
      'remaining_attempts', 0
    );
  END IF;

  IF v_order.pickup_pin_locked_until IS NOT NULL AND v_order.pickup_pin_locked_until <= now() THEN
    v_order.pickup_pin_attempts := 0;
  END IF;

  v_computed_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_order.id::text || ':' || v_clean_pin, 'UTF8'), 'sha256'),
    'hex'
  );

  IF v_order.pickup_code_hash IS NULL OR v_computed_hash <> v_order.pickup_code_hash THEN
    v_next_attempts := v_order.pickup_pin_attempts + 1;
    IF v_next_attempts >= 5 THEN
      v_locked_until := now() + interval '15 minutes';
      UPDATE public.orders
      SET
        pickup_pin_attempts = v_next_attempts,
        pickup_pin_locked_until = v_locked_until
      WHERE id = v_order.id;

      RETURN pg_catalog.jsonb_build_object(
        'ok', false,
        'code', 'locked',
        'error', 'PIN incorrecto. Verificación bloqueada por 15 minutos tras 5 intentos fallidos.',
        'locked_until', v_locked_until,
        'remaining_attempts', 0
      );
    ELSE
      UPDATE public.orders
      SET
        pickup_pin_attempts = v_next_attempts,
        pickup_pin_locked_until = NULL
      WHERE id = v_order.id;

      RETURN pg_catalog.jsonb_build_object(
        'ok', false,
        'code', 'invalid_pin',
        'error', 'PIN incorrecto. Te quedan ' || (5 - v_next_attempts)::text || ' intento(s).',
        'remaining_attempts', 5 - v_next_attempts
      );
    END IF;
  END IF;

  UPDATE public.orders
  SET
    pickup_pin_attempts = 0,
    pickup_pin_locked_until = NULL
  WHERE id = v_order.id;

  v_release_result := private.release_order_funds(
    v_order.id,
    'Entrega presencial verificada por QR/PIN para orden ' || v_order.order_number
  );

  RETURN v_release_result || pg_catalog.jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.verify_pickup_pin_atomic(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_pickup_pin_atomic(UUID, TEXT) TO authenticated;
