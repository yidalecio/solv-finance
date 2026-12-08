"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  HeartHandshake,
  Lock,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { formatBRL } from "@/lib/finance-engine";
import { InstitutionBadge } from "@/components/InstitutionBadge";
import type { Transaction } from "@/types/finance";

export default function HomePage() {
  const {
    accounts,
    categories,
    transactions,
    recurringBills,
    summary,
    hideValues,
    deleteTransaction,
    toggleTransactionScope,
  } = useFinance();

  const [query, setQuery] = useState("");
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const nextBill = useMemo(() => {
    const todayDay = new Date().getDate();
    const active = recurringBills.filter((b) => b.active);
    return (
      active.find((b) => b.dueDay >= todayDay) ?? active[0] ?? null
    );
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
    return transactions
      .filter((t) =>
        q
          ? t.description.toLowerCase().includes(q) ||
            (t.merchant?.toLowerCase().includes(q) ?? false)
          : true
      )
      .slice(0, 15);
  }, [transactions, query]);

  const getAccount = (id?: string) => accounts.find((a) => a.id === id);
  const getCategory = (id?: string) => categories.find((c) => c.id === id);

  return (
    <div className="space-y-5">
      {/* Hero Card — Única Métrica Principal */}
      <section className="rounded-3xl border border-borderSubtle bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-muted">Livre para gastar no mês</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight font-mono tabular-nums sm:text-4xl">
              {formatBRL(summary.freeToSpend, hideValues)}
            </h1>
            <p className="mt-1.5 text-xs text-muted">
              Já descontando contas fixas pendentes • Reserva Blindada fora da conta
            </p>
          </div>

          <div className="rounded-2xl border border-emeraldAccent/30 bg-emeraldAccent/10 px-4 py-2.5 text-right">
            <p className="text-[11px] font-medium text-emeraldAccent">
              Teto Diário ({summary.daysUntilPayday}d p/ pagamento)
            </p>
            <p className="text-lg font-bold font-mono tabular-nums text-emeraldAccent">
              {formatBRL(summary.dailyCap, hideValues)}/dia
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-borderSubtle pt-3 text-xs">
          <div>
            <span className="text-muted">Entradas</span>
            <p className="mt-0.5 font-mono font-semibold tabular-nums text-emeraldAccent">
              {formatBRL(summary.monthlyIncome, hideValues)}
            </p>
          </div>
          <div>
            <span className="text-muted">Gastos</span>
            <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
              {formatBRL(summary.monthlyExpense, hideValues)}
            </p>
          </div>
          <div>
            <span className="text-muted">Guardado</span>
            <p className="mt-0.5 font-mono font-semibold tabular-nums text-coupleAccent">
              {formatBRL(summary.monthlySaved, hideValues)}
            </p>
          </div>
        </div>
      </section>

      {/* Bento Grid 2x2 */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-borderSubtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Reserva Blindada</span>
            <Lock className="h-4 w-4 text-emeraldAccent" />
          </div>
          <p className="mt-2 text-lg font-bold font-mono tabular-nums">
            {formatBRL(summary.protectedTotal, hideValues)}
          </p>
          <p className="mt-1 text-[11px] text-emeraldAccent">Intocável • Fora do saldo livre</p>
        </div>

        <div className="rounded-2xl border border-borderSubtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Faturas Abertas</span>
            <CreditCard className="h-4 w-4 text-amberAccent" />
          </div>
          <p className="mt-2 text-lg font-bold font-mono tabular-nums">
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
          <p className="mt-2 text-lg font-bold font-mono tabular-nums text-emeraldAccent">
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
              <p className="mt-2 text-lg font-bold font-mono tabular-nums">
                {formatBRL(nextBill.amount, hideValues)}
              </p>
              <p className="mt-1 truncate text-[11px] text-muted">
                {nextBill.title} • Dia {nextBill.dueDay}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">Nenhuma conta pendente</p>
          )}
        </div>
      </section>

      {/* Feed de Lançamentos Recentes */}
      <section className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">Últimos Lançamentos</h2>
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

              return (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedTx(tx)}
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
                          {tx.source === "telegram" && (
                            <span className="rounded-md bg-elevated px-1.5 py-0.5 text-[10px]">
                              Telegram
                            </span>
                          )}
                          {tx.scope === "shared" && (
                            <span className="rounded-md bg-coupleAccent/15 px-1.5 py-0.5 text-[10px] text-coupleAccent">
                              Nós dois
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className={`font-mono text-sm font-bold tabular-nums ${
                          isIncome
                            ? "text-emeraldAccent"
                            : isGoal
                              ? "text-coupleAccent"
                              : "text-ink"
                        }`}
                      >
                        {isIncome ? "+" : "-"}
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

      {/* Bottom Sheet de Detalhes da Transação */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Detalhes do lançamento"
        >
          <div className="w-full max-w-md rounded-t-3xl border border-borderSubtle bg-surface p-5 sm:rounded-3xl safe-bottom">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">{selectedTx.description}</h3>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label="Fechar detalhes"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-elevated text-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="font-mono text-2xl font-bold tabular-nums">
              {formatBRL(selectedTx.amount, hideValues)}
            </p>
            <p className="mt-1 text-xs text-muted">
              Origem: {selectedTx.source.toUpperCase()} •{" "}
              {new Date(selectedTx.occurredAt).toLocaleString("pt-BR")}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  await toggleTransactionScope(selectedTx.id);
                  setSelectedTx(null);
                }}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-borderSubtle bg-elevated px-3 text-xs font-semibold text-ink"
              >
                <HeartHandshake className="h-4 w-4 text-coupleAccent" />
                {selectedTx.scope === "shared" ? "Tornar só meu" : "Dividir com casal"}
              </button>

              <button
                type="button"
                onClick={async () => {
                  await deleteTransaction(selectedTx.id);
                  setSelectedTx(null);
                }}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-coralAccent/30 bg-coralAccent/10 px-3 text-xs font-semibold text-coralAccent"
              >
                <Trash2 className="h-4 w-4" />
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
