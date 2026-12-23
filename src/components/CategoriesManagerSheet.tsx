"use client";

import React, { useState } from "react";
import { Plus, Tag, Trash2, Wand2, X } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";

interface CategoriesManagerSheetProps {
  open: boolean;
  onClose: () => void;
}

const PRESET_COLORS = [
  "#10B981",
  "#3B82F6",
  "#F59E0B",
  "#EC4899",
  "#8B5CF6",
  "#EF4444",
  "#14B8A6",
  "#64748B",
];

export function CategoriesManagerSheet({ open, onClose }: CategoriesManagerSheetProps) {
  const {
    categories,
    categoryRules,
    addCategory,
    deleteCategory,
    deleteCategoryRule,
    updateCategoryLimit,
  } = useFinance();

  const [tab, setTab] = useState<"categories" | "rules">("categories");
  const [name, setName] = useState("");
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [limitInput, setLimitInput] = useState("");
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const parsedLimit = Number(limitInput.replace(",", "."));
      await addCategory({
        name: name.trim(),
        color,
        monthlyLimit: parsedLimit > 0 ? parsedLimit : undefined,
        type: "expense",
      });
      setName("");
      setLimitInput("");
    } finally {
      setSaving(false);
    }
  };

  const getCategoryName = (id?: string) =>
    categories.find((c) => c.id === id)?.name ?? "Sem categoria";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Gerenciar categorias e regras"
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-3xl border border-borderSubtle bg-surface p-5 shadow-2xl sm:rounded-3xl safe-bottom">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emeraldAccent/15 text-emeraldAccent">
              <Tag className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold">Categorias & Regras</h2>
              <p className="text-[11px] text-muted">
                Personalize categorias e regras automáticas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar gerenciador"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-elevated text-muted hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-canvas p-1">
          <button
            type="button"
            onClick={() => setTab("categories")}
            className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${
              tab === "categories"
                ? "bg-surface text-ink shadow-sm"
                : "text-muted hover:text-ink"
            }`}
          >
            Categorias ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("rules")}
            className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${
              tab === "rules"
                ? "bg-surface text-ink shadow-sm"
                : "text-muted hover:text-ink"
            }`}
          >
            Regras ({categoryRules.length})
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto pr-1">
          {tab === "categories" ? (
            <>
              <form
                onSubmit={(e) => void handleCreate(e)}
                className="space-y-3 rounded-2xl border border-borderSubtle bg-canvas p-3.5"
              >
                <p className="text-xs font-semibold text-ink">Nova categoria</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex.: PC Gamer, Presentes..."
                    maxLength={40}
                    className="min-h-[42px] rounded-xl border border-borderSubtle bg-surface px-3 text-base text-ink placeholder:text-muted focus:border-emeraldAccent focus:outline-none sm:text-sm"
                  />
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={limitInput}
                    onChange={(e) => setLimitInput(e.target.value)}
                    placeholder="Limite mensal (opcional)"
                    className="min-h-[42px] rounded-xl border border-borderSubtle bg-surface px-3 text-base text-ink placeholder:text-muted focus:border-emeraldAccent focus:outline-none sm:text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setColor(c)}
                        aria-label={`Cor ${c}`}
                        className={`h-7 w-7 rounded-full transition-transform ${
                          color === c ? "scale-110 ring-2 ring-ink ring-offset-2 ring-offset-canvas" : ""
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={!name.trim() || saving}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emeraldAccent px-3.5 text-xs font-bold text-slate-950 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    Criar
                  </button>
                </div>
              </form>

              <ul className="divide-y divide-borderSubtle rounded-2xl border border-borderSubtle bg-canvas">
                {categories.map((cat) => (
                  <li
                    key={cat.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate text-sm font-medium text-ink">
                        {cat.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <input
                        type="number"
                        inputMode="decimal"
                        aria-label={`Limite mensal de ${cat.name}`}
                        defaultValue={cat.monthlyLimit ?? ""}
                        placeholder="Sem teto"
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (!Number.isNaN(val) && val >= 0 && val !== (cat.monthlyLimit ?? 0)) {
                            void updateCategoryLimit(cat.id, val);
                          }
                        }}
                        className="w-24 rounded-lg border border-borderSubtle bg-surface px-2 py-1 text-right text-xs tabular-nums text-ink focus:border-emeraldAccent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void deleteCategory(cat.id)}
                        aria-label={`Excluir ${cat.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-coralAccent/10 hover:text-coralAccent"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : categoryRules.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-borderSubtle bg-canvas p-6 text-center text-xs text-muted">
              <Wand2 className="mx-auto mb-2 h-5 w-5 text-emeraldAccent" />
              Nenhuma regra aprendida ainda. Ao classificar um lançamento na Triagem Rápida ou edição,
              você pode salvar uma regra automática.
            </div>
          ) : (
            <ul className="divide-y divide-borderSubtle rounded-2xl border border-borderSubtle bg-canvas">
              {categoryRules.map((rule) => (
                <li
                  key={rule.id}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {rule.matchText}
                    </p>
                    <p className="text-[11px] text-muted">
                      {rule.forceType === "transfer"
                        ? "Marcar como Transferência"
                        : `Categoria: ${getCategoryName(rule.categoryId)}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteCategoryRule(rule.id)}
                    aria-label={`Remover regra ${rule.matchText}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-coralAccent/10 hover:text-coralAccent"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
