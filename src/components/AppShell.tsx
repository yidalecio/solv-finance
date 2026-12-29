"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Eye,
  EyeOff,
  Home,
  Landmark,
  LogIn,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
} from "lucide-react";
import { BRAND } from "@/config/brand";
import { useFinance } from "@/context/FinanceContext";
import { AiAssistantSheet } from "@/components/AiAssistantSheet";
import { QuickAddSheet } from "@/components/QuickAddSheet";
import { ProfileSheet } from "@/components/ProfileSheet";
import { UserAvatar } from "@/components/UserAvatar";
import { THEME_PRESETS } from "@/config/themes";

const NAV_ITEMS = [
  { href: "/", label: "Início", icon: Home },
  { href: "/investimentos", label: "Investimentos", icon: TrendingUp },
  { href: "/analytics", label: "Relatórios", icon: BarChart3 },
  { href: "/casal", label: "Metas", icon: Target },
  { href: "/bancos", label: "Bancos", icon: Landmark },
];

const MOBILE_BOTTOM_ITEMS = [
  { href: "/", label: "Início", icon: Home },
  { href: "/analytics", label: "Relatórios", icon: BarChart3 },
  { href: "/casal", label: "Metas", icon: Target },
  { href: "/bancos", label: "Bancos", icon: Landmark },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { profile, isDemoMode, isLoading, hideValues, theme, themePreset, toggleHideValues, toggleTheme } = useFinance();
  const activeThemeMeta = THEME_PRESETS.find((t) => t.id === themePreset);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);

  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<{ prompt?: string }>;
      if (custom.detail?.prompt) {
        setAiInitialPrompt(custom.detail.prompt);
      }
      setAiOpen(true);
    };
    window.addEventListener("solv:open-ai", handler);
    return () => window.removeEventListener("solv:open-ai", handler);
  }, []);

  if (pathname === "/login") {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-borderSubtle lg:bg-surface/90 lg:px-4 lg:py-6">
        <div className="flex items-center justify-between px-2 pb-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emeraldAccent/15 text-emeraldAccent font-bold">
              {BRAND.monogram}
            </div>
            <div>
              <p className="text-base font-bold tracking-tight">{BRAND.name}</p>
              <p className="text-xs text-muted">
                {isLoading ? "Carregando..." : isDemoMode ? "Modo Demo" : "Sincronizado"}
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[48px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-emeraldAccent/15 text-emeraldAccent"
                    : "text-muted hover:bg-elevated hover:text-ink"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emeraldAccent px-4 py-3 text-sm font-semibold text-slate-950 transition-transform active:scale-[0.98]"
        >
          <Plus className="h-5 w-5" />
          <span>Novo Lançamento</span>
        </button>
      </aside>

      {/* Main Content */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-borderSubtle bg-canvas/85 backdrop-blur-xl safe-top">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emeraldAccent/15 text-sm font-bold text-emeraldAccent lg:hidden">
                {BRAND.monogram}
              </div>
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-base font-bold tracking-tight lg:hidden">
                  {BRAND.name} {activeThemeMeta?.accentIcon ? activeThemeMeta.accentIcon : ""}
                </span>
                <span
                  title={isLoading ? "Conectando" : isDemoMode ? "Modo Demo" : "Ao vivo"}
                  className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-muted"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isLoading
                        ? "bg-amberAccent animate-pulse"
                        : isDemoMode
                          ? "bg-muted"
                          : "bg-emeraldAccent"
                    }`}
                  />
                  <span className="hidden sm:inline">
                    {isLoading ? "Conectando" : isDemoMode ? "Demo" : "Ao vivo"}
                  </span>
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/investimentos"
                aria-label="Investimentos e Projeções"
                className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors active:scale-95 lg:hidden ${
                  pathname === "/investimentos"
                    ? "bg-emeraldAccent/20 text-emeraldAccent"
                    : "bg-surface text-muted hover:text-ink"
                }`}
              >
                <TrendingUp className="h-5 w-5" />
              </Link>
              <button
                type="button"
                onClick={() => setAiOpen(true)}
                aria-label="Assistente IA"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-emeraldAccent/12 text-emeraldAccent transition-colors active:scale-95 hover:bg-emeraldAccent/20"
              >
                <Sparkles className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={toggleHideValues}
                aria-label={hideValues ? "Mostrar valores" : "Ocultar valores"}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface text-muted transition-colors active:scale-95 hover:text-ink"
              >
                {hideValues ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface text-muted transition-colors active:scale-95 hover:text-ink"
              >
                {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>

              {isDemoMode ? (
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emeraldAccent px-3.5 text-xs font-bold text-slate-950 transition-transform active:scale-95"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Entrar</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  aria-label="Abrir perfil"
                  className="flex h-11 items-center gap-2 rounded-xl bg-surface px-2.5 text-xs font-semibold text-ink transition-colors hover:bg-elevated"
                >
                  <UserAvatar
                    fullName={profile.fullName}
                    avatarValue={profile.avatarEmoji}
                    size="sm"
                  />
                  <span className="hidden sm:inline">{profile.fullName.split(" ")[0]}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-4xl px-4 pt-4 pb-safe-nav lg:pb-10">
          {isLoading ? (
            <div className="space-y-4 animate-pulse" aria-label="Carregando dados">
              <div className="h-32 rounded-2xl bg-surface border border-borderSubtle" />
              <div className="grid grid-cols-2 gap-3">
                <div className="h-24 rounded-2xl bg-surface border border-borderSubtle" />
                <div className="h-24 rounded-2xl bg-surface border border-borderSubtle" />
              </div>
              <div className="h-44 rounded-2xl bg-surface border border-borderSubtle" />
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation + Thumb Zone FAB */}
      <nav
        aria-label="Navegação mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-borderSubtle bg-surface/95 backdrop-blur-lg safe-bottom lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center px-2 py-1.5">
          {MOBILE_BOTTOM_ITEMS.slice(0, 2).map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium ${
                  active ? "text-emeraldAccent" : "text-muted"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              aria-label="Adicionar lançamento rápido"
              className="-mt-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emeraldAccent text-slate-950 shadow-lg shadow-emerald-500/20 transition-transform active:scale-95"
            >
              <Plus className="h-7 w-7 stroke-[2.5]" />
            </button>
          </div>

          {MOBILE_BOTTOM_ITEMS.slice(2).map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            const activeColor =
              item.href === "/casal" ? "text-coupleAccent" : "text-emeraldAccent";
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium ${
                  active ? activeColor : "text-muted"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <QuickAddSheet open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
      <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
      <AiAssistantSheet
        open={aiOpen}
        initialPrompt={aiInitialPrompt}
        onClearInitialPrompt={() => setAiInitialPrompt(null)}
        onClose={() => {
          setAiOpen(false);
          setAiInitialPrompt(null);
        }}
      />
    </div>
  );
}
