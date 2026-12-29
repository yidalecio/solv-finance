"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  DEMO_ACCOUNTS,
  DEMO_CATEGORIES,
  DEMO_CONTRIBUTIONS,
  DEMO_COUPLE,
  DEMO_GOALS,
  DEMO_PROFILE,
  DEMO_RECURRING_BILLS,
  DEMO_TRANSACTIONS,
} from "@/data/demo-data";
import {
  calculateFreeToSpend,
  reconcileIncomingTransactions,
} from "@/lib/finance-engine";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { isLightTheme, THEME_PRESETS, type ThemePreset } from "@/config/themes";
import { normalizeMerchantKey } from "@/lib/pluggy";
import type {
  Account,
  AccountType,
  Category,
  CategoryRule,
  Couple,
  FreeToSpendSummary,
  GoalContribution,
  Institution,
  Profile,
  RecurringBill,
  SharedGoal,
  Transaction,
} from "@/types/finance";

const DEMO_STORAGE_KEY = "solv_demo_state_v1";
const PREFS_STORAGE_KEY = "solv_prefs_v1";

interface FinanceState {
  profile: Profile;
  couple: Couple | null;
  accounts: Account[];
  categories: Category[];
  categoryRules: CategoryRule[];
  transactions: Transaction[];
  goals: SharedGoal[];
  contributions: GoalContribution[];
  recurringBills: RecurringBill[];
}

export interface AddTransactionInput {
  type: "expense" | "income" | "transfer" | "goal_deposit";
  amount: number;
  description: string;
  accountId?: string;
  categoryId?: string;
  scope: "personal" | "shared";
  splitRatioOwner?: number;
  installments?: number;
  occurredAt?: string;
  source?: "manual" | "telegram" | "pluggy" | "ofx";
}

export interface AddAccountInput {
  name: string;
  institution: Institution;
  type: AccountType;
  balance: number;
  cdiPercent: number;
  isProtected: boolean;
  creditLimit?: number;
  closingDay?: number;
  dueDay?: number;
}

export interface AddRecurringBillInput {
  title: string;
  amount: number;
  dueDay: number;
  scope: "personal" | "shared";
  accountId?: string;
  categoryId?: string;
}

export interface AddContributionInput {
  goalId: string;
  amount: number;
  accountId?: string;
  bankLabel: string;
  note?: string;
}

