"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Sparkles } from "lucide-react";
import { BRAND } from "@/config/brand";
import { useFinance } from "@/context/FinanceContext";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const { refreshData } = useFinance();
  const configured = isSupabaseConfigured();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) {
      setStatus("Supabase ainda não configurado no .env.local. Use o Modo Demo abaixo!");
      return;
    }

    setLoading(true);
    setStatus(null);
    try {
      const supabase = createClient();
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName || "Usuário" } },
        });
        if (error) throw error;
        setStatus("Conta criada! Verifique seu e-mail ou faça login agora.");
        setMode("login");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await refreshData();
        router.push("/");
        router.refresh();
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Não foi possível autenticar.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-borderSubtle bg-surface p-6 shadow-xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emeraldAccent/15 text-lg font-bold text-emeraldAccent">
            {BRAND.monogram}
          </div>
          <div>
            <h1 className="text-xl font-bold">{BRAND.name}</h1>
            <p className="text-xs text-muted">{BRAND.tagline}</p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-elevated p-1">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`min-h-[44px] rounded-xl text-xs font-semibold ${
              mode === "login" ? "bg-surface text-ink" : "text-muted"
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => setMode("signup")}
            className={`min-h-[44px] rounded-xl text-xs font-semibold ${
              mode === "signup" ? "bg-surface text-ink" : "text-muted"
            }`}
          >
            Criar conta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "signup" && (
            <div>
              <label htmlFor="auth-name" className="mb-1 block text-xs font-medium text-muted">
                Seu nome
              </label>
              <input
                id="auth-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex: Alex"
                className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink focus:border-emeraldAccent focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs font-medium text-muted">
              E-mail
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
              className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink focus:border-emeraldAccent focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-pass" className="mb-1 block text-xs font-medium text-muted">
              Senha
            </label>
            <input
              id="auth-pass"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink focus:border-emeraldAccent focus:outline-none"
            />
          </div>

          {status && (
            <p role="status" className="rounded-xl bg-amberAccent/10 px-3 py-2 text-xs text-amberAccent">
              {status}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emeraldAccent px-4 py-3 text-sm font-bold text-slate-950 transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            {loading ? "Aguarde..." : mode === "login" ? "Entrar na minha conta" : "Criar conta gratuita"}
          </button>
        </form>

        <div className="my-5 border-t border-borderSubtle" />

        <Link
          href="/"
          className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-borderSubtle bg-elevated px-4 py-3 text-sm font-semibold text-ink hover:border-emeraldAccent/50"
        >
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emeraldAccent" />
            Explorar Modo Demo (sem login)
          </span>
          <ArrowRight className="h-4 w-4 text-muted" />
        </Link>
      </div>
    </div>
  );
}
