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
import type {
  Account,
  Category,
  Couple,
  FreeToSpendSummary,
  GoalContribution,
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
  installments?: number;
  occurredAt?: string;
  source?: "manual" | "telegram" | "pluggy" | "ofx";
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
  summary: FreeToSpendSummary;
  toggleHideValues: () => void;
  toggleTheme: () => void;
  addTransaction: (input: AddTransactionInput) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  toggleTransactionScope: (id: string) => Promise<void>;
  addGoal: (title: string, emoji: string, targetAmount: number, targetDate?: string) => Promise<void>;
  addContribution: (input: AddContributionInput) => Promise<void>;
  confirmPendingContribution: (id: string) => Promise<void>;
  toggleContributionReaction: (id: string, emoji: string) => Promise<void>;
  toggleAccountProtected: (accountId: string) => Promise<void>;
  linkAccountToGoal: (accountId: string, goalId?: string) => Promise<void>;
  importTransactionsBatch: (incoming: Transaction[]) => Promise<{ inserted: number; merged: number }>;
  resetDemoState: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

function getInitialDemoState(): FinanceState {
  return {
    profile: DEMO_PROFILE,
    couple: DEMO_COUPLE,
    accounts: DEMO_ACCOUNTS,
    categories: DEMO_CATEGORIES,
    transactions: DEMO_TRANSACTIONS,
    goals: DEMO_GOALS,
    contributions: DEMO_CONTRIBUTIONS,
    recurringBills: DEMO_RECURRING_BILLS,
  };
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FinanceState>(getInitialDemoState);
  const [isLoading, setIsLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(true);
  const [hideValues, setHideValues] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    try {
      const prefsRaw = localStorage.getItem(PREFS_STORAGE_KEY);
      if (prefsRaw) {
        const prefs = JSON.parse(prefsRaw) as { hideValues?: boolean; theme?: "dark" | "light" };
        if (typeof prefs.hideValues === "boolean") setHideValues(prefs.hideValues);
        if (prefs.theme === "light" || prefs.theme === "dark") {
          setTheme(prefs.theme);
          document.documentElement.classList.toggle("light", prefs.theme === "light");
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const loadFromStorageOrSupabase = useCallback(async () => {
    setIsLoading(true);
    if (!isSupabaseConfigured()) {
      try {
        const raw = localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) {
          setState(JSON.parse(raw) as FinanceState);
        }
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
      const [profRes, accRes, catRes, txRes, billsRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", uid).single(),
        supabase.from("accounts").select("*").order("created_at"),
        supabase.from("categories").select("*"),
        supabase.from("transactions").select("*").order("occurred_at", { ascending: false }).limit(200),
        supabase.from("recurring_bills").select("*"),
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
            partnerName: partner?.full_name ?? "Parceiro(a)",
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

  // Supabase Realtime para atualizar metas do casal ao vivo nos 2 celulares
  useEffect(() => {
    if (isDemoMode || !isSupabaseConfigured() || !state.couple?.id) return;
    const supabase = createClient();
    const channel = supabase
      .channel("solv-couple-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "goal_contributions" },
        () => void loadFromStorageOrSupabase()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "shared_goals" },
        () => void loadFromStorageOrSupabase()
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
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ hideValues: next, theme }));
      } catch {
        // ignore
      }
      return next;
    });
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("light", next === "light");
      try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ hideValues, theme: next }));
      } catch {
        // ignore
      }
      return next;
    });
  }, [hideValues]);

  const addTransaction = useCallback(
    async (input: AddTransactionInput) => {
      const totalInst = input.installments && input.installments > 1 ? input.installments : 1;
      const newTx: Transaction = {
        id: `tx-${Date.now()}`,
        userId: state.profile.id,
        coupleId: input.scope === "shared" ? state.couple?.id : undefined,
        accountId: input.accountId,
        categoryId: input.categoryId,
        scope: input.scope,
        type: input.type,
        amount: input.amount,
        description:
          totalInst > 1 ? `${input.description} (1/${totalInst})` : input.description,
        occurredAt: input.occurredAt ?? new Date().toISOString(),
        installmentNumber: totalInst > 1 ? 1 : undefined,
        installmentTotal: totalInst > 1 ? totalInst : undefined,
        paymentMethod: "pix",
        source: input.source ?? "manual",
        splitRatioOwner: 0.5,
      };

      const nextAccounts = state.accounts.map((acc) => {
        if (acc.id !== input.accountId) return acc;
        if (input.type === "expense") return { ...acc, balance: acc.balance - input.amount };
        if (input.type === "income") return { ...acc, balance: acc.balance + input.amount };
        return acc;
      });

      if (isDemoMode) {
        persistDemo({
          ...state,
          accounts: nextAccounts,
          transactions: [newTx, ...state.transactions],
        });
        return;
      }

      const supabase = createClient();
      await supabase.from("transactions").insert({
        user_id: state.profile.id,
        couple_id: newTx.coupleId ?? null,
        account_id: newTx.accountId ?? null,
        category_id: newTx.categoryId ?? null,
        scope: newTx.scope,
        type: newTx.type,
        amount: newTx.amount,
        description: newTx.description,
        occurred_at: newTx.occurredAt,
        installment_number: newTx.installmentNumber ?? null,
        installment_total: newTx.installmentTotal ?? null,
        source: newTx.source,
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

  const deleteTransaction = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        persistDemo({
          ...state,
          transactions: state.transactions.filter((t) => t.id !== id),
        });
        return;
      }
      const supabase = createClient();
      await supabase.from("transactions").delete().eq("id", id);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const toggleTransactionScope = useCallback(
    async (id: string) => {
      const target = state.transactions.find((t) => t.id === id);
      if (!target) return;
      const nextScope = target.scope === "personal" ? "shared" : "personal";
      if (isDemoMode) {
        persistDemo({
          ...state,
          transactions: state.transactions.map((t) =>
            t.id === id ? { ...t, scope: nextScope, coupleId: state.couple?.id } : t
          ),
        });
        return;
      }
      const supabase = createClient();
      await supabase
        .from("transactions")
        .update({ scope: nextScope, couple_id: nextScope === "shared" ? state.couple?.id ?? null : null })
        .eq("id", id);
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
      await supabase
        .from("goal_contributions")
        .update({ status: "confirmed" })
        .eq("id", id);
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
      await supabase
        .from("goal_contributions")
        .update({ reactions: nextReactions })
        .eq("id", id);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const toggleAccountProtected = useCallback(
    async (accountId: string) => {
      const target = state.accounts.find((a) => a.id === accountId);
      if (!target) return;
      const nextVal = !target.isProtected;
      if (isDemoMode) {
        persistDemo({
          ...state,
          accounts: state.accounts.map((a) =>
            a.id === accountId ? { ...a, isProtected: nextVal } : a
          ),
        });
        return;
      }
      const supabase = createClient();
      await supabase.from("accounts").update({ is_protected: nextVal }).eq("id", accountId);
      await loadFromStorageOrSupabase();
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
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
      await loadFromStorageOrSupabase();
      return { inserted: toInsert.length, merged: mergedExternalIds.length };
    },
    [isDemoMode, loadFromStorageOrSupabase, persistDemo, state]
  );

  const resetDemoState = useCallback(() => {
    const fresh = getInitialDemoState();
    persistDemo(fresh);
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
        summary,
        toggleHideValues,
        toggleTheme,
        addTransaction,
        deleteTransaction,
        toggleTransactionScope,
        addGoal,
        addContribution,
        confirmPendingContribution,
        toggleContributionReaction,
        toggleAccountProtected,
        linkAccountToGoal,
        importTransactionsBatch,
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
