"use client";

import React, { useEffect, useState } from "react";
import { LogOut, Save, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFinance } from "@/context/FinanceContext";

const AVATAR_EMOJIS = ["😎", "🚀", "💼", "🦊", "🦁", "🐼", "🌿", "✨"];

export function ProfileSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { profile, isDemoMode, updateProfile, signOut } = useFinance();

  const [fullName, setFullName] = useState(profile.fullName);
  const [avatarEmoji, setAvatarEmoji] = useState(profile.avatarEmoji ?? "🙂");
  const [income, setIncome] = useState(String(profile.monthlyIncomeNet || ""));
  const [payday, setPayday] = useState(String(profile.paydayDay || 5));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setFullName(profile.fullName);
      setAvatarEmoji(profile.avatarEmoji ?? "🙂");
      setIncome(String(profile.monthlyIncomeNet || ""));
      setPayday(String(profile.paydayDay || 5));
    }
  }, [open, profile]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedIncome = parseFloat(income.replace(",", ".")) || 0;
      const parsedPayday = Math.min(31, Math.max(1, parseInt(payday, 10) || 5));
      await updateProfile({
        fullName: fullName.trim() || "Você",
        avatarEmoji,
        monthlyIncomeNet: parsedIncome,
        paydayDay: parsedPayday,
      });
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
      aria-label="Meu Perfil"
    >
      <div className="w-full max-w-md rounded-t-3xl border border-borderSubtle bg-surface p-5 sm:rounded-3xl safe-bottom">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Meu Perfil</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar perfil"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-elevated text-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-muted">Avatar</span>
            <div className="flex flex-wrap gap-2">
              {AVATAR_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setAvatarEmoji(em)}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border text-lg ${
                    avatarEmoji === em
                      ? "border-emeraldAccent bg-emeraldAccent/15"
                      : "border-borderSubtle bg-canvas"
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="pf-name" className="mb-1 block text-xs font-medium text-muted">
              Nome exibido
            </label>
            <input
              id="pf-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pf-income" className="mb-1 block text-xs font-medium text-muted">
                Salário Líquido (R$)
              </label>
              <input
                id="pf-income"
                type="text"
                inputMode="decimal"
                value={income}
                onChange={(e) => setIncome(e.target.value)}
                placeholder="0,00"
                className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink"
              />
            </div>

            <div>
              <label htmlFor="pf-payday" className="mb-1 block text-xs font-medium text-muted">
                Dia do Pagamento
              </label>
              <input
                id="pf-payday"
                type="number"
                min={1}
                max={31}
                value={payday}
                onChange={(e) => setPayday(e.target.value)}
                className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emeraldAccent px-4 py-3 text-sm font-bold text-slate-950"
          >
            <Save className="h-4 w-4" />
            {saving ? "Salvando..." : "Salvar Alterações"}
          </button>
        </form>

        {!isDemoMode && (
          <button
            type="button"
            onClick={async () => {
              await signOut();
              onClose();
              router.push("/login");
            }}
            className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-coralAccent/30 bg-coralAccent/10 px-4 py-3 text-sm font-semibold text-coralAccent"
          >
            <LogOut className="h-4 w-4" />
            Sair da Conta
          </button>
        )}
      </div>
    </div>
  );
}
