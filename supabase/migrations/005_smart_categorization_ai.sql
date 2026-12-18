-- ==============================================================================
-- Solv (solv-finance) — Migration 005: Smart Categorization Rules & AI Insights
-- Versão: 0.3.0
-- ==============================================================================

-- 1. Regras aprendidas a partir de edições do usuário
CREATE TABLE IF NOT EXISTS public.category_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  match_text TEXT NOT NULL,
  category_id UUID REFERENCES public.categories(id) ON DELETE CASCADE,
  force_type TEXT CHECK (force_type IS NULL OR force_type IN ('expense', 'income', 'transfer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, match_text)
);

CREATE INDEX IF NOT EXISTS idx_category_rules_user_id
  ON public.category_rules USING btree (user_id);

ALTER TABLE public.category_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "category_rules_owner_all" ON public.category_rules;
CREATE POLICY "category_rules_owner_all" ON public.category_rules
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- 2. Cache mensal de insights gerados pela IA
CREATE TABLE IF NOT EXISTS public.ai_insights (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL,
  content JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, month_key)
);

CREATE INDEX IF NOT EXISTS idx_ai_insights_user_id
  ON public.ai_insights USING btree (user_id);

ALTER TABLE public.ai_insights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_insights_owner_all" ON public.ai_insights;
CREATE POLICY "ai_insights_owner_all" ON public.ai_insights
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
