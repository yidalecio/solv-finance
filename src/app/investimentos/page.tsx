"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Lightbulb,
  PiggyBank,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import {
  buildPortfolioTips,
  estimateMonthlyCdiYield,
  formatBRL,
  projectInvestmentGrowth,
} from "@/lib/finance-engine";
import { InvestmentsPortfolioCard } from "@/components/InvestmentsPortfolioCard";
import { InstitutionBadge } from "@/components/InstitutionBadge";

export default function InvestmentsPage() {
  const { accounts, summary, hideValues } = useFinance();
  const [subTab, setSubTab] = useState<"portfolio" | "projections" | "tips">("portfolio");

  const yieldingAccounts = useMemo(
    () => accounts.filter((a) => a.type === "savings_pot" || a.cdiPercent > 0),
    [accounts]
  );

  const totalPots = useMemo(
    () => yieldingAccounts.reduce((s, a) => s + Math.max(0, a.balance), 0),
    [yieldingAccounts]
  );

  const [principalInput, setPrincipalInput] = useState<string>("");
  const [monthlyAporte, setMonthlyAporte] = useState<string>("500");
  const [cdiPercent, setCdiPercent] = useState<string>("105");
  const [annualCdi, setAnnualCdi] = useState<string>("14.25");
  const [horizonMonths, setHorizonMonths] = useState<number>(36);
  const [applyIr, setApplyIr] = useState<boolean>(true);

  const effectivePrincipal =
    principalInput.trim() !== ""
      ? parseFloat(principalInput.replace(",", ".")) || 0
      : Math.max(0, totalPots || summary.protectedTotal);

  const projection = useMemo(() => {
    const aporte = parseFloat(monthlyAporte.replace(",", ".")) || 0;
    const pctCdi = parseFloat(cdiPercent.replace(",", ".")) || 100;
    const baseCdi = parseFloat(annualCdi.replace(",", ".")) || 14.25;
    const effectiveAnnual = (baseCdi * pctCdi) / 100;
    return projectInvestmentGrowth({
      principal: effectivePrincipal,
      monthlyContribution: aporte,
      annualRatePct: effectiveAnnual,
      months: horizonMonths,
      applyIr,
    });
  }, [effectivePrincipal, monthlyAporte, cdiPercent, annualCdi, horizonMonths, applyIr]);

  const tips = useMemo(() => {
    const byInst = new Map<string, number>();
    for (const acc of yieldingAccounts) {
      byInst.set(acc.institution, (byInst.get(acc.institution) ?? 0) + Math.max(0, acc.balance));
    }
    let topInst = "other";
    let topAmt = 0;
    for (const [k, v] of byInst.entries()) {
      if (v > topAmt) {
        topAmt = v;
        topInst = k;
      }
    }
    const topPct = totalPots > 0 ? Math.round((topAmt / totalPots) * 100) : 0;
    return buildPortfolioTips({
      accounts,
      totalInvested: totalPots,
      topInstitutionPct: topPct,
      topInstitutionLabel: topInst.toUpperCase(),
    });
  }, [accounts, yieldingAccounts, totalPots]);

  return (
    <div className="space-y-5">
      {/* Hero Patrimônio Investido */}
      <section className="hero-card-surface rounded-3xl border border-borderSubtle p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emeraldAccent">
              <TrendingUp className="h-4 w-4" />
              <span>Investimentos &amp; Projeções</span>
            </div>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums">
              {formatBRL(totalPots, hideValues)}
            </h1>
            <p className="mt-1 text-xs text-muted">
              Soma de cofrinhos e contas com rendimento em CDI • Reserva blindada protegida
            </p>
          </div>

          <div className="rounded-2xl bg-emeraldAccent/12 px-3.5 py-2 text-right">
            <p className="text-[11px] font-medium text-emeraldAccent">Rendimento estimado</p>
            <p className="text-base font-bold tabular-nums text-emeraldAccent">
              +{formatBRL(summary.estimatedMonthlyYield, hideValues)}/mês
            </p>
          </div>
        </div>

        {/* Sub-abas */}
        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-canvas/60 p-1">
          {(
            [
              { id: "portfolio", label: "Carteira" },
              { id: "projections", label: "Projeções" },
              { id: "tips", label: `Dicas (${tips.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`min-h-[42px] rounded-xl px-2 text-xs font-semibold transition-colors ${
                subTab === t.id
                  ? "bg-surface text-ink shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {subTab === "portfolio" && (
        <div className="space-y-4">
          <InvestmentsPortfolioCard />

          <section className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PiggyBank className="h-5 w-5 text-emeraldAccent" />
                <h2 className="text-base font-bold">Cofrinhos &amp; Liquidez Diária</h2>
              </div>
              <Link
                href="/bancos"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emeraldAccent hover:underline"
              >
                Gerenciar
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {yieldingAccounts.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted">
                Nenhum cofrinho ou conta com CDI cadastrado ainda.
              </p>
            ) : (
              <ul className="divide-y divide-borderSubtle">
                {yieldingAccounts.map((acc) => {
                  const monthly = estimateMonthlyCdiYield(
                    Math.max(0, acc.balance),
                    acc.cdiPercent
                  );
                  return (
                    <li
                      key={acc.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{acc.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                          <InstitutionBadge institution={acc.institution} />
                          <span>{acc.cdiPercent}% CDI</span>
                          {acc.isProtected && (
                            <span className="rounded-md bg-emeraldAccent/15 px-1.5 py-0.5 text-[10px] font-semibold text-emeraldAccent">
                              Blindada
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-bold tabular-nums text-ink">
                          {formatBRL(acc.balance, hideValues)}
                        </p>
                        <p className="text-[11px] font-semibold tabular-nums text-emeraldAccent">
                          +{formatBRL(monthly, hideValues)}/mês
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {subTab === "projections" && (
        <div className="space-y-4">
          <section className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <Calculator className="h-5 w-5 text-emeraldAccent" />
              <h2 className="text-base font-bold">Simulador de Juros Compostos (Líquido pós-IR)</h2>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] text-muted">Valor inicial (R$)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={principalInput}
                  onChange={(e) => setPrincipalInput(e.target.value)}
                  placeholder={String(Math.round(totalPots || summary.protectedTotal))}
                  className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2 text-sm tabular-nums text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-muted">Aporte mensal (R$)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={monthlyAporte}
                  onChange={(e) => setMonthlyAporte(e.target.value)}
                  className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2 text-sm tabular-nums text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-muted">Rentab. (% CDI)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={cdiPercent}
                  onChange={(e) => setCdiPercent(e.target.value)}
                  className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2 text-sm tabular-nums text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-muted">CDI anual (%)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={annualCdi}
                  onChange={(e) => setAnnualCdi(e.target.value)}
                  className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2 text-sm tabular-nums text-ink"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { m: 12, label: "1 ano" },
                  { m: 36, label: "3 anos" },
                  { m: 60, label: "5 anos" },
                  { m: 120, label: "10 anos" },
                ].map((opt) => (
                  <button
                    key={opt.m}
                    type="button"
                    onClick={() => setHorizonMonths(opt.m)}
                    className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold ${
                      horizonMonths === opt.m
                        ? "bg-emeraldAccent text-slate-950"
                        : "bg-elevated text-muted hover:text-ink"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={applyIr}
                  onChange={(e) => setApplyIr(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
                Descontar IR regressivo
              </label>
            </div>

            {/* KPIs Projetados */}
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-canvas p-3">
              <div>
                <span className="text-[11px] text-muted">Total aportado</span>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-ink">
                  {formatBRL(projection.finalInvested, hideValues)}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-muted">Juros líquidos</span>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-emeraldAccent">
                  +{formatBRL(projection.finalNetYield, hideValues)}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-muted">Saldo final</span>
                <p className="mt-0.5 text-sm font-extrabold tabular-nums text-emeraldAccent">
                  {formatBRL(projection.finalNet, hideValues)}
                </p>
              </div>
            </div>

            <p className="mt-2 text-xs text-muted">
              Renda passiva estimada no fim do prazo:{" "}
              <strong className="tabular-nums text-ink">
                +{formatBRL(projection.estimatedMonthlyPassive, hideValues)}/mês
              </strong>
            </p>

            {/* Gráfico de Evolução */}
            <div className="mt-4 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={projection.points} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    formatter={(value: number) => formatBRL(value, hideValues)}
                    contentStyle={{
                      backgroundColor: "#131820",
                      borderColor: "#242D3B",
                      borderRadius: "12px",
                      color: "#F3F6FA",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="netTotal"
                    name="Saldo líquido"
                    stroke="#10B981"
                    fill="#10B981"
                    fillOpacity={0.22}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="invested"
                    name="Total aportado"
                    stroke="#94A3B8"
                    fill="#94A3B8"
                    fillOpacity={0.1}
                    strokeWidth={1.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {subTab === "tips" && (
        <div className="space-y-3">
          {tips.length === 0 ? (
            <section className="rounded-3xl border border-borderSubtle bg-surface p-6 text-center">
              <Sparkles className="mx-auto h-6 w-6 text-emeraldAccent" />
              <p className="mt-2 text-sm font-semibold text-ink">Tudo bem equilibrado!</p>
              <p className="mt-1 text-xs text-muted">
                Nenhuma oportunidade urgente detectada nas suas contas atuais.
              </p>
            </section>
          ) : (
            tips.map((tip) => (
              <section
                key={tip.id}
                className={`rounded-3xl border p-4 ${
                  tip.severity === "warning"
                    ? "border-amberAccent/35 bg-amberAccent/10"
                    : tip.severity === "opportunity"
                      ? "border-emeraldAccent/35 bg-emeraldAccent/10"
                      : "border-borderSubtle bg-surface"
                }`}
              >
                <div className="flex items-start gap-3">
                  {tip.severity === "warning" ? (
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amberAccent" />
                  ) : tip.severity === "opportunity" ? (
                    <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-emeraldAccent" />
                  ) : (
                    <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-emeraldAccent" />
                  )}
                  <div>
                    <h3 className="text-sm font-bold text-ink">{tip.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{tip.description}</p>
                  </div>
                </div>
              </section>
            ))
          )}
        </div>
      )}
    </div>
  );
}
