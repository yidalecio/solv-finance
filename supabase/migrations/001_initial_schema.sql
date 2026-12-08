-- ==============================================================================
-- Solv (solv-finance) — Schema Inicial Supabase (PostgreSQL + RLS + Realtime)
-- Versão: 0.1.0 (Fase 1)
-- Privacidade estrita: gastos pessoais são isolados por user_id;
-- apenas metas conjuntas e transações `shared` são visíveis para o casal.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Casais / Espaço Compartilhado
CREATE TABLE IF NOT EXISTS public.couples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL DEFAULT 'Nosso Espaço',
  invite_code TEXT NOT NULL UNIQUE DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  telegram_group_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Perfis de Usuário
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT 'Usuário',
  avatar_url TEXT,
  couple_id UUID REFERENCES public.couples(id) ON DELETE SET NULL,
  monthly_income_net NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payday_day INTEGER NOT NULL DEFAULT 5 CHECK (payday_day BETWEEN 1 AND 31),
  telegram_chat_id TEXT,
  telegram_link_code TEXT UNIQUE DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Função auxiliar SECURITY DEFINER para evitar recursão em políticas RLS
CREATE OR REPLACE FUNCTION public.get_my_couple_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT couple_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

-- 3. Metas Conjuntas (declarada antes de accounts por causa da FK linked_goal_id)
CREATE TABLE IF NOT EXISTS public.shared_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  emoji TEXT NOT NULL DEFAULT '🎯',
  cover_gradient TEXT NOT NULL DEFAULT 'from-emerald-500/20 via-teal-500/10 to-slate-900',
  cover_image_url TEXT,
  target_amount NUMERIC(12, 2) NOT NULL CHECK (target_amount > 0),
  target_date DATE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Contas, Cartões e Cofrinhos
CREATE TABLE IF NOT EXISTS public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  institution TEXT NOT NULL CHECK (institution IN ('inter', 'santander', 'picpay', '99pay', 'nubank', 'other')),
  type TEXT NOT NULL CHECK (type IN ('checking', 'savings_pot', 'credit_card', 'cash')),
  balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  cdi_percent NUMERIC(6, 2) NOT NULL DEFAULT 100,
  is_protected BOOLEAN NOT NULL DEFAULT false,
  linked_goal_id UUID REFERENCES public.shared_goals(id) ON DELETE SET NULL,
  pluggy_account_id TEXT,
  credit_limit NUMERIC(12, 2),
  closing_day INTEGER CHECK (closing_day IS NULL OR closing_day BETWEEN 1 AND 31),
  due_day INTEGER CHECK (due_day IS NULL OR due_day BETWEEN 1 AND 31),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Categorias
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'tag',
  color TEXT NOT NULL DEFAULT '#10B981',
  monthly_limit NUMERIC(12, 2),
  type TEXT NOT NULL DEFAULT 'expense' CHECK (type IN ('expense', 'income'))
);

-- 6. Transações (com suporte a parcelamento e anti-duplicidade Open Finance)
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  couple_id UUID REFERENCES public.couples(id) ON DELETE SET NULL,
  account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  scope TEXT NOT NULL DEFAULT 'personal' CHECK (scope IN ('personal', 'shared')),
  type TEXT NOT NULL CHECK (type IN ('expense', 'income', 'transfer', 'goal_deposit')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  description TEXT NOT NULL,
  merchant TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  installment_number INTEGER,
  installment_total INTEGER,
  installment_group_id UUID,
  payment_method TEXT DEFAULT 'pix',
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'telegram', 'pluggy', 'ofx')),
  external_id TEXT,
  reconciled_with_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  split_ratio_owner NUMERIC(4, 3) NOT NULL DEFAULT 0.500,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON public.transactions(user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_external ON public.transactions(external_id) WHERE external_id IS NOT NULL;

-- 7. Aportes em Metas Conjuntas (Cofrinho Espelhado)
CREATE TABLE IF NOT EXISTS public.goal_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.shared_goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  bank_label TEXT NOT NULL DEFAULT 'Cofrinho pessoal',
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'pending_review')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'telegram', 'pluggy')),
  external_id TEXT,
  reactions JSONB NOT NULL DEFAULT '{}'::jsonb,
  contributed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Contas Fixas / Recorrentes
