"use client";

import React, { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { parseQuickEntryLocal } from "@/lib/finance-engine";

interface QuickAddSheetProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: "expense" | "income" | "goal_deposit";
  defaultGoalId?: string;
}

export function QuickAddSheet({
  open,
  onClose,
  defaultTab = "expense",
  defaultGoalId,
}: QuickAddSheetProps) {
  const { accounts, categories, goals, isDemoMode, addTransaction, addContribution } = useFinance();

  const [magicText, setMagicText] = useState("");
  const [tab, setTab] = useState<"expense" | "income" | "goal_deposit">(defaultTab);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [goalId, setGoalId] = useState(defaultGoalId ?? goals[0]?.id ?? "");
  const [installments, setInstallments] = useState(1);
  const [scope, setScope] = useState<"personal" | "shared">("personal");
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [saving, setSaving] = useState(false);
  const [aiParsing, setAiParsing] = useState(false);
  const [aiParseErr, setAiParseErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(defaultTab);
      if (defaultGoalId) setGoalId(defaultGoalId);
      else if (!goalId && goals[0]) setGoalId(goals[0].id);
      if (!accountId && accounts[0]) setAccountId(accounts[0].id);
      if (!categoryId && categories[0]) setCategoryId(categories[0].id);
    }
  }, [open, defaultTab, defaultGoalId, goals, accounts, categories, goalId, accountId, categoryId]);

  const handleMagicChange = (val: string) => {
    setMagicText(val);
    setAiParseErr(null);
    if (val.trim().length < 3) return;
    const parsed = parseQuickEntryLocal(val, accounts, categories, goals);
    setTab(parsed.type);
    if (parsed.amount !== null) setAmount(String(parsed.amount));
    if (parsed.description) setDescription(parsed.description);
    if (parsed.accountId) setAccountId(parsed.accountId);
    if (parsed.categoryId) setCategoryId(parsed.categoryId);
    if (parsed.goalId) setGoalId(parsed.goalId);
    setInstallments(parsed.installments);
    setScope(parsed.scope);
  };

  const showAiParseBtn =
    !isDemoMode &&
    magicText.trim().length >= 4 &&
    parseQuickEntryLocal(magicText, accounts, categories, goals).amount === null;

  const handleAiParse = async () => {
    if (aiParsing || !magicText.trim()) return;
    setAiParsing(true);
    setAiParseErr(null);
    try {
      const res = await fetch("/api/ai/parse-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: magicText.trim() }),
      });
      const data = (await res.json()) as {
        type?: "expense" | "income" | "goal_deposit";
        amount?: number;
        description?: string;
        accountName?: string | null;
        categoryName?: string | null;
        installments?: number;
        scope?: "personal" | "shared";
        error?: string;
      };
      if (!res.ok || !data.amount) {
        throw new Error(data.error || "Não foi possível interpretar.");
      }
      if (data.type) setTab(data.type);
      setAmount(String(data.amount));
      if (data.description) setDescription(data.description);
      if (data.accountName) {
        const acc = accounts.find((a) =>
          a.name.toLowerCase().includes(data.accountName!.toLowerCase())
        );
        if (acc) setAccountId(acc.id);
      }
      if (data.categoryName) {
        const cat = categories.find((c) =>
          c.name.toLowerCase().includes(data.categoryName!.toLowerCase())
        );
        if (cat) setCategoryId(cat.id);
      }
      if (data.installments) setInstallments(data.installments);
      if (data.scope) setScope(data.scope);
    } catch (err) {
      setAiParseErr(err instanceof Error ? err.message : "Erro ao interpretar.");
    } finally {
      setAiParsing(false);
    }
  };

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount.replace(",", "."));
    if (Number.isNaN(numericAmount) || numericAmount <= 0) return;

    setSaving(true);
    try {
      if (tab === "goal_deposit" && goalId) {
        const acc = accounts.find((a) => a.id === accountId);
        await addContribution({
          goalId,
          amount: numericAmount,
          accountId: acc?.id,
          bankLabel: acc ? acc.name : "Cofrinho pessoal",
          note: description.trim() || "Aporte pelo app",
        });
      } else {
        await addTransaction({
          type: tab,
          amount: numericAmount,
          description: description.trim() || (tab === "income" ? "Entrada" : "Gasto rápido"),
          accountId: accountId || undefined,
          categoryId: categoryId || undefined,
          scope,
          splitRatioOwner: scope === "shared" ? splitRatio : 0.5,
          installments: tab === "expense" ? installments : 1,
        });
      }

      setMagicText("");
      setAmount("");
      setDescription("");
      setInstallments(1);
      setScope("personal");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Novo lançamento"
    >
      <div className="w-full max-w-lg rounded-t-3xl border border-borderSubtle bg-surface p-5 shadow-2xl sm:rounded-3xl safe-bottom">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Lançamento Rápido</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-elevated text-muted hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Campo Mágico PT-BR */}
        <div className="mb-4 rounded-2xl border border-emeraldAccent/30 bg-emeraldAccent/5 p-3">
          <label htmlFor="magic-entry" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-emeraldAccent">
            <Sparkles className="h-3.5 w-3.5" />
            Digite como você falaria no Telegram
          </label>
          <input
            id="magic-entry"
            type="text"
            value={magicText}
            onChange={(e) => handleMagicChange(e.target.value)}
            placeholder="Ex: 2 coxinhas 6 reais no inter"
            className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink placeholder:text-muted focus:border-emeraldAccent focus:outline-none"
          />
          {showAiParseBtn && (
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                disabled={aiParsing}
                onClick={handleAiParse}
                className="rounded-lg bg-emeraldAccent px-2.5 py-1.5 text-[11px] font-bold text-slate-950 disabled:opacity-60"
              >
                {aiParsing ? "Interpretando..." : "✨ Interpretar com IA"}
              </button>
              {aiParseErr && <span className="text-[11px] text-roseAccent">{aiParseErr}</span>}
            </div>
          )}
        </div>

        {/* Abas */}
        <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-elevated p-1">
          {(
            [
              { id: "expense", label: "Gasto" },
              { id: "income", label: "Receita" },
              { id: "goal_deposit", label: "Aporte Meta" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[44px] rounded-xl text-xs font-semibold transition-colors ${
                tab === item.id
                  ? "bg-surface text-ink shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="qa-amount" className="mb-1 block text-xs font-medium text-muted">
                Valor (R$)
              </label>
              <input
                id="qa-amount"
                type="text"
                inputMode="decimal"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base font-mono tabular-nums text-ink focus:border-emeraldAccent focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="qa-account" className="mb-1 block text-xs font-medium text-muted">
                Banco / Cofrinho
              </label>
              <select
                id="qa-account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink focus:border-emeraldAccent focus:outline-none"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="qa-desc" className="mb-1 block text-xs font-medium text-muted">
              {tab === "goal_deposit" ? "Notinha do depósito" : "Descrição"}
            </label>
            <input
              id="qa-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tab === "goal_deposit" ? "Ex: Aporte do mês" : "Ex: Padaria, Mercado..."}
              className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink focus:border-emeraldAccent focus:outline-none"
            />
          </div>

          {tab === "goal_deposit" ? (
            <div>
              <label htmlFor="qa-goal" className="mb-1 block text-xs font-medium text-muted">
                Meta do Casal
              </label>
              <select
                id="qa-goal"
                value={goalId}
                onChange={(e) => setGoalId(e.target.value)}
                className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink focus:border-coupleAccent focus:outline-none"
              >
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.emoji} {g.title}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="qa-cat" className="mb-1 block text-xs font-medium text-muted">
                  Categoria
                </label>
                <select
                  id="qa-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink focus:border-emeraldAccent focus:outline-none"
                >
                  {categories
                    .filter((c) => c.type === (tab === "income" ? "income" : "expense"))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              {tab === "expense" && (
                <div>
                  <label htmlFor="qa-inst" className="mb-1 block text-xs font-medium text-muted">
                    Parcelas
                  </label>
                  <select
                    id="qa-inst"
                    value={installments}
                    onChange={(e) => setInstallments(Number(e.target.value))}
                    className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink focus:border-emeraldAccent focus:outline-none"
                  >
                    {[1, 2, 3, 4, 5, 6, 10, 12].map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? "À vista (1x)" : `${n}x`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {tab === "expense" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5">
                <span className="text-sm text-muted">Visibilidade</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setScope("personal")}
                    className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold ${
                      scope === "personal"
                        ? "bg-elevated text-ink"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    Só meu bolso
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope("shared")}
                    className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold ${
                      scope === "shared"
                        ? "bg-coupleAccent/20 text-coupleAccent"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    Dividir (Nós dois)
                  </button>
                </div>
              </div>

              {scope === "shared" && (
                <div className="flex items-center justify-between rounded-xl border border-coupleAccent/30 bg-coupleAccent/5 px-3 py-2">
                  <span className="text-xs text-muted">Sua parte na divisão</span>
                  <div className="flex gap-1.5">
                    {[
                      { label: "50/50", val: 0.5 },
                      { label: "60/40", val: 0.6 },
                      { label: "70/30", val: 0.7 },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setSplitRatio(opt.val)}
                        className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold ${
                          splitRatio === opt.val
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

          <button
            type="submit"
            disabled={saving}
            className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-emeraldAccent px-4 py-3 text-base font-bold text-slate-950 transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            {saving ? "Salvando..." : tab === "goal_deposit" ? "Registrar Aporte" : "Confirmar Lançamento"}
          </button>
        </form>
      </div>
    </div>
  );
}
