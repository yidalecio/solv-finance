"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
} from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { formatBRL } from "@/lib/finance-engine";
import { InstitutionBadge } from "@/components/InstitutionBadge";
import { TransactionEditSheet } from "@/components/TransactionEditSheet";
import type { Transaction, TransactionType } from "@/types/finance";

function LancamentosContent() {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category") || "all";
  const initialMonthOffset = Number(searchParams.get("monthOffset") || "0");
  const { accounts, categories, transactions, hideValues } = useFinance();

  const [monthOffset, setMonthOffset] = useState(
    Number.isFinite(initialMonthOffset) ? initialMonthOffset : 0
  );
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | TransactionType>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategory);
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const selectedDate = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);

  const selectedMonthKey = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, "0")}`;
  const selectedMonthLabel = selectedDate.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (!t.occurredAt.startsWith(selectedMonthKey)) return false;
        if (typeFilter !== "all" && t.type !== typeFilter) return false;
        if (categoryFilter === "uncategorized" && t.categoryId) return false;
        if (
          categoryFilter !== "all" &&
          categoryFilter !== "uncategorized" &&
          t.categoryId !== categoryFilter
        ) {
          return false;
        }
        if (accountFilter !== "all" && t.accountId !== accountFilter) return false;
        if (q) {
          const matchDesc = t.description.toLowerCase().includes(q);
          const matchMerch = t.merchant?.toLowerCase().includes(q) ?? false;
          if (!matchDesc && !matchMerch) return false;
        }
        return true;
      })
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  }, [transactions, selectedMonthKey, typeFilter, categoryFilter, accountFilter, query]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let transfer = 0;
    for (const t of filtered) {
      if (t.type === "income") income += t.amount;
      else if (t.type === "expense") expense += t.amount;
      else if (t.type === "transfer") transfer += t.amount;
    }
    return {
      income: Math.round(income * 100) / 100,
      expense: Math.round(expense * 100) / 100,
      transfer: Math.round(transfer * 100) / 100,
    };
  }, [filtered]);

  const groupedByDay = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      const dayKey = tx.occurredAt.slice(0, 10);
      const list = map.get(dayKey) ?? [];
      list.push(tx);
      map.set(dayKey, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const getAccount = (id?: string) => accounts.find((a) => a.id === id);
  const getCategory = (id?: string) => categories.find((c) => c.id === id);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            aria-label="Voltar ao início"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-borderSubtle bg-surface text-muted hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Todos os Lançamentos</h1>
            <p className="text-xs text-muted">
              Histórico completo por mês (incluindo parcelas futuras)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-2xl border border-borderSubtle bg-surface p-1">
          <button
            type="button"
            onClick={() => setMonthOffset((m) => m - 1)}
            aria-label="Mês anterior"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-elevated hover:text-ink"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[130px] text-center text-xs font-semibold capitalize">
            {selectedMonthLabel}
          </span>
          <button
            type="button"
            onClick={() => setMonthOffset((m) => m + 1)}
            aria-label="Próximo mês"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-elevated hover:text-ink"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Totais do filtro */}
      <section className="grid grid-cols-3 gap-2">
        <div className="min-w-0 rounded-2xl border border-borderSubtle bg-surface p-2.5 sm:p-3">
          <p className="text-[11px] text-muted">Entradas</p>
          <p className="mt-0.5 truncate text-xs font-bold tabular-nums text-emeraldAccent sm:text-sm">
            {formatBRL(totals.income, hideValues)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-borderSubtle bg-surface p-2.5 sm:p-3">
          <p className="text-[11px] text-muted">Gastos</p>
          <p className="mt-0.5 truncate text-xs font-bold tabular-nums text-ink sm:text-sm">
            {formatBRL(totals.expense, hideValues)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-borderSubtle bg-surface p-2.5 sm:p-3">
          <p className="text-[11px] text-muted">Transferências</p>
          <p className="mt-0.5 truncate text-xs font-bold tabular-nums text-muted sm:text-sm">
            {formatBRL(totals.transfer, hideValues)}
          </p>
        </div>
      </section>

      {/* Busca e Filtros */}
      <section className="rounded-3xl border border-borderSubtle bg-surface p-4 space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar descrição ou estabelecimento..."
            className="min-h-[42px] w-full rounded-xl border border-borderSubtle bg-canvas py-2 pl-9 pr-3 text-base text-ink placeholder:text-muted focus:border-emeraldAccent focus:outline-none sm:text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as "all" | TransactionType)}
            aria-label="Filtrar por tipo"
            className="min-h-[40px] rounded-xl border border-borderSubtle bg-canvas px-2.5 py-2 text-xs text-ink"
          >
            <option value="all">Todos tipos</option>
            <option value="expense">Gastos</option>
            <option value="income">Entradas</option>
            <option value="transfer">Transferências</option>
            <option value="goal_deposit">Aportes</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filtrar por categoria"
            className="min-h-[40px] rounded-xl border border-borderSubtle bg-canvas px-2.5 py-2 text-xs text-ink"
          >
            <option value="all">Todas categorias</option>
            <option value="uncategorized">Sem categoria</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            aria-label="Filtrar por conta"
            className="col-span-2 min-h-[40px] rounded-xl border border-borderSubtle bg-canvas px-2.5 py-2 text-xs text-ink sm:col-span-1"
          >
            <option value="all">Todas contas</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Lista agrupada por dia */}
      {groupedByDay.length === 0 ? (
        <div className="rounded-3xl border border-borderSubtle bg-surface p-8 text-center text-xs text-muted">
          Nenhum lançamento encontrado neste filtro.
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByDay.map(([dayKey, dayTxs]) => {
            const label = new Date(`${dayKey}T12:00:00Z`).toLocaleDateString("pt-BR", {
              weekday: "short",
              day: "2-digit",
              month: "short",
            });

            return (
              <section
                key={dayKey}
                className="rounded-3xl border border-borderSubtle bg-surface p-4"
              >
                <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
                  {label}
                </h2>
                <ul className="divide-y divide-borderSubtle/70">
                  {dayTxs.map((tx) => {
                    const acc = getAccount(tx.accountId);
                    const cat = getCategory(tx.categoryId);
                    const isExpense = tx.type === "expense";
                    const isIncome = tx.type === "income";
                    const isGoal = tx.type === "goal_deposit";

                    return (
                      <li key={tx.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedTx(tx)}
                          className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-elevated/40 rounded-xl px-1"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                isGoal
                                  ? "bg-coupleAccent/15 text-coupleAccent"
                                  : isIncome
                                    ? "bg-emeraldAccent/15 text-emeraldAccent"
                                    : isExpense
                                      ? "bg-elevated text-ink"
                                      : "bg-elevated text-muted"
                              }`}
                            >
                              {isGoal ? (
                                <Sparkles className="h-4 w-4" />
                              ) : isIncome ? (
                                <ArrowDownLeft className="h-4 w-4" />
                              ) : isExpense ? (
                                <ArrowUpRight className="h-4 w-4" />
                              ) : (
                                <ArrowLeftRight className="h-4 w-4" />
                              )}
                            </div>

                            <div className="min-w-0">
                              <p className="truncate text-xs sm:text-sm font-medium text-ink">
                                {tx.description}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                                {acc && <InstitutionBadge institution={acc.institution} />}
                                {cat && <span>{cat.name}</span>}
                                {!cat && isExpense && (
                                  <span className="text-amberAccent">Sem categoria</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <p
                            className={`shrink-0 font-mono text-xs sm:text-sm font-semibold tabular-nums ${
                              isIncome
                                ? "text-emeraldAccent"
                                : isGoal
                                  ? "text-coupleAccent"
                                  : "text-ink"
                            }`}
                          >
                            {isIncome ? "+" : isExpense ? "-" : ""}
                            {formatBRL(tx.amount, hideValues)}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <TransactionEditSheet tx={selectedTx} onClose={() => setSelectedTx(null)} />
    </div>
  );
}

export default function LancamentosPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs text-muted">Carregando lançamentos...</div>}>
      <LancamentosContent />
    </Suspense>
  );
}