interface FinanceContextValue extends FinanceState {
  isLoading: boolean;
  isDemoMode: boolean;
  hideValues: boolean;
  theme: "dark" | "light";
  themePreset: ThemePreset;
  summary: FreeToSpendSummary;
  toggleHideValues: () => void;
  toggleTheme: () => void;
  setThemePreset: (preset: ThemePreset) => void;
  updateProfile: (patch: {
    fullName?: string;
    avatarEmoji?: string;
    monthlyIncomeNet?: number;
    paydayDay?: number;
  }) => Promise<void>;
  signOut: () => Promise<void>;
  addAccount: (input: AddAccountInput) => Promise<void>;
  updateAccount: (id: string, patch: Partial<AddAccountInput>) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  transferBetweenAccounts: (fromId: string, toId: string, amount: number, note?: string) => Promise<void>;
  payCreditCardBill: (fromCheckingId: string, cardAccountId: string, amount: number) => Promise<void>;
  addRecurringBill: (input: AddRecurringBillInput) => Promise<void>;
  deleteRecurringBill: (id: string) => Promise<void>;
  toggleBillPaidCurrentMonth: (id: string) => Promise<void>;
  addTransaction: (input: AddTransactionInput) => Promise<void>;
  updateTransaction: (id: string, patch: Partial<AddTransactionInput>) => Promise<void>;
  applyCategoryRule: (
    tx: Transaction,
    categoryId?: string,
    forceType?: Transaction["type"]
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  toggleTransactionScope: (id: string) => Promise<void>;
  updateCategoryLimit: (categoryId: string, monthlyLimit: number) => Promise<void>;
  addCategory: (input: {
    name: string;
    color?: string;
    monthlyLimit?: number;
    type?: "expense" | "income";
  }) => Promise<void>;
  deleteCategory: (categoryId: string) => Promise<void>;
  deleteCategoryRule: (ruleId: string) => Promise<void>;
  addGoal: (title: string, emoji: string, targetAmount: number, targetDate?: string) => Promise<void>;
  updateGoal: (id: string, patch: { title?: string; emoji?: string; targetAmount?: number }) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  addContribution: (input: AddContributionInput) => Promise<void>;
  confirmPendingContribution: (id: string) => Promise<void>;
  toggleContributionReaction: (id: string, emoji: string) => Promise<void>;
  settleCoupleBalance: (amount: number, note?: string) => Promise<void>;
  createCoupleSpace: (name?: string) => Promise<void>;
  joinCoupleByCode: (inviteCode: string) => Promise<void>;
  regenerateCoupleCode: () => Promise<void>;
  toggleAccountProtected: (accountId: string) => Promise<void>;
  linkAccountToGoal: (accountId: string, goalId?: string) => Promise<void>;
  importTransactionsBatch: (incoming: Transaction[]) => Promise<{ inserted: number; merged: number }>;
  refreshData: () => Promise<void>;
  resetDemoState: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

function getInitialDemoState(): FinanceState {
  return {
    profile: { ...DEMO_PROFILE, avatarEmoji: "😎" },
    couple: DEMO_COUPLE,
    accounts: DEMO_ACCOUNTS,
    categories: DEMO_CATEGORIES,
    categoryRules: [],
    transactions: DEMO_TRANSACTIONS,
    goals: DEMO_GOALS,
    contributions: DEMO_CONTRIBUTIONS,
    recurringBills: DEMO_RECURRING_BILLS,
  };
}

function balanceDeltaForTx(type: Transaction["type"], amount: number): number {
  if (type === "expense") return -amount;
  if (type === "income") return amount;
  return 0;
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FinanceState>(getInitialDemoState);
  const [isLoading, setIsLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(true);
  const [hideValues, setHideValues] = useState(false);
  const [themePreset, setThemePresetState] = useState<ThemePreset>("obsidian");
  const theme: "dark" | "light" = isLightTheme(themePreset) ? "light" : "dark";

  const applyThemeDom = useCallback((preset: ThemePreset) => {
    document.documentElement.setAttribute("data-theme", preset);
    document.documentElement.classList.toggle("light", isLightTheme(preset));
  }, []);

  useEffect(() => {
    try {
      const prefsRaw = localStorage.getItem(PREFS_STORAGE_KEY);
      if (prefsRaw) {
        const prefs = JSON.parse(prefsRaw) as {
          hideValues?: boolean;
          theme?: "dark" | "light";
          themePreset?: ThemePreset;
        };
        if (typeof prefs.hideValues === "boolean") setHideValues(prefs.hideValues);
        const validIds = new Set(THEME_PRESETS.map((t) => t.id));
        const resolved: ThemePreset =
          prefs.themePreset && validIds.has(prefs.themePreset)
            ? prefs.themePreset
            : prefs.theme === "light"
              ? "paper"
              : "obsidian";
        setThemePresetState(resolved);
        applyThemeDom(resolved);
      } else {
        applyThemeDom("obsidian");
      }
    } catch {
      // ignore storage errors
    }
  }, [applyThemeDom]);

  const loadFromStorageOrSupabase = useCallback(async () => {
    setIsLoading(true);
    if (!isSupabaseConfigured()) {
      try {
        const raw = localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) setState(JSON.parse(raw) as FinanceState);
      } catch {
        // fallback to default demo
      }
      setIsDemoMode(true);
      setIsLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        const raw = localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) setState(JSON.parse(raw) as FinanceState);
        setIsDemoMode(true);
        setIsLoading(false);
        return;
      }

      const uid = userData.user.id;
      const thirteenMonthsAgo = new Date();
      thirteenMonthsAgo.setMonth(thirteenMonthsAgo.getMonth() - 13);
      const thirteenMonthsAgoIso = thirteenMonthsAgo.toISOString();

      const [profRes, accRes, catRes, txRes, billsRes, rulesRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", uid).single(),
        supabase.from("accounts").select("*").order("created_at"),
        supabase.from("categories").select("*"),
        supabase
          .from("transactions")
          .select("*")
          .gte("occurred_at", thirteenMonthsAgoIso)
          .order("occurred_at", { ascending: false })
          .limit(3000),
        supabase.from("recurring_bills").select("*").order("due_day"),
        supabase.from("category_rules").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
      ]);

      const prof = profRes.data;
      let couple: Couple | null = null;
      let goals: SharedGoal[] = [];
      let contributions: GoalContribution[] = [];

      if (prof?.couple_id) {
        const [coupleRes, goalsRes, membersRes] = await Promise.all([
          supabase.from("couples").select("*").eq("id", prof.couple_id).single(),
          supabase.from("shared_goals").select("*").eq("couple_id", prof.couple_id).order("created_at"),
          supabase.from("profiles").select("id, full_name").eq("couple_id", prof.couple_id),
        ]);

        const partner = membersRes.data?.find((m) => m.id !== uid);
        if (coupleRes.data) {
          couple = {
            id: coupleRes.data.id,
            name: coupleRes.data.name,
            inviteCode: coupleRes.data.invite_code,
            partnerName: partner?.full_name ?? "Aguardando parceiro(a)",
            telegramGroupId: coupleRes.data.telegram_group_id ?? undefined,
          };
        }

        goals = (goalsRes.data ?? []).map((g) => ({
          id: g.id,
          coupleId: g.couple_id,
          title: g.title,
          emoji: g.emoji,
          coverGradient: g.cover_gradient,
          targetAmount: Number(g.target_amount),
          targetDate: g.target_date ?? undefined,
          createdBy: g.created_by,
        }));

        if (goals.length > 0) {
          const goalIds = goals.map((g) => g.id);
          const { data: contribData } = await supabase
            .from("goal_contributions")
            .select("*")
            .in("goal_id", goalIds)
            .order("contributed_at", { ascending: false });

          const nameMap = new Map<string, string>(
            (membersRes.data ?? []).map((m) => [m.id, m.full_name])
          );

          contributions = (contribData ?? []).map((c) => ({
            id: c.id,
            goalId: c.goal_id,
            userId: c.user_id,
            userName: c.user_id === uid ? "Você" : (nameMap.get(c.user_id) ?? "Parceiro(a)"),
            accountId: c.account_id ?? undefined,
            bankLabel: c.bank_label,
            amount: Number(c.amount),
            note: c.note ?? undefined,
            status: c.status,
            source: c.source,
            externalId: c.external_id ?? undefined,
            reactions: (c.reactions as Record<string, string[]>) ?? {},
            contributedAt: c.contributed_at,
          }));
        }
      }

      setState({
        profile: {
          id: uid,
          fullName: prof?.full_name ?? "Você",
          avatarEmoji: prof?.avatar_emoji ?? "🙂",
          coupleId: prof?.couple_id ?? undefined,
          monthlyIncomeNet: Number(prof?.monthly_income_net ?? 0),
          paydayDay: prof?.payday_day ?? 5,
          telegramChatId: prof?.telegram_chat_id ?? undefined,
          telegramLinkCode: prof?.telegram_link_code ?? "------",
        },
        couple,
        accounts: (accRes.data ?? []).map((a) => ({
          id: a.id,
          userId: a.user_id,
          name: a.name,
          institution: a.institution,
          type: a.type,
          balance: Number(a.balance),
          cdiPercent: Number(a.cdi_percent),
          isProtected: Boolean(a.is_protected),
          linkedGoalId: a.linked_goal_id ?? undefined,
          pluggyAccountId: a.pluggy_account_id ?? undefined,
          creditLimit: a.credit_limit ? Number(a.credit_limit) : undefined,
          closingDay: a.closing_day ?? undefined,
          dueDay: a.due_day ?? undefined,
        })),
        categories: (catRes.data ?? []).map((c) => ({
          id: c.id,
          name: c.name,
          icon: c.icon,
          color: c.color,
          monthlyLimit: c.monthly_limit ? Number(c.monthly_limit) : undefined,
          type: c.type,
        })),
        categoryRules: (rulesRes.data ?? []).map((r) => ({
          id: r.id,
          matchText: r.match_text,
          categoryId: r.category_id ?? undefined,
          forceType: r.force_type ?? undefined,
        })),
        transactions: (txRes.data ?? []).map((t) => ({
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
          userEdited: Boolean(t.user_edited),
          providerCategory: t.provider_category ?? undefined,
        })),
        goals,
        contributions,
        recurringBills: (billsRes.data ?? []).map((b) => ({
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
        })),
      });
      setIsDemoMode(false);
    } catch {
      setIsDemoMode(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFromStorageOrSupabase();
  }, [loadFromStorageOrSupabase]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        void loadFromStorageOrSupabase();
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [loadFromStorageOrSupabase]);

  useEffect(() => {
    if (isDemoMode || !isSupabaseConfigured() || !state.couple?.id) return;
    const supabase = createClient();
    const channel = supabase
      .channel("solv-couple-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "goal_contributions" }, () =>
        void loadFromStorageOrSupabase()
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "shared_goals" }, () =>
        void loadFromStorageOrSupabase()
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "transactions" }, () =>
        void loadFromStorageOrSupabase()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isDemoMode, state.couple?.id, loadFromStorageOrSupabase]);