CREATE TABLE IF NOT EXISTS public.recurring_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  couple_id UUID REFERENCES public.couples(id) ON DELETE SET NULL,
  scope TEXT NOT NULL DEFAULT 'personal' CHECK (scope IN ('personal', 'shared')),
  title TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  active BOOLEAN NOT NULL DEFAULT true
);

-- 9. Assinaturas Web Push (Fase 4)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ==============================================================================

ALTER TABLE public.couples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Profiles: vê o próprio perfil e o perfil do parceiro(a) do mesmo casal
CREATE POLICY "profiles_select_own_or_partner" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR (couple_id IS NOT NULL AND couple_id = public.get_my_couple_id()));

CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid());

-- Couples: membros do casal podem ver e atualizar; qualquer autenticado pode criar
CREATE POLICY "couples_select_member" ON public.couples
  FOR SELECT USING (id = public.get_my_couple_id());

CREATE POLICY "couples_insert_auth" ON public.couples
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "couples_update_member" ON public.couples
  FOR UPDATE USING (id = public.get_my_couple_id());

-- Accounts: estritamente privadas ao dono
CREATE POLICY "accounts_owner_all" ON public.accounts
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Categories: estritamente privadas ao dono
CREATE POLICY "categories_owner_all" ON public.categories
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Transactions: dono sempre vê/edita as suas; parceiro só vê se scope = 'shared' e mesmo casal
CREATE POLICY "transactions_select" ON public.transactions
  FOR SELECT USING (
    user_id = auth.uid()
    OR (scope = 'shared' AND couple_id IS NOT NULL AND couple_id = public.get_my_couple_id())
  );

CREATE POLICY "transactions_insert_own" ON public.transactions
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "transactions_update_own" ON public.transactions
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "transactions_delete_own" ON public.transactions
  FOR DELETE USING (user_id = auth.uid());

-- Shared Goals: ambos os membros do casal podem ler, criar e editar
CREATE POLICY "shared_goals_couple_all" ON public.shared_goals
  FOR ALL USING (couple_id = public.get_my_couple_id())
  WITH CHECK (couple_id = public.get_my_couple_id());

-- Goal Contributions: membros do casal veem todos os aportes das metas do casal e podem reagir/confirmar
CREATE POLICY "goal_contributions_couple_select" ON public.goal_contributions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.shared_goals g
      WHERE g.id = goal_id AND g.couple_id = public.get_my_couple_id()
    )
  );

CREATE POLICY "goal_contributions_couple_insert" ON public.goal_contributions
  FOR INSERT WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.shared_goals g
      WHERE g.id = goal_id AND g.couple_id = public.get_my_couple_id()
    )
  );

CREATE POLICY "goal_contributions_couple_update" ON public.goal_contributions
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.shared_goals g
      WHERE g.id = goal_id AND g.couple_id = public.get_my_couple_id()
    )
  );

CREATE POLICY "goal_contributions_delete_own" ON public.goal_contributions
  FOR DELETE USING (user_id = auth.uid());

-- Recurring Bills
CREATE POLICY "recurring_bills_select" ON public.recurring_bills
  FOR SELECT USING (
    user_id = auth.uid()
    OR (scope = 'shared' AND couple_id IS NOT NULL AND couple_id = public.get_my_couple_id())
  );

CREATE POLICY "recurring_bills_owner_write" ON public.recurring_bills
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Push Subscriptions: estritamente privadas
CREATE POLICY "push_subscriptions_owner_all" ON public.push_subscriptions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ==============================================================================
-- TRIGGER AUTOMÁTICO DE NOVO USUÁRIO
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
    (NEW.id, 'Salário & Renda', 'wallet', '#10B981', 'income');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==============================================================================
-- REALTIME (Atualização instantânea entre iPhone e Android)
-- ==============================================================================
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.shared_goals;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.goal_contributions;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
