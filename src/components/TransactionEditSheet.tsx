"use client";

import React, { useEffect, useState } from "react";
import { Save, Trash2, X } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import type { Transaction, TransactionType } from "@/types/finance";

interface TransactionEditSheetProps {
  tx: Transaction | null;
  onClose: () => void;
}

export function TransactionEditSheet({ tx, onClose }: TransactionEditSheetProps) {
  const { accounts, categories, updateTransaction, applyCategoryRule, deleteTransaction } =
    useFinance();

  const [editDesc, setEditDesc] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editType, setEditType] = useState<TransactionType>("expense");
  const [editCatId, setEditCatId] = useState("");
  const [editAccId, setEditAccId] = useState("");
  const [editScope, setEditScope] = useState<"personal" | "shared">("personal");
  const [editSplit, setEditSplit] = useState(0.5);
  const [applyToSimilar, setApplyToSimilar] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!tx) return;
    setEditDesc(tx.description);
    setEditAmount(String(tx.amount));
    setEditType(tx.type);
    setEditCatId(tx.categoryId ?? "");
    setEditAccId(tx.accountId ?? "");
    setEditScope(tx.scope);
    setEditSplit(tx.splitRatioOwner ?? 0.5);
    setApplyToSimilar(true);
  }, [tx]);

  if (!tx) return null;

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(editAmount.replace(",", "."));
    if (Number.isNaN(num) || num <= 0) return;

    setSaving(true);
    try {
      const nextCatId = editCatId || undefined;
      const catChanged = (nextCatId ?? "") !== (tx.categoryId ?? "");
      const typeChanged = editType !== tx.type;

      await updateTransaction(tx.id, {
        description: editDesc.trim() || tx.description,
        amount: num,
        type: editType,
        categoryId: nextCatId,
        accountId: editAccId || undefined,
        scope: editScope,
        splitRatioOwner: editScope === "shared" ? editSplit : 0.5,
      });

      if (applyToSimilar && (catChanged || typeChanged)) {
        await applyCategoryRule(
          { ...tx, description: editDesc.trim() || tx.description },
          nextCatId,
          typeChanged ? editType : undefined
        );
      }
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
      aria-label="Editar lançamento"
    >
      <div className="w-full max-w-md rounded-t-3xl border border-borderSubtle bg-surface p-5 sm:rounded-3xl safe-bottom">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold">Editar Lançamento</h3>
          <button
            type="button"
            onClick={onClose}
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
              <label htmlFor="ed-type" className="mb-1 block text-xs text-muted">
                Tipo
              </label>
              <select
                id="ed-type"
                value={editType}
                onChange={(e) => setEditType(e.target.value as TransactionType)}
                className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink"
              >
                <option value="expense">Gasto</option>
                <option value="income">Entrada</option>
                <option value="transfer">Transferência</option>
                <option value="goal_deposit">Aporte Meta</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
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
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-xs text-ink">
            <input
              type="checkbox"
              checked={applyToSimilar}
              onChange={(e) => setApplyToSimilar(e.target.checked)}
              className="h-4 w-4 accent-emeraldAccent"
            />
            <span>Aplicar a lançamentos parecidos (e aos próximos)</span>
          </label>

          {editType === "expense" && (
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
              disabled={saving}
              onClick={async () => {
                await deleteTransaction(tx.id);
                onClose();
              }}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-coralAccent/30 bg-coralAccent/10 px-3 text-xs font-semibold text-coralAccent"
            >
              <Trash2 className="h-4 w-4" />
              Excluir
            </button>

            <button
              type="submit"
              disabled={saving}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emeraldAccent px-3 text-xs font-bold text-slate-950 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
