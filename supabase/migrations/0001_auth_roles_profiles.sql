-- ============================================================================
-- Migration: 0001_auth_roles_profiles.sql
-- Description: Stage 1 — Private schema (is_admin, set_updated_at, handle_new_user),
--              public.user_roles (TEXT role with CHECK, created_at),
--              public.profiles (required username 3-32 chars, no role column,
--              no public email, verified_flags JSONB, strict CLS on UPDATE),
--              RLS policies using (SELECT auth.uid()) and (SELECT private.is_admin()).
-- ============================================================================

-- 1. Private schema for privileged helper functions & triggers
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- 2. Generic updated_at trigger helper inside private schema
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.set_updated_at() FROM PUBLIC, anon, authenticated;

-- 3. RBAC table: public.user_roles
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id    UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles (role);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_roles FROM PUBLIC, anon, authenticated;
GRANT SELECT (user_id, role, created_at) ON TABLE public.user_roles TO authenticated;

-- 4. Privileged role-check helper (avoids recursive RLS evaluation)
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = (SELECT auth.uid())
      AND ur.role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated, service_role;

-- RLS policies for public.user_roles (SELECT only own row or admin)
DROP POLICY IF EXISTS "user_roles_select_own" ON public.user_roles;
CREATE POLICY "user_roles_select_own"
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_roles_select_admin" ON public.user_roles;
CREATE POLICY "user_roles_select_admin"
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

-- 5. User profiles table: public.profiles (NO role column, NO public email, CLS)
CREATE TABLE IF NOT EXISTS public.profiles (
  id             UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username       TEXT UNIQUE NOT NULL CHECK (char_length(username) BETWEEN 3 AND 32),
  full_name      TEXT NOT NULL DEFAULT '' CHECK (char_length(full_name) <= 100),
  avatar_url     TEXT,
  bio            TEXT NOT NULL DEFAULT '' CHECK (char_length(bio) <= 500),
  city           TEXT NOT NULL DEFAULT '' CHECK (char_length(city) <= 80),
  verified_flags JSONB NOT NULL DEFAULT '{"email": false, "phone": false, "identity": false}'::jsonb
                 CHECK (jsonb_typeof(verified_flags) = 'object'),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_city ON public.profiles (city);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  id,
  username,
  full_name,
  avatar_url,
  bio,
  city,
  verified_flags,
  created_at,
  updated_at
) ON TABLE public.profiles TO anon, authenticated;

GRANT UPDATE (
  username,
  full_name,
  avatar_url,
  bio,
  city
) ON TABLE public.profiles TO authenticated;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

-- RLS policies for public.profiles
DROP POLICY IF EXISTS "profiles_select_public" ON public.profiles;
CREATE POLICY "profiles_select_public"
  ON public.profiles
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- 6. Automatic provisioning trigger on auth.users creation
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_raw_base       TEXT;
  v_clean_base     TEXT;
  v_username       TEXT;
  v_full_name      TEXT;
  v_avatar_url     TEXT;
  v_verified_flags JSONB;
BEGIN
  v_raw_base := COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'username'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'user'
  );

  v_clean_base := regexp_replace(lower(v_raw_base), '[^a-z0-9_]+', '', 'g');
  IF char_length(v_clean_base) < 2 THEN
    v_clean_base := 'user';
  END IF;

  v_username := left(v_clean_base, 20) || '_' || substr(replace(NEW.id::text, '-', ''), 1, 8);

  v_full_name := left(
    btrim(
      COALESCE(
        NEW.raw_user_meta_data ->> 'full_name',
        NEW.raw_user_meta_data ->> 'name',
        ''
      )
    ),
    100
  );

  v_avatar_url := NULLIF(
    btrim(
      COALESCE(
        NEW.raw_user_meta_data ->> 'avatar_url',
        NEW.raw_user_meta_data ->> 'picture',
        ''
      )
    ),
    ''
  );

  v_verified_flags := jsonb_build_object(
    'email', (NEW.email_confirmed_at IS NOT NULL),
    'phone', false,
    'identity', false
  );

  INSERT INTO public.profiles (id, username, full_name, avatar_url, verified_flags)
  VALUES (NEW.id, v_username, v_full_name, v_avatar_url, v_verified_flags)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_user();
