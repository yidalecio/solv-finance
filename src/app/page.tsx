"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  Landmark,
  Lock,
  Save,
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
    isDemoMode,
    updateTransaction,
    deleteTransaction,
  } = useFinance();

  const [query, setQuery] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | "personal" | "shared">("all");
  const [accountFilter, setAccountFilter] = useState<string>("all");

  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [editDesc, setEditDesc] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editCatId, setEditCatId] = useState("");
  const [editAccId, setEditAccId] = useState("");
  const [editScope, setEditScope] = useState<"personal" | "shared">("personal");
  const [editSplit, setEditSplit] = useState(0.5);

  const openEditSheet = (tx: Transaction) => {
    setSelectedTx(tx);
    setEditDesc(tx.description);
    setEditAmount(String(tx.amount));
    setEditCatId(tx.categoryId ?? "");
    setEditAccId(tx.accountId ?? "");
    setEditScope(tx.scope);
    setEditSplit(tx.splitRatioOwner ?? 0.5);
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

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTx) return;
    const num = parseFloat(editAmount.replace(",", "."));
    if (Number.isNaN(num) || num <= 0) return;
    await updateTransaction(selectedTx.id, {
      description: editDesc.trim() || selectedTx.description,
      amount: num,
      categoryId: editCatId || undefined,
      accountId: editAccId || undefined,
      scope: editScope,
      splitRatioOwner: editSplit,
    });
    setSelectedTx(null);
  };

  return (
    <div className="space-y-5">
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
            <p className="mt-2 text-sm text-muted">Tudo pago neste mês</p>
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

        {/* Filtros rápidos */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "Todos" },
              { id: "personal", label: "Só meu" },
              { id: "shared", label: "Nós dois" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setScopeFilter(f.id)}
              className={`min-h-[34px] rounded-full px-3 text-xs font-semibold ${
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
                              Nós dois ({Math.round(tx.splitRatioOwner * 100)}/{Math.round((1 - tx.splitRatioOwner) * 100)})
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
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Editar lançamento"
        >
          <div className="w-full max-w-md rounded-t-3xl border border-borderSubtle bg-surface p-5 sm:rounded-3xl safe-bottom">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">Editar Lançamento</h3>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label="Fechar detalhes"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-elevated text-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label htmlFor="ed-desc" className="mb-1 block text-xs text-muted">
                  Descrição
                </label>
                <input
                  id="ed-desc"
                  type="text"
                  required
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ed-amt" className="mb-1 block text-xs text-muted">
                    Valor (R$)
                  </label>
                  <input
                    id="ed-amt"
                    type="text"
                    inputMode="decimal"
                    required
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="ed-acc" className="mb-1 block text-xs text-muted">
                    Conta
                  </label>
                  <select
                    id="ed-acc"
                    value={editAccId}
                    onChange={(e) => setEditAccId(e.target.value)}
                    className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink"
                  >
                    <option value="">Sem conta</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="ed-cat" className="mb-1 block text-xs text-muted">
                  Categoria
                </label>
                <select
                  id="ed-cat"
                  value={editCatId}
                  onChange={(e) => setEditCatId(e.target.value)}
                  className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink"
                >
                  <option value="">Sem categoria</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedTx.type === "expense" && (
                <div className="space-y-2 rounded-xl border border-borderSubtle bg-canvas p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted">Dividir com casal?</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditScope("personal")}
                        className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold ${
                          editScope === "personal" ? "bg-elevated text-ink" : "text-muted"
                        }`}
                      >
                        Só meu
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditScope("shared")}
                        className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold ${
                          editScope === "shared"
                            ? "bg-coupleAccent/20 text-coupleAccent"
                            : "text-muted"
                        }`}
                      >
                        Nós dois
                      </button>
                    </div>
                  </div>
                  {editScope === "shared" && (
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-muted">Sua parte</span>
                      <div className="flex gap-1.5">
                        {[
                          { label: "50/50", val: 0.5 },
                          { label: "60/40", val: 0.6 },
                          { label: "70/30", val: 0.7 },
                        ].map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => setEditSplit(opt.val)}
                            className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold ${
                              editSplit === opt.val
                                ? "bg-coupleAccent text-white"
                                : "bg-surface text-muted"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-2">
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

                <button
                  type="submit"
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emeraldAccent px-3 text-xs font-bold text-slate-950"
                >
                  <Save className="h-4 w-4" />
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