  const persistDemo = useCallback((next: FinanceState) => {
    setState(next);
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const toggleHideValues = useCallback(() => {
    setHideValues((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(
          PREFS_STORAGE_KEY,
          JSON.stringify({ hideValues: next, theme, themePreset })
        );
      } catch {
        // ignore
      }
      return next;
    });
  }, [theme, themePreset]);

  const setThemePreset = useCallback(
    (preset: ThemePreset) => {
      setThemePresetState(preset);
      applyThemeDom(preset);
      const nextMode = isLightTheme(preset) ? "light" : "dark";
      try {
        localStorage.setItem(
          PREFS_STORAGE_KEY,
          JSON.stringify({ hideValues, theme: nextMode, themePreset: preset })
        );
      } catch {
        // ignore
      }
    },
    [applyThemeDom, hideValues]
  );

  const toggleTheme = useCallback(() => {
    const nextPreset: ThemePreset = isLightTheme(themePreset) ? "obsidian" : "paper";
    setThemePreset(nextPreset);
  }, [setThemePreset, themePreset]);

  const updateProfile = useCallback(
    async (patch: {
      fullName?: string;
      avatarEmoji?: string;
      monthlyIncomeNet?: number;
      paydayDay?: number;
    }) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          profile: { ...state.profile, ...patch },
        });
        return;
      }
      const supabase = createClient();
      await supabase
        .from("profiles")
        .update({
          ...(patch.fullName !== undefined ? { full_name: patch.fullName } : {}),
          ...(patch.avatarEmoji !== undefined ? { avatar_emoji: patch.avatarEmoji } : {}),
          ...(patch.monthlyIncomeNet !== undefined ? { monthly_income_net: patch.monthlyIncomeNet } : {}),
          ...(patch.paydayDay !== undefined ? { payday_day: patch.paydayDay } : {}),
        })
        .eq("id", state.profile.id);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const signOut = useCallback(async () => {
    if (!isDemoMode && isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    setState(getInitialDemoState());
    setIsDemoMode(true);
  }, [isDemoMode]);

  const addAccount = useCallback(
    async (input: AddAccountInput) => {
      const newAcc: Account = {
        id: `acc-${Date.now()}`,
        userId: state.profile.id,
        ...input,
      };
      if (isDemoMode) {
        persistDemo({ ...state, accounts: [...state.accounts, newAcc] });
        return;
      }
      const supabase = createClient();
      await supabase.from("accounts").insert({
        user_id: state.profile.id,
        name: input.name,
        institution: input.institution,
        type: input.type,
        balance: input.balance,
        cdi_percent: input.cdiPercent,
        is_protected: input.isProtected,
        credit_limit: input.creditLimit ?? null,
        closing_day: input.closingDay ?? null,
        due_day: input.dueDay ?? null,
      });
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const updateAccount = useCallback(
    async (id: string, patch: Partial<AddAccountInput>) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          accounts: state.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        });
        return;
      }
      const supabase = createClient();
      await supabase
        .from("accounts")
        .update({
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.institution !== undefined ? { institution: patch.institution } : {}),
          ...(patch.type !== undefined ? { type: patch.type } : {}),
          ...(patch.balance !== undefined ? { balance: patch.balance } : {}),
          ...(patch.cdiPercent !== undefined ? { cdi_percent: patch.cdiPercent } : {}),
          ...(patch.isProtected !== undefined ? { is_protected: patch.isProtected } : {}),
          ...(patch.creditLimit !== undefined ? { credit_limit: patch.creditLimit } : {}),
          ...(patch.closingDay !== undefined ? { closing_day: patch.closingDay } : {}),
          ...(patch.dueDay !== undefined ? { due_day: patch.dueDay } : {}),
        })
        .eq("id", id);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const deleteAccount = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          accounts: state.accounts.filter((a) => a.id !== id),
        });
        return;
      }
      const supabase = createClient();
      await supabase.from("accounts").delete().eq("id", id);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const transferBetweenAccounts = useCallback(
    async (fromId: string, toId: string, amount: number, note?: string) => {
      if (fromId === toId || amount <= 0) return;
      const fromAcc = state.accounts.find((a) => a.id === fromId);
      const toAcc = state.accounts.find((a) => a.id === toId);
      if (!fromAcc || !toAcc) return;

      const nextAccounts = state.accounts.map((a) => {
        if (a.id === fromId) return { ...a, balance: a.balance - amount };
        if (a.id === toId) return { ...a, balance: a.balance + amount };
        return a;
      });
      const transferTx: Transaction = {
        id: `tx-tr-${Date.now()}`,
        userId: state.profile.id,
        accountId: fromId,
        scope: "personal",
        type: "transfer",
        amount,
        description: note?.trim() || `Transferência: ${fromAcc.name} → ${toAcc.name}`,
        occurredAt: new Date().toISOString(),
        paymentMethod: "pix",
        source: "manual",
        splitRatioOwner: 0.5,
      };

      if (isDemoMode) {
        persistDemo({
          ...state,
          accounts: nextAccounts,
          transactions: [transferTx, ...state.transactions],
        });
        return;
      }

      const supabase = createClient();
      await Promise.all([
        supabase.from("accounts").update({ balance: fromAcc.balance - amount }).eq("id", fromId),
        supabase.from("accounts").update({ balance: toAcc.balance + amount }).eq("id", toId),
        supabase.from("transactions").insert({
          user_id: state.profile.id,
          account_id: fromId,
          scope: "personal",
          type: "transfer",
          amount,
          description: transferTx.description,
          occurred_at: transferTx.occurredAt,
          source: "manual",
        }),
      ]);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const payCreditCardBill = useCallback(
    async (fromCheckingId: string, cardAccountId: string, amount: number) => {
      const card = state.accounts.find((a) => a.id === cardAccountId);
      const checking = state.accounts.find((a) => a.id === fromCheckingId);
      if (!card || !checking || amount <= 0) return;
      await transferBetweenAccounts(
        fromCheckingId,
        cardAccountId,
        amount,
        `Pagamento fatura ${card.name}`
      );
    },
    [state.accounts, transferBetweenAccounts]
  );

  const addRecurringBill = useCallback(
    async (input: AddRecurringBillInput) => {
      const newBill: RecurringBill = {
        id: `bill-${Date.now()}`,
        userId: state.profile.id,
        ...input,
        active: true,
      };
      if (isDemoMode) {
        persistDemo({ ...state, recurringBills: [...state.recurringBills, newBill] });
        return;
      }
      const supabase = createClient();
      await supabase.from("recurring_bills").insert({
        user_id: state.profile.id,
        couple_id: input.scope === "shared" ? state.couple?.id ?? null : null,
        scope: input.scope,
        title: input.title,
        amount: input.amount,
        due_day: input.dueDay,
        account_id: input.accountId ?? null,
        category_id: input.categoryId ?? null,
        active: true,
      });
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const deleteRecurringBill = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          recurringBills: state.recurringBills.filter((b) => b.id !== id),
        });
        return;
      }
      const supabase = createClient();
      await supabase.from("recurring_bills").delete().eq("id", id);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const toggleBillPaidCurrentMonth = useCallback(
    async (id: string) => {
      const bill = state.recurringBills.find((b) => b.id === id);
      if (!bill) return;
      const now = new Date();
      const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const nextMonth = bill.lastPaidMonth === monthKey ? undefined : monthKey;

      if (isDemoMode) {
        persistDemo({
          ...state,
          recurringBills: state.recurringBills.map((b) =>
            b.id === id ? { ...b, lastPaidMonth: nextMonth } : b
          ),
        });
        return;
      }
      const supabase = createClient();
      await supabase
        .from("recurring_bills")
        .update({ last_paid_month: nextMonth ?? null })
        .eq("id", id);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const addTransaction = useCallback(
    async (input: AddTransactionInput) => {
      const totalInst = input.installments && input.installments > 1 ? input.installments : 1;
      const baseDate = input.occurredAt ? new Date(input.occurredAt) : new Date();
      const groupId = totalInst > 1 ? crypto.randomUUID() : undefined;

      const createdTxs: Transaction[] = [];
      for (let idx = 0; idx < totalInst; idx++) {
        const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + idx, baseDate.getDate(), 12, 0, 0);
        createdTxs.push({
          id: `tx-${Date.now()}-${idx}`,
          userId: state.profile.id,
          coupleId: input.scope === "shared" ? state.couple?.id : undefined,
          accountId: input.accountId,
          categoryId: input.categoryId,
          scope: input.scope,
          type: input.type,
          amount: input.amount,
          description:
            totalInst > 1 ? `${input.description} (${idx + 1}/${totalInst})` : input.description,
          occurredAt: d.toISOString(),
          installmentNumber: totalInst > 1 ? idx + 1 : undefined,
          installmentTotal: totalInst > 1 ? totalInst : undefined,
          installmentGroupId: groupId,
          paymentMethod: "pix",
          source: input.source ?? "manual",
          splitRatioOwner: input.splitRatioOwner ?? 0.5,
        });
      }

      const delta = balanceDeltaForTx(input.type, input.amount);
      const nextAccounts = state.accounts.map((acc) =>
        acc.id === input.accountId ? { ...acc, balance: acc.balance + delta } : acc
      );

      if (isDemoMode) {
        persistDemo({
          ...state,
          accounts: nextAccounts,
          transactions: [...createdTxs, ...state.transactions].sort(
            (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
          ),
        });
        return;
      }

      const supabase = createClient();
      await supabase.from("transactions").insert(
        createdTxs.map((t) => ({
          user_id: state.profile.id,
          couple_id: t.coupleId ?? null,
          account_id: t.accountId ?? null,
          category_id: t.categoryId ?? null,
          scope: t.scope,
          type: t.type,
          amount: t.amount,
          description: t.description,
          occurred_at: t.occurredAt,
          installment_number: t.installmentNumber ?? null,
          installment_total: t.installmentTotal ?? null,
          installment_group_id: t.installmentGroupId ?? null,
          source: t.source,
          split_ratio_owner: t.splitRatioOwner,
        }))
      );

      if (input.accountId && delta !== 0) {
        const updated = nextAccounts.find((a) => a.id === input.accountId);
        if (updated) {
          await supabase.from("accounts").update({ balance: updated.balance }).eq("id", updated.id);
        }
      }
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const updateTransaction = useCallback(
    async (id: string, patch: Partial<AddTransactionInput>) => {
      const prev = state.transactions.find((t) => t.id === id);
      if (!prev) return;

      const nextTx: Transaction = {
        ...prev,
        type: patch.type ?? prev.type,
        amount: patch.amount ?? prev.amount,
        description: patch.description ?? prev.description,
        accountId: patch.accountId !== undefined ? patch.accountId : prev.accountId,
        categoryId: patch.categoryId !== undefined ? patch.categoryId : prev.categoryId,
        scope: patch.scope ?? prev.scope,
        coupleId: (patch.scope ?? prev.scope) === "shared" ? state.couple?.id : undefined,
        splitRatioOwner: patch.splitRatioOwner ?? prev.splitRatioOwner,
        occurredAt: patch.occurredAt ?? prev.occurredAt,
        userEdited: true,
      };

      const oldDelta = balanceDeltaForTx(prev.type, prev.amount);
      const newDelta = balanceDeltaForTx(nextTx.type, nextTx.amount);

      const nextAccounts = state.accounts.map((acc) => {
        let bal = acc.balance;
        if (acc.id === prev.accountId) bal -= oldDelta;
        if (acc.id === nextTx.accountId) bal += newDelta;
        return bal !== acc.balance ? { ...acc, balance: bal } : acc;
      });

      if (isDemoMode) {
        persistDemo({
          ...state,
          accounts: nextAccounts,
          transactions: state.transactions.map((t) => (t.id === id ? nextTx : t)),
        });
        return;
      }

      const supabase = createClient();
      await supabase
        .from("transactions")
        .update({
          type: nextTx.type,
          amount: nextTx.amount,
          description: nextTx.description,
          account_id: nextTx.accountId ?? null,
          category_id: nextTx.categoryId ?? null,
          scope: nextTx.scope,
          couple_id: nextTx.coupleId ?? null,
          split_ratio_owner: nextTx.splitRatioOwner,
          occurred_at: nextTx.occurredAt,
          user_edited: true,
        })
        .eq("id", id);

      for (const acc of nextAccounts) {
        const orig = state.accounts.find((a) => a.id === acc.id);
        if (orig && orig.balance !== acc.balance) {
          await supabase.from("accounts").update({ balance: acc.balance }).eq("id", acc.id);
        }
      }
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const applyCategoryRule = useCallback(
    async (tx: Transaction, categoryId?: string, forceType?: Transaction["type"]) => {
      const matchText = normalizeMerchantKey(tx.description);
      if (!matchText) return;

      const matchingIds = state.transactions
        .filter(
          (t) =>
            t.id !== tx.id &&
            !t.userEdited &&
            normalizeMerchantKey(t.description) === matchText
        )
        .map((t) => t.id);

      const nextTxs = state.transactions.map((t) => {
        if (!matchingIds.includes(t.id)) return t;
        return {
          ...t,
          categoryId,
          type: forceType ?? t.type,
        };
      });

      if (isDemoMode) {
        persistDemo({
          ...state,
          transactions: nextTxs,
        });
        return;
      }

      const supabase = createClient();
      try {
        await supabase.from("category_rules").upsert(
          {
            user_id: state.profile.id,
            match_text: matchText,
            category_id: categoryId ?? null,
            force_type:
              forceType && (forceType === "expense" || forceType === "income" || forceType === "transfer")
                ? forceType
                : null,
          },
          { onConflict: "user_id,match_text" }
        );
      } catch {
        // Tabela category_rules opcional antes da migration 005
      }

      for (let i = 0; i < matchingIds.length; i += 100) {
        const chunk = matchingIds.slice(i, i + 100);
        await supabase
          .from("transactions")
          .update({
            category_id: categoryId ?? null,
            ...(forceType ? { type: forceType } : {}),
          })
          .in("id", chunk);
      }

      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const target = state.transactions.find((t) => t.id === id);
      const reverseDelta = target ? -balanceDeltaForTx(target.type, target.amount) : 0;
      const nextAccounts = state.accounts.map((acc) =>
        target?.accountId === acc.id ? { ...acc, balance: acc.balance + reverseDelta } : acc
      );

      if (isDemoMode) {
        persistDemo({
          ...state,
          accounts: nextAccounts,
          transactions: state.transactions.filter((t) => t.id !== id),
        });
        return;
      }

      const supabase = createClient();
      await supabase.from("transactions").delete().eq("id", id);
      if (target?.accountId && reverseDelta !== 0) {
        const updated = nextAccounts.find((a) => a.id === target.accountId);
        if (updated) {
          await supabase.from("accounts").update({ balance: updated.balance }).eq("id", updated.id);
        }
      }
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const toggleTransactionScope = useCallback(
    async (id: string) => {
      const target = state.transactions.find((t) => t.id === id);
      if (!target) return;
      await updateTransaction(id, {
        scope: target.scope === "personal" ? "shared" : "personal",
      });
    },
    [state.transactions, updateTransaction]
  );

  const updateCategoryLimit = useCallback(
    async (categoryId: string, monthlyLimit: number) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          categories: state.categories.map((c) =>
            c.id === categoryId ? { ...c, monthlyLimit } : c
          ),
        });
        return;
      }
      const supabase = createClient();
      await supabase.from("categories").update({ monthly_limit: monthlyLimit }).eq("id", categoryId);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const addCategory = useCallback(
    async (input: {
      name: string;
      color?: string;
      monthlyLimit?: number;
      type?: "expense" | "income";
    }) => {
      const trimmed = input.name.trim();
      if (!trimmed) return;
      const color = input.color || "#10B981";
      const type = input.type || "expense";

      if (isDemoMode) {
        const nextCat: Category = {
          id: `cat-${Date.now()}`,
          name: trimmed,
          icon: "tag",
          color,
          monthlyLimit: input.monthlyLimit,
          type,
        };
        persistDemo({
          ...state,
          categories: [...state.categories, nextCat],
        });
        return;
      }

      const supabase = createClient();
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return;

      await supabase.from("categories").insert({
        user_id: userData.user.id,
        name: trimmed,
        icon: "tag",
        color,
        monthly_limit: input.monthlyLimit ?? null,
        type,
      });
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const deleteCategory = useCallback(
    async (categoryId: string) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          categories: state.categories.filter((c) => c.id !== categoryId),
          transactions: state.transactions.map((t) =>
            t.categoryId === categoryId ? { ...t, categoryId: undefined } : t
          ),
        });
        return;
      }

      const supabase = createClient();
      await supabase.from("categories").delete().eq("id", categoryId);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const deleteCategoryRule = useCallback(
    async (ruleId: string) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          categoryRules: (state.categoryRules ?? []).filter((r) => r.id !== ruleId),
        });
        return;
      }
      const supabase = createClient();
      await supabase.from("category_rules").delete().eq("id", ruleId);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const addGoal = useCallback(
    async (title: string, emoji: string, targetAmount: number, targetDate?: string) => {
      const newGoal: SharedGoal = {
        id: `goal-${Date.now()}`,
        coupleId: state.couple?.id ?? "demo-couple-1",
        title,
        emoji,
        coverGradient: "from-emerald-500/25 via-teal-500/10 to-transparent",
        targetAmount,
        targetDate,
        createdBy: state.profile.id,
      };
      if (isDemoMode) {
        persistDemo({ ...state, goals: [...state.goals, newGoal] });
        return;
      }
      if (!state.couple?.id) return;
      const supabase = createClient();
      await supabase.from("shared_goals").insert({
        couple_id: state.couple.id,
        title,
        emoji,
        cover_gradient: newGoal.coverGradient,
        target_amount: targetAmount,
        target_date: targetDate ?? null,
        created_by: state.profile.id,
      });
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const updateGoal = useCallback(
    async (id: string, patch: { title?: string; emoji?: string; targetAmount?: number }) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          goals: state.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
        });
        return;
      }
      const supabase = createClient();
      await supabase
        .from("shared_goals")
        .update({
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.emoji !== undefined ? { emoji: patch.emoji } : {}),
          ...(patch.targetAmount !== undefined ? { target_amount: patch.targetAmount } : {}),
        })
        .eq("id", id);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          goals: state.goals.filter((g) => g.id !== id),
          contributions: state.contributions.filter((c) => c.goalId !== id),
        });
        return;
      }
      const supabase = createClient();
      await supabase.from("shared_goals").delete().eq("id", id);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const addContribution = useCallback(
    async (input: AddContributionInput) => {
      const newContrib: GoalContribution = {
        id: `contrib-${Date.now()}`,
        goalId: input.goalId,
        userId: state.profile.id,
        userName: "Você",
        accountId: input.accountId,
        bankLabel: input.bankLabel,
        amount: input.amount,
        note: input.note,
        status: "confirmed",
        source: "manual",
        reactions: {},
        contributedAt: new Date().toISOString(),
      };
      const goal = state.goals.find((g) => g.id === input.goalId);
      const depositTx: Transaction = {
        id: `tx-dep-${Date.now()}`,
        userId: state.profile.id,
        accountId: input.accountId,
        scope: "personal",
        type: "goal_deposit",
        amount: input.amount,
        description: `Aporte ${goal?.title ?? "Meta"}`,
        occurredAt: new Date().toISOString(),
        source: "manual",
        splitRatioOwner: 0.5,
      };

      const nextAccounts = state.accounts.map((a) =>
        a.id === input.accountId ? { ...a, balance: a.balance + input.amount } : a
      );

      if (isDemoMode) {
        persistDemo({
          ...state,
          accounts: nextAccounts,
          contributions: [newContrib, ...state.contributions],
          transactions: [depositTx, ...state.transactions],
        });
        return;
      }

      const supabase = createClient();
      await supabase.from("goal_contributions").insert({
        goal_id: input.goalId,
        user_id: state.profile.id,
        account_id: input.accountId ?? null,
        bank_label: input.bankLabel,
        amount: input.amount,
        note: input.note ?? null,
        status: "confirmed",
        source: "manual",
      });
      await supabase.from("transactions").insert({
        user_id: state.profile.id,
        account_id: input.accountId ?? null,
        scope: "personal",
        type: "goal_deposit",
        amount: input.amount,
        description: depositTx.description,
        occurred_at: depositTx.occurredAt,
        source: "manual",
      });
      if (input.accountId) {
        const updated = nextAccounts.find((a) => a.id === input.accountId);
        if (updated) {
          await supabase.from("accounts").update({ balance: updated.balance }).eq("id", updated.id);
        }
      }
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const confirmPendingContribution = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          contributions: state.contributions.map((c) =>
            c.id === id ? { ...c, status: "confirmed", note: "Confirmado por você" } : c
          ),
        });
        return;
      }
      const supabase = createClient();
      await supabase.from("goal_contributions").update({ status: "confirmed" }).eq("id", id);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const toggleContributionReaction = useCallback(
    async (id: string, emoji: string) => {
      const target = state.contributions.find((c) => c.id === id);
      if (!target) return;
      const uid = state.profile.id;
      const currentUsers = target.reactions[emoji] ?? [];
      const exists = currentUsers.includes(uid);
      const nextReactions = {
        ...target.reactions,
        [emoji]: exists ? currentUsers.filter((u) => u !== uid) : [...currentUsers, uid],
      };

      if (isDemoMode) {
        persistDemo({
          ...state,
          contributions: state.contributions.map((c) =>
            c.id === id ? { ...c, reactions: nextReactions } : c
          ),
        });
        return;
      }
      const supabase = createClient();
      await supabase.from("goal_contributions").update({ reactions: nextReactions }).eq("id", id);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const settleCoupleBalance = useCallback(
    async (amount: number, note?: string) => {
      if (amount <= 0) return;
      await addTransaction({
        type: "expense",
        amount,
        description: note?.trim() || "Acerto de contas do casal",
        scope: "shared",
        splitRatioOwner: 0,
      });
    },
    [addTransaction]
  );

  const createCoupleSpace = useCallback(
    async (name = "Nosso Espaço") => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          couple: { id: "demo-couple-1", name, inviteCode: "CASAL2026", partnerName: "Aguardando" },
        });
        return;
      }
      const supabase = createClient();
      const { error } = await supabase.rpc("create_couple_space", { p_name: name });
      if (error) throw error;
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const joinCoupleByCode = useCallback(
    async (inviteCode: string) => {
      if (isDemoMode) return;
      const supabase = createClient();
      const { error } = await supabase.rpc("join_couple_by_code", { p_invite_code: inviteCode });
      if (error) throw error;
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase]
  );

  const regenerateCoupleCode = useCallback(async () => {
    if (isDemoMode && state.couple) {
      const code = Math.random().toString(36).slice(2, 10).toUpperCase();
      persistDemo({ ...state, couple: { ...state.couple, inviteCode: code } });
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.rpc("regenerate_couple_invite_code");
    if (error) throw error;
    await loadFromStorageOrSupabase();
  }, [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]);

  const toggleAccountProtected = useCallback(
    async (accountId: string) => {
      const target = state.accounts.find((a) => a.id === accountId);
      if (!target) return;
      await updateAccount(accountId, { isProtected: !target.isProtected });
    },
    [state.accounts, updateAccount]
  );

  const linkAccountToGoal = useCallback(
    async (accountId: string, goalId?: string) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          accounts: state.accounts.map((a) =>
            a.id === accountId ? { ...a, linkedGoalId: goalId } : a
          ),
        });
        return;
      }
      const supabase = createClient();
      await supabase
        .from("accounts")
        .update({ linked_goal_id: goalId ?? null })
        .eq("id", accountId);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const importTransactionsBatch = useCallback(
    async (incoming: Transaction[]) => {
      const { toInsert, mergedExternalIds } = reconcileIncomingTransactions(
        state.transactions,
        incoming
      );

      if (isDemoMode) {
        const mergedMap = new Map(mergedExternalIds.map((m) => [m.targetId, m.externalId]));
        const updatedExisting = state.transactions.map((t) =>
          mergedMap.has(t.id) ? { ...t, externalId: mergedMap.get(t.id) } : t
        );
        persistDemo({
          ...state,
          transactions: [...toInsert, ...updatedExisting],
        });
        return { inserted: toInsert.length, merged: mergedExternalIds.length };
      }

      const supabase = createClient();
      if (toInsert.length > 0) {
        await supabase.from("transactions").insert(
          toInsert.map((t) => ({
            user_id: state.profile.id,
            account_id: t.accountId ?? null,
            scope: t.scope,
            type: t.type,
            amount: t.amount,
            description: t.description,
            occurred_at: t.occurredAt,
            source: t.source,
            external_id: t.externalId ?? null,
          }))
        );
      }
      for (const m of mergedExternalIds) {
        await supabase
          .from("transactions")
          .update({ external_id: m.externalId })
          .eq("id", m.targetId);
      }
      await loadFromStorageOrSupabase();
      return { inserted: toInsert.length, merged: mergedExternalIds.length };
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const resetDemoState = useCallback(() => {
    persistDemo(getInitialDemoState());
  }, [persistDemo]);

  const summary = useMemo(
    () =>
      calculateFreeToSpend(
        state.accounts,
        state.transactions,
        state.recurringBills,
        state.profile.paydayDay
      ),
    [state.accounts, state.transactions, state.recurringBills, state.profile.paydayDay]
  );

  return (
    <FinanceContext.Provider
      value={{
        ...state,
        isLoading,
        isDemoMode,
        hideValues,
        theme,
        themePreset,
        summary,
        toggleHideValues,
        toggleTheme,
        setThemePreset,
        updateProfile,
        signOut,
        addAccount,
        updateAccount,
        deleteAccount,
        transferBetweenAccounts,
        payCreditCardBill,
        addRecurringBill,
        deleteRecurringBill,
        toggleBillPaidCurrentMonth,
        addTransaction,
        updateTransaction,
        applyCategoryRule,
        deleteTransaction,
        toggleTransactionScope,
        updateCategoryLimit,
        addCategory,
        deleteCategory,
        deleteCategoryRule,
        addGoal,
        updateGoal,
        deleteGoal,
        addContribution,
        confirmPendingContribution,
        toggleContributionReaction,
        settleCoupleBalance,
        createCoupleSpace,
        joinCoupleByCode,
        regenerateCoupleCode,
        toggleAccountProtected,
        linkAccountToGoal,
        importTransactionsBatch,
        refreshData: loadFromStorageOrSupabase,
        resetDemoState,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error("useFinance deve ser usado dentro de FinanceProvider");
  return ctx;
}
