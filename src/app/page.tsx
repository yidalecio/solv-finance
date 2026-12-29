"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  CreditCard,
  Landmark,
  Lock,
  Search,
  Send,
  Sparkles,
  Tag,
  TrendingUp,
} from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { formatBRL } from "@/lib/finance-engine";
import { InstitutionBadge } from "@/components/InstitutionBadge";
import { TransactionEditSheet } from "@/components/TransactionEditSheet";
import { CategoriesManagerSheet } from "@/components/CategoriesManagerSheet";
import type { Transaction } from "@/types/finance";

export default function HomePage() {
  const {
    accounts,
    categories,
    transactions,
    recurringBills,
    summary,
    hideValues,
    isDemoMode,
    updateTransaction,
    applyCategoryRule,
  } = useFinance();

  const [query, setQuery] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | "personal" | "shared">("all");
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [askPrompt, setAskPrompt] = useState("");
  const [skippedTriageIds, setSkippedTriageIds] = useState<string[]>([]);
  const [triageResolvedCount, setTriageResolvedCount] = useState(0);
  const [saveRuleOnTriage, setSaveRuleOnTriage] = useState(true);
  const [triageAiLoading, setTriageAiLoading] = useState(false);
  const [triageAiHint, setTriageAiHint] = useState<string | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const openEditSheet = (tx: Transaction) => {
    setSelectedTx(tx);
  };

  const nextBill = useMemo(() => {
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const todayDay = now.getDate();
    const unpaid = recurringBills.filter((b) => b.active && b.lastPaidMonth !== monthPrefix);
    return unpaid.find((b) => b.dueDay >= todayDay) ?? unpaid[0] ?? null;
  }, [recurringBills]);

  const cardLimitTotal = useMemo(
    () =>
      accounts
        .filter((a) => a.type === "credit_card")
        .reduce((sum, a) => sum + (a.creditLimit ?? 0), 0),
    [accounts]
  );

  const cardUsagePercent =
    cardLimitTotal > 0
      ? Math.min(100, Math.round((summary.openCardTotal / cardLimitTotal) * 100))
      : 0;

  const filteredTransactions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const todayIso = new Date().toISOString().slice(0, 10);
    return transactions
      .filter((t) => {
        if (t.occurredAt.slice(0, 10) > todayIso) return false;
        if (scopeFilter !== "all" && t.scope !== scopeFilter) return false;
        if (accountFilter !== "all" && t.accountId !== accountFilter) return false;
        if (q) {
          const matchDesc = t.description.toLowerCase().includes(q);
          const matchMerch = t.merchant?.toLowerCase().includes(q) ?? false;
          if (!matchDesc && !matchMerch) return false;
        }
        return true;
      })
      .slice(0, 25);
  }, [transactions, query, scopeFilter, accountFilter]);

  const getAccount = (id?: string) => accounts.find((a) => a.id === id);
  const getCategory = (id?: string) => categories.find((c) => c.id === id);

  const currentMonthKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }, []);

  const monthPace = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const day = now.getDate();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthPct = Math.round((day / daysInMonth) * 100);

    const prevDate = new Date(year, month - 1, 1);
    const prevKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;
    let curMtd = 0;
    let prevMtd = 0;
    for (const t of transactions) {
      if (t.type !== "expense") continue;
      const tDay = parseInt(t.occurredAt.slice(8, 10), 10);
      if (tDay > day) continue;
      if (t.occurredAt.startsWith(currentMonthKey)) curMtd += t.amount;
      else if (t.occurredAt.startsWith(prevKey)) prevMtd += t.amount;
    }
    const deltaPct = prevMtd > 0 ? Math.round(((curMtd - prevMtd) / prevMtd) * 100) : null;
    return { day, daysInMonth, monthPct, curMtd, prevMtd, deltaPct };
  }, [transactions, currentMonthKey]);

  const uncategorizedExpenses = useMemo(() => {
    return transactions.filter(
      (t) =>
        t.type === "expense" &&
        !t.categoryId &&
        t.occurredAt.startsWith(currentMonthKey) &&
        !skippedTriageIds.includes(t.id)
    );
  }, [transactions, currentMonthKey, skippedTriageIds]);

  const triageItem = uncategorizedExpenses[0] ?? null;

  const quickCategories = useMemo(
    () => categories.filter((c) => c.type === "expense").slice(0, 5),
    [categories]
  );

  const budgetAlert = useMemo(() => {
    const spentByCat = new Map<string, number>();
    for (const t of transactions) {
      if (t.type === "expense" && t.categoryId && t.occurredAt.startsWith(currentMonthKey)) {
        spentByCat.set(t.categoryId, (spentByCat.get(t.categoryId) ?? 0) + t.amount);
      }
    }
    for (const cat of categories) {
      if (cat.monthlyLimit && cat.monthlyLimit > 0) {
        const spent = spentByCat.get(cat.id) ?? 0;
        const pct = Math.round((spent / cat.monthlyLimit) * 100);
        if (pct >= 85) {
          return { name: cat.name, pct };
        }
      }
    }
    return null;
  }, [transactions, categories, currentMonthKey]);

  const handleOpenAskSolv = (e: React.FormEvent) => {
    e.preventDefault();
    const q = askPrompt.trim();
    if (!q) return;
    setAskPrompt("");
    window.dispatchEvent(new CustomEvent("solv:open-ai", { detail: { prompt: q } }));
  };

  const handleTriageAssign = async (
    tx: Transaction,
    categoryId?: string,
    forceType?: Transaction["type"]
  ) => {
    setTriageAiHint(null);
    if (saveRuleOnTriage) {
      await applyCategoryRule(tx, categoryId, forceType);
    } else {
      await updateTransaction(tx.id, {
        ...(categoryId !== undefined ? { categoryId } : {}),
        ...(forceType ? { type: forceType, categoryId: forceType === "transfer" ? undefined : categoryId } : {}),
      });
    }
    setTriageResolvedCount((c) => c + 1);
  };

  const handleTriageAiSuggest = async (tx: Transaction) => {
    setTriageAiLoading(true);
    setTriageAiHint(null);
    try {
      if (isDemoMode) {
        const fallbackCat = quickCategories[0];
        if (fallbackCat) {
          setTriageAiHint(`Sugestão: ${fallbackCat.name}`);
        }
        return;
      }
      const res = await fetch("/api/ai/categorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: tx.description, amount: tx.amount }),
      });
      const data = (await res.json()) as { categoryName?: string; categoryId?: string };
      if (data.categoryId) {
        await handleTriageAssign(tx, data.categoryId);
      } else if (data.categoryName) {
        setTriageAiHint(`Sugestão IA: ${data.categoryName}`);
      } else {
        setTriageAiHint("Não foi possível sugerir automaticamente.");
      }
    } catch {
      setTriageAiHint("Erro ao consultar IA.");
    } finally {
      setTriageAiLoading(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Onboarding limpo quando usuário real ainda não tem contas */}
      {!isDemoMode && accounts.length === 0 && (
        <section className="rounded-3xl border border-emeraldAccent/40 bg-emeraldAccent/10 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-ink">Bem-vindo ao seu painel real!</h2>
              <p className="mt-1 text-xs text-muted">
                Comece cadastrando seus bancos (Inter, Santander, PicPay, 99Pay) e conecte o espaço do casal.
              </p>
            </div>
            <Link
              href="/bancos"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emeraldAccent px-4 text-xs font-bold text-slate-950"
            >
              <Landmark className="h-4 w-4" />
              Cadastrar Bancos
            </Link>
          </div>
        </section>
      )}

      {/* Hero Card — Design Fintech Moderno (camadas + tipografia geométrica) */}
      <section className="hero-card-surface rounded-3xl border border-borderSubtle p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-medium text-muted">Livre para gastar no mês</p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">
              {formatBRL(summary.freeToSpend, hideValues)}
            </h1>
            <p className="mt-1.5 text-xs text-muted">
              Contas fixas já descontadas • Reserva Blindada protegida
            </p>
            {summary.openCardTotal > 0 && (
              <p
                className={`mt-1 text-xs font-medium ${
                  summary.freeToSpend - summary.openCardTotal < 0
                    ? "text-coralAccent"
                    : "text-muted"
                }`}
              >
                Se pagar faturas agora:{" "}
                <span className="font-semibold tabular-nums">
                  {formatBRL(summary.freeToSpend - summary.openCardTotal, hideValues)}
                </span>
              </p>
            )}
          </div>

          <div className="inline-flex w-fit items-center gap-2 rounded-2xl bg-emeraldAccent/12 px-3.5 py-2 text-left sm:flex-col sm:items-end sm:gap-0.5 sm:text-right">
            <p className="text-[11px] font-medium text-emeraldAccent">
              Teto ({summary.daysUntilPayday}d)
            </p>
            <p className="text-base font-bold tabular-nums text-emeraldAccent sm:text-lg">
              {formatBRL(summary.dailyCap, hideValues)}/dia
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-borderSubtle pt-3 text-xs">
          <div>
            <span className="text-muted">Entradas</span>
            <p className="mt-0.5 font-bold tabular-nums text-emeraldAccent">
              {formatBRL(summary.monthlyIncome, hideValues)}
            </p>
          </div>
          <div>
            <span className="text-muted">Gastos</span>
            <p className="mt-0.5 font-bold tabular-nums text-ink">
              {formatBRL(summary.monthlyExpense, hideValues)}
            </p>
          </div>
          <div>
            <span className="text-muted">Guardado</span>
            <p className="mt-0.5 font-bold tabular-nums text-coupleAccent">
              {formatBRL(summary.monthlySaved, hideValues)}
            </p>
          </div>
        </div>

        {/* Ritmo do Mês + Comparativo até hoje */}
        <div className="mt-3.5 border-t border-borderSubtle pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <span>
              Ritmo do mês: <strong className="text-ink">Dia {monthPace.day}/{monthPace.daysInMonth}</strong> ({monthPace.monthPct}%)
            </span>
            {monthPace.deltaPct !== null && (
              <span
                className={`font-semibold ${
                  monthPace.deltaPct <= 0 ? "text-emeraldAccent" : "text-amberAccent"
                }`}
              >
                {monthPace.deltaPct <= 0
                  ? `${Math.abs(monthPace.deltaPct)}% menos gastos vs. mês passado`
                  : `${monthPace.deltaPct}% acima do mês passado`}
              </span>
            )}
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
            <div
              className="h-full rounded-full bg-emeraldAccent transition-all duration-300"
              style={{ width: `${monthPace.monthPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* IA Proativa no Início ("Pergunte ao Solv...") + Alerta */}
      <section className="space-y-2">
        <form
          onSubmit={handleOpenAskSolv}
          className="flex items-center gap-2 rounded-2xl border border-borderSubtle bg-surface px-3 py-1.5"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-emeraldAccent" />
          <input
            type="text"
            value={askPrompt}
            onChange={(e) => setAskPrompt(e.target.value)}
            placeholder="Pergunte ao Solv... (ex.: onde posso economizar?)"
            aria-label="Pergunte ao Solv"
            className="min-h-[40px] flex-1 bg-transparent text-base text-ink placeholder:text-muted focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={!askPrompt.trim()}
            aria-label="Enviar pergunta ao Solv"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emeraldAccent text-slate-950 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        {budgetAlert && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amberAccent/30 bg-amberAccent/10 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-amberAccent">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                <strong>{budgetAlert.name}</strong> já atingiu{" "}
                <strong>{budgetAlert.pct}%</strong> do teto mensal.
              </span>
            </div>
            <Link href="/analytics" className="shrink-0 font-semibold text-amberAccent underline">
              Ver
            </Link>
          </div>
        )}
      </section>

      {/* Triagem em 1 toque (Pierre-inspired + Progresso) */}
      {!triageItem && triageResolvedCount > 0 && (
        <section className="flex items-center justify-between gap-3 rounded-2xl border border-emeraldAccent/30 bg-emeraldAccent/10 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-emeraldAccent">
            <Check className="h-4 w-4 shrink-0" />
            <span>
              Triagem em dia! Você organizou {triageResolvedCount} lançamento{triageResolvedCount > 1 ? "s" : ""} agora.
            </span>
          </div>
        </section>
      )}
      {triageItem && (
        <section className="rounded-3xl border border-emeraldAccent/25 bg-surface p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 rounded-full bg-emeraldAccent" />
              <h2 className="text-xs font-bold uppercase tracking-wide text-emeraldAccent">
                Triagem rápida ({uncategorizedExpenses.length} pendente{uncategorizedExpenses.length > 1 ? "s" : ""})
              </h2>
            </div>
            <div className="flex items-center gap-3">
              {triageResolvedCount > 0 && (
                <span className="text-[11px] font-semibold text-emeraldAccent">
                  {triageResolvedCount} feito{triageResolvedCount > 1 ? "s" : ""}
                </span>
              )}
              <button
                type="button"
                onClick={() => setSkippedTriageIds((prev) => [...prev, triageItem.id])}
                className="text-xs font-medium text-muted hover:text-ink"
              >
                Pular
              </button>
            </div>
          </div>
          {triageResolvedCount + uncategorizedExpenses.length > 1 && (
            <div className="mb-2.5 h-1 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className="h-full rounded-full bg-emeraldAccent transition-all duration-300"
                style={{
                  width: `${Math.round(
                    (triageResolvedCount /
                      (triageResolvedCount + uncategorizedExpenses.length)) *
                      100
                  )}%`,
                }}
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-canvas p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{triageItem.description}</p>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                {getAccount(triageItem.accountId) && (
                  <InstitutionBadge institution={getAccount(triageItem.accountId)!.institution} />
                )}
                <span>
                  {new Date(triageItem.occurredAt).toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    month: "short",
                  })}
                </span>
              </div>
            </div>
            <p className="shrink-0 text-sm font-bold tabular-nums text-ink">
              -{formatBRL(triageItem.amount, hideValues)}
            </p>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {quickCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => void handleTriageAssign(triageItem, cat.id)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-elevated px-3 text-xs font-semibold text-ink transition-colors hover:bg-emeraldAccent/15 hover:text-emeraldAccent active:scale-95"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                {cat.name}
              </button>
            ))}
            <button
              type="button"
              disabled={triageAiLoading}
              onClick={() => void handleTriageAiSuggest(triageItem)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-emeraldAccent/15 px-3 text-xs font-semibold text-emeraldAccent active:scale-95 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {triageAiLoading ? "..." : "IA"}
            </button>
            <button
              type="button"
              onClick={() => void handleTriageAssign(triageItem, undefined, "transfer")}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-elevated px-3 text-xs font-semibold text-muted hover:text-ink active:scale-95"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Transferência
            </button>
          </div>

          {triageAiHint && (
            <p className="mt-2 text-xs font-medium text-emeraldAccent">{triageAiHint}</p>
          )}

          <label className="mt-3 flex cursor-pointer items-center gap-2 text-[11px] text-muted">
            <input
              type="checkbox"
              checked={saveRuleOnTriage}
              onChange={(e) => setSaveRuleOnTriage(e.target.checked)}
              className="h-3.5 w-3.5 accent-emerald-500"
            />
            <span>
              <Check className="mr-0.5 inline h-3 w-3 text-emeraldAccent" />
              Lembrar para próximos lançamentos iguais
            </span>
          </label>
        </section>
      )}

      {/* Bento Grid 2x2 */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-borderSubtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Reserva Blindada</span>
            <Lock className="h-4 w-4 text-emeraldAccent" />
          </div>
          <p className="mt-2 text-lg font-bold tabular-nums">
            {formatBRL(summary.protectedTotal, hideValues)}
          </p>
          <p className="mt-1 text-[11px] text-emeraldAccent">Intocável • Fora do saldo livre</p>
        </div>

        <div className="rounded-2xl border border-borderSubtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Faturas Abertas</span>
            <CreditCard className="h-4 w-4 text-amberAccent" />
          </div>
          <p className="mt-2 text-lg font-bold tabular-nums">
            {formatBRL(summary.openCardTotal, hideValues)}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
            <div
              className="h-full rounded-full bg-amberAccent transition-all"
              style={{ width: `${cardUsagePercent}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-muted">{cardUsagePercent}% do limite total</p>
        </div>

        <div className="rounded-2xl border border-borderSubtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Rendimento CDI</span>
            <TrendingUp className="h-4 w-4 text-emeraldAccent" />
          </div>
          <p className="mt-2 text-lg font-bold tabular-nums text-emeraldAccent">
            +{formatBRL(summary.estimatedMonthlyYield, hideValues)}
          </p>
          <p className="mt-1 text-[11px] text-muted">Estimativa líquida mensal</p>
        </div>

        <div className="rounded-2xl border border-borderSubtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Próximo Vencimento</span>
            <CalendarClock className="h-4 w-4 text-muted" />
          </div>
          {nextBill ? (
            <>
              <p className="mt-2 text-lg font-bold tabular-nums">
                {formatBRL(nextBill.amount, hideValues)}
              </p>
              <p className="mt-1 truncate text-[11px] text-muted">
                {nextBill.title} • Dia {nextBill.dueDay}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">Tudo pago neste mês</p>
          )}
        </div>
      </section>

      {/* Feed de Lançamentos Recentes */}
      <section className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold">Últimos Lançamentos</h2>
            <Link
              href="/lancamentos"
              className="text-xs font-semibold text-emeraldAccent hover:underline"
            >
              Ver todos →
            </Link>
          </div>
          <button
            type="button"
            onClick={() => setCategoriesOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-elevated px-3 text-xs font-medium text-muted hover:text-ink"
          >
            <Tag className="h-3.5 w-3.5" />
            Categorias
          </button>
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar gasto..."
              aria-label="Buscar lançamento"
              className="w-full rounded-xl border border-borderSubtle bg-canvas py-2 pl-9 pr-3 text-base text-ink placeholder:text-muted focus:border-emeraldAccent focus:outline-none sm:text-sm"
            />
          </div>
        </div>

        {/* Filtros rápidos */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "Todos" },
              { id: "personal", label: "Pessoal" },
              { id: "shared", label: "Compartilhado" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setScopeFilter(f.id)}
              className={`min-h-[40px] rounded-full px-3.5 text-xs font-semibold ${
                scopeFilter === f.id
                  ? "bg-emeraldAccent/15 text-emeraldAccent"
                  : "bg-elevated text-muted"
              }`}
            >
              {f.label}
            </button>
          ))}

          {accounts.length > 0 && (
            <select
              aria-label="Filtrar por banco"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="ml-auto min-h-[34px] rounded-xl border border-borderSubtle bg-canvas px-2.5 text-xs text-ink"
            >
              <option value="all">Todos os bancos</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-borderSubtle py-8 text-center text-sm text-muted">
            Nenhum lançamento encontrado. Toque no botão <strong className="text-ink">+</strong> para registrar.
          </div>
        ) : (
          <ul className="divide-y divide-borderSubtle">
            {filteredTransactions.map((tx) => {
              const acc = getAccount(tx.accountId);
              const cat = getCategory(tx.categoryId);
              const isIncome = tx.type === "income";
              const isGoal = tx.type === "goal_deposit";
              const isTransfer = tx.type === "transfer";

              return (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => openEditSheet(tx)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-elevated/40 rounded-xl px-2 -mx-2"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          isIncome
                            ? "bg-emeraldAccent/15 text-emeraldAccent"
                            : isGoal
                              ? "bg-coupleAccent/15 text-coupleAccent"
                              : "bg-elevated text-muted"
                        }`}
                      >
                        {isIncome ? (
                          <ArrowDownLeft className="h-5 w-5" />
                        ) : isGoal ? (
                          <Sparkles className="h-5 w-5" />
                        ) : isTransfer ? (
                          <ArrowLeftRight className="h-5 w-5" />
                        ) : (
                          <ArrowUpRight className="h-5 w-5" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {tx.description}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                          {acc && <InstitutionBadge institution={acc.institution} />}
                          {cat && <span>{cat.name}</span>}
                          {tx.scope === "shared" && (
                            <span className="rounded-md bg-coupleAccent/15 px-1.5 py-0.5 text-[10px] text-coupleAccent">
                              Compartilhado ({Math.round(tx.splitRatioOwner * 100)}/{Math.round((1 - tx.splitRatioOwner) * 100)})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          isIncome
                            ? "text-emeraldAccent"
                            : isGoal
                              ? "text-coupleAccent"
                              : isTransfer
                                ? "text-muted"
                                : "text-ink"
                        }`}
                      >
                        {isIncome ? "+" : isTransfer ? "" : "-"}
                        {formatBRL(tx.amount, hideValues)}
                      </p>
                      <p className="text-[11px] text-muted">
                        {new Date(tx.occurredAt).toLocaleDateString("pt-BR", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Sheet Completo de Edição & Exclusão */}
      <TransactionEditSheet tx={selectedTx} onClose={() => setSelectedTx(null)} />
      <CategoriesManagerSheet open={categoriesOpen} onClose={() => setCategoriesOpen(false)} />
    </div>
  );
}
