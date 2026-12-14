-- ==============================================================================
-- Solv (solv-finance) — Migration 003: Open Finance Brasil (Pluggy)
-- Armazena conexões (Items) da Pluggy por usuário com RLS estrito
-- ==============================================================================

ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS pluggy_item_id TEXT;

CREATE INDEX IF NOT EXISTS idx_accounts_pluggy_account
  ON public.accounts(user_id, pluggy_account_id)
  WHERE pluggy_account_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.pluggy_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pluggy_item_id TEXT NOT NULL UNIQUE,
  connector_name TEXT NOT NULL DEFAULT 'Open Finance',
  status TEXT NOT NULL DEFAULT 'UPDATED',
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pluggy_items_user
  ON public.pluggy_items(user_id);

ALTER TABLE public.pluggy_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own pluggy items" ON public.pluggy_items;
CREATE POLICY "Users manage own pluggy items" ON public.pluggy_items
  FOR ALL
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
