-- ==============================================================================
-- Solv (solv-finance) — Migration 002: Security Hardening, Indexes & Couple RPCs
-- Versão: 0.1.1
-- ==============================================================================

-- 1. Novas colunas úteis
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_emoji TEXT NOT NULL DEFAULT '🙂';

ALTER TABLE public.recurring_bills
  ADD COLUMN IF NOT EXISTS last_paid_month TEXT;

-- 2. Índices B-tree em todas as colunas usadas nas políticas RLS (performance + segurança)
CREATE INDEX IF NOT EXISTS idx_profiles_couple_id ON public.profiles USING btree (couple_id);
CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON public.accounts USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_categories_user_id ON public.categories USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_bills_user_id ON public.recurring_bills USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_shared_goals_couple_id ON public.shared_goals USING btree (couple_id);
CREATE INDEX IF NOT EXISTS idx_goal_contributions_goal_id ON public.goal_contributions USING btree (goal_id);

-- 3. Funções RPC SECURITY DEFINER blindadas (search_path vazio + privilégios restritos)

CREATE OR REPLACE FUNCTION public.create_couple_space(p_name TEXT DEFAULT 'Nosso Espaço')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_existing_couple_id UUID;
  v_couple RECORD;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  SELECT couple_id INTO v_existing_couple_id
  FROM public.profiles
  WHERE id = v_uid;

  IF v_existing_couple_id IS NOT NULL THEN
    SELECT * INTO v_couple FROM public.couples WHERE id = v_existing_couple_id;
    RETURN jsonb_build_object(
      'id', v_couple.id,
      'name', v_couple.name,
      'invite_code', v_couple.invite_code
    );
  END IF;

  INSERT INTO public.couples (name)
  VALUES (COALESCE(NULLIF(trim(p_name), ''), 'Nosso Espaço'))
  RETURNING * INTO v_couple;

  UPDATE public.profiles
  SET couple_id = v_couple.id
  WHERE id = v_uid;

  RETURN jsonb_build_object(
    'id', v_couple.id,
    'name', v_couple.name,
    'invite_code', v_couple.invite_code
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.join_couple_by_code(p_invite_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_couple RECORD;
  v_member_count INTEGER;
  v_clean_code TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  v_clean_code := upper(trim(COALESCE(p_invite_code, '')));
  IF length(v_clean_code) < 4 THEN
    RAISE EXCEPTION 'Código de convite inválido';
  END IF;

  SELECT * INTO v_couple
  FROM public.couples
  WHERE upper(invite_code) = v_clean_code
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Código não encontrado. Confira com seu parceiro(a).';
  END IF;

  SELECT count(*) INTO v_member_count
  FROM public.profiles
  WHERE couple_id = v_couple.id AND id <> v_uid;

  IF v_member_count >= 2 THEN
    RAISE EXCEPTION 'Este espaço do casal já atingiu o limite de 2 pessoas.';
  END IF;

  UPDATE public.profiles
  SET couple_id = v_couple.id
  WHERE id = v_uid;

  RETURN jsonb_build_object(
    'id', v_couple.id,
    'name', v_couple.name,
    'invite_code', v_couple.invite_code
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.regenerate_couple_invite_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_couple_id UUID;
  v_new_code TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  SELECT couple_id INTO v_couple_id
  FROM public.profiles
  WHERE id = v_uid;

  IF v_couple_id IS NULL THEN
    RAISE EXCEPTION 'Você ainda não faz parte de um espaço do casal';
  END IF;

  v_new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  UPDATE public.couples
  SET invite_code = v_new_code
  WHERE id = v_couple_id;

  RETURN v_new_code;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_couple_space(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_couple_space(TEXT) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.join_couple_by_code(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_couple_by_code(TEXT) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.regenerate_couple_invite_code() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.regenerate_couple_invite_code() TO authenticated;
