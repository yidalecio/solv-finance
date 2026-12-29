"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, Check, LogOut, Palette, Save, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFinance } from "@/context/FinanceContext";
import { THEME_PRESETS } from "@/config/themes";
import {
  getInitials,
  UserAvatar,
  VECTOR_AVATARS,
  VectorAvatarSvg,
} from "@/components/UserAvatar";

async function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler imagem"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Imagem inválida"));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas indisponível"));
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/webp", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ProfileSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const {
    profile,
    isDemoMode,
    themePreset,
    setThemePreset,
    updateProfile,
    signOut,
  } = useFinance();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fullName, setFullName] = useState(profile.fullName);
  const [avatarValue, setAvatarValue] = useState(profile.avatarEmoji ?? "monogram");
  const [income, setIncome] = useState(String(profile.monthlyIncomeNet || ""));
  const [payday, setPayday] = useState(String(profile.paydayDay || 5));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setFullName(profile.fullName);
      setAvatarValue(profile.avatarEmoji ?? "monogram");
      setIncome(String(profile.monthlyIncomeNet || ""));
      setPayday(String(profile.paydayDay || 5));
    }
  }, [open, profile]);

  if (!open) return null;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setAvatarValue(dataUrl);
    } catch {
      // ignore invalid image
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedIncome = parseFloat(income.replace(",", ".")) || 0;
      const parsedPayday = Math.min(31, Math.max(1, parseInt(payday, 10) || 5));
      await updateProfile({
        fullName: fullName.trim() || "Você",
        avatarEmoji: avatarValue,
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
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-borderSubtle bg-surface p-5 sm:rounded-3xl safe-bottom">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <UserAvatar fullName={fullName} avatarValue={avatarValue} size="md" />
            <div>
              <h2 className="text-lg font-bold leading-tight">Meu Perfil &amp; Estilo</h2>
              <p className="text-xs text-muted">Personalize avatar, tema e dados</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar perfil"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-elevated text-muted hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Avatar Profissional: Foto / Monograma / SVG Pack */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">Avatar</span>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-borderSubtle bg-canvas px-2.5 text-xs font-semibold text-ink hover:border-emeraldAccent/50"
                >
                  <Camera className="h-3.5 w-3.5 text-emeraldAccent" />
                  Enviar Foto
                </button>
                <button
                  type="button"
                  onClick={() => setAvatarValue("monogram")}
                  className={`inline-flex min-h-[36px] items-center rounded-xl border px-2.5 text-xs font-semibold ${
                    avatarValue === "monogram"
                      ? "border-emeraldAccent bg-emeraldAccent/15 text-emeraldAccent"
                      : "border-borderSubtle bg-canvas text-muted"
                  }`}
                >
                  {getInitials(fullName)}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {VECTOR_AVATARS.map((av) => {
                const selected = avatarValue === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarValue(av.id)}
                    aria-label={av.label}
                    className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-2xl border p-1.5 transition-transform active:scale-95 ${
                      selected
                        ? "border-emeraldAccent bg-emeraldAccent/12 ring-1 ring-emeraldAccent"
                        : "border-borderSubtle bg-canvas hover:border-borderSubtle/80"
                    }`}
                  >
                    <span
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full"
                      style={{ background: av.bg }}
                    >
                      <VectorAvatarSvg id={av.id} />
                    </span>
                    <span className="text-[10px] font-medium text-muted">{av.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seletor de Temas Personalizados */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted">
              <Palette className="h-3.5 w-3.5 text-emeraldAccent" />
              <span>Tema do App</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {THEME_PRESETS.map((t) => {
                const active = themePreset === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemePreset(t.id)}
                    className={`flex min-h-[52px] items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition-all active:scale-[0.98] ${
                      active
                        ? "border-emeraldAccent bg-emeraldAccent/10 ring-1 ring-emeraldAccent"
                        : "border-borderSubtle bg-canvas"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 shadow-sm"
                        style={{ backgroundColor: t.previewBg }}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: t.previewAccent }}
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">
                          {t.name} {t.accentIcon ? t.accentIcon : ""}
                        </p>
                        <p className="truncate text-[10px] text-muted">{t.tagline}</p>
                      </div>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0 text-emeraldAccent" />}
                  </button>
                );
              })}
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
                className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base tabular-nums text-ink"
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
                className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base tabular-nums text-ink"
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
