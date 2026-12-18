-- ==============================================================================
-- Solv (solv-finance) — Migration 004: Open Finance Data Quality & Investments
-- Versão: 0.2.0
-- ==============================================================================

-- 1. Controle de edição manual e categoria bruta do provedor Open Finance
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS user_edited BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS provider_category TEXT;

-- 2. Deduplicação de external_id antes do índice único parcial
DELETE FROM public.transactions t
USING public.transactions d
WHERE t.external_id IS NOT NULL
  AND t.user_id = d.user_id
  AND t.external_id = d.external_id
  AND (t.created_at, t.id) > (d.created_at, d.id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_user_external
  ON public.transactions(user_id, external_id)
  WHERE external_id IS NOT NULL;

-- 3. Tabela detalhada de investimentos (CDBs, FIIs, Ações, ETFs, Fundos)
CREATE TABLE IF NOT EXISTS public.investments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pluggy_item_id TEXT NOT NULL,
  pluggy_investment_id TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT,
  type TEXT NOT NULL,
  subtype TEXT,
  balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  amount_invested NUMERIC(14, 2),
  rate NUMERIC(8, 3),
  rate_type TEXT,
  institution TEXT NOT NULL DEFAULT 'other',
  status TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, pluggy_investment_id)
);

CREATE INDEX IF NOT EXISTS idx_investments_user_id
  ON public.investments USING btree (user_id);

ALTER TABLE public.investments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "investments_owner_all" ON public.investments;
CREATE POLICY "investments_owner_all" ON public.investments
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- 4. Categorias adicionais para usuários já existentes
INSERT INTO public.categories (user_id, name, icon, color, type)
SELECT p.id, v.name, v.icon, v.color, v.type
FROM public.profiles p
CROSS JOIN (
  VALUES
    ('Rendimentos', 'trending-up', '#14B8A6', 'income'),
    ('Assinaturas', 'repeat', '#6366F1', 'expense'),
    ('Educação', 'graduation-cap', '#0EA5E9', 'expense')
) AS v(name, icon, color, type)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.categories c
  WHERE c.user_id = p.id
    AND lower(c.name) = lower(v.name)
);

-- 5. Atualizar trigger de novo usuário com as novas categorias
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1))
  );

  INSERT INTO public.categories (user_id, name, icon, color, type) VALUES
    (NEW.id, 'Alimentação', 'utensils', '#10B981', 'expense'),
    (NEW.id, 'Transporte', 'car', '#3B82F6', 'expense'),
    (NEW.id, 'Moradia & Contas', 'home', '#F59E0B', 'expense'),
    (NEW.id, 'Lazer', 'sparkles', '#EC4899', 'expense'),
    (NEW.id, 'Saúde', 'heart-pulse', '#EF4444', 'expense'),
    (NEW.id, 'Compras', 'shopping-bag', '#8B5CF6', 'expense'),
    (NEW.id, 'Assinaturas', 'repeat', '#6366F1', 'expense'),
    (NEW.id, 'Educação', 'graduation-cap', '#0EA5E9', 'expense'),
    (NEW.id, 'Salário & Renda', 'wallet', '#10B981', 'income'),
    (NEW.id, 'Rendimentos', 'trending-up', '#14B8A6', 'income');

  RETURN NEW;
END;
$$;
