import type { SupabaseClient } from "@supabase/supabase-js";
import { buildAiFinancialContext } from "@/lib/ai/context";
import type {
  Account,
  Category,
  InvestmentAsset,
  RecurringBill,
  SharedGoal,
  Transaction,
} from "@/types/finance";

/** Load the authenticated user's financial data via RLS and format it for Gemini. */
export async function loadAiFinancialContextForUser(
  supabase: SupabaseClient,
  userId: string,
  today = new Date()
): Promise<string> {
  const sinceIso = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString();

  const [profRes, accRes, catRes, txRes, billsRes, invRes] = await Promise.all([
    supabase.from("profiles").select("couple_id, payday_day").eq("id", userId).maybeSingle(),
    supabase.from("accounts").select("*").eq("user_id", userId),
    supabase.from("categories").select("*").eq("user_id", userId),
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", userId)
      .gte("occurred_at", sinceIso)
      .order("occurred_at", { ascending: false })
      .limit(1000),
    supabase.from("recurring_bills").select("*").eq("user_id", userId),
    supabase.from("investments").select("*").eq("user_id", userId),
  ]);

  let goals: SharedGoal[] = [];
  if (profRes.data?.couple_id) {
    const { data: goalsData } = await supabase
      .from("shared_goals")
      .select("*")
      .eq("couple_id", profRes.data.couple_id);

    goals = (goalsData ?? []).map((g) => ({
      id: g.id,
      coupleId: g.couple_id,
      title: g.title,
      emoji: g.emoji,
      coverGradient: g.cover_gradient,
      targetAmount: Number(g.target_amount),
      targetDate: g.target_date ?? undefined,
      createdBy: g.created_by,
    }));
  }

  const accounts: Account[] = (accRes.data ?? []).map((a) => ({
    id: a.id,
    userId: a.user_id,
    name: a.name,
    institution: a.institution,
    type: a.type,
    balance: Number(a.balance),
    cdiPercent: Number(a.cdi_percent ?? 0),
    isProtected: Boolean(a.is_protected),
    linkedGoalId: a.linked_goal_id ?? undefined,
    pluggyAccountId: a.pluggy_account_id ?? undefined,
    creditLimit: a.credit_limit ? Number(a.credit_limit) : undefined,
    closingDay: a.closing_day ?? undefined,
    dueDay: a.due_day ?? undefined,
  }));

  const categories: Category[] = (catRes.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    icon: c.icon,
    color: c.color,
    monthlyLimit: c.monthly_limit ? Number(c.monthly_limit) : undefined,
    type: c.type,
  }));

  const transactions: Transaction[] = (txRes.data ?? []).map((t) => ({
    id: t.id,
    userId: t.user_id,
    coupleId: t.couple_id ?? undefined,
    accountId: t.account_id ?? undefined,
    categoryId: t.category_id ?? undefined,
    scope: t.scope,
    type: t.type,
    amount: Number(t.amount),
    description: t.description,
    merchant: t.merchant ?? undefined,
    occurredAt: t.occurred_at,
    installmentNumber: t.installment_number ?? undefined,
    installmentTotal: t.installment_total ?? undefined,
    installmentGroupId: t.installment_group_id ?? undefined,
    paymentMethod: t.payment_method ?? undefined,
    source: t.source,
    externalId: t.external_id ?? undefined,
    reconciledWithId: t.reconciled_with_id ?? undefined,
    splitRatioOwner: Number(t.split_ratio_owner ?? 0.5),
  }));

  const recurringBills: RecurringBill[] = (billsRes.data ?? []).map((b) => ({
    id: b.id,
    userId: b.user_id,
    scope: b.scope,
    title: b.title,
    amount: Number(b.amount),
    dueDay: b.due_day,
    categoryId: b.category_id ?? undefined,
    accountId: b.account_id ?? undefined,
    active: Boolean(b.active),
    lastPaidMonth: b.last_paid_month ?? undefined,
  }));

  const investments: InvestmentAsset[] = (invRes.data ?? []).map((inv) => ({
    id: inv.id,
    userId: inv.user_id,
    pluggyItemId: inv.pluggy_item_id,
    pluggyInvestmentId: inv.pluggy_investment_id,
    name: inv.name,
    code: inv.code ?? undefined,
    type: inv.type,
    subtype: inv.subtype ?? undefined,
    balance: Number(inv.balance),
    amountInvested: inv.amount_invested != null ? Number(inv.amount_invested) : undefined,
    rate: inv.rate != null ? Number(inv.rate) : undefined,
    rateType: inv.rate_type ?? undefined,
    institution: inv.institution,
    status: inv.status ?? undefined,
    updatedAt: inv.updated_at,
  }));

  return buildAiFinancialContext({
    accounts,
    transactions,
    categories,
    recurringBills,
    goals,
    investments,
    paydayDay: profRes.data?.payday_day ?? 5,
    today,
  });
}
