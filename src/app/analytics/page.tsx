"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Calendar, ChevronLeft, ChevronRight, Pencil, Sparkles, TrendingUp } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import {
  buildEquitySeries,
  buildInstallmentProjection,
  buildMonthlyCalendarEvents,
  buildMonthlyFlowSeries,
  formatBRL,
  normalizeMerchantKey,
} from "@/lib/finance-engine";

export default function AnalyticsPage() {
  const {
    accounts,
    categories,
    transactions,
    contributions,
    recurringBills,
    summary,
    hideValues,
    isDemoMode,
    updateCategoryLimit,
    refreshData,
  } = useFinance();

  const [monthOffset, setMonthOffset] = useState(0);
  const [subTab, setSubTab] = useState<"overview" | "budgets" | "future">("overview");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [limitInput, setLimitInput] = useState("");
  const [aiInsights, setAiInsights] = useState<{ bullets: string[]; savingTip: string } | null>(null);
  const [aiInsightsLoading, setAiInsightsLoading] = useState(false);
  const [aiInsightsErr, setAiInsightsErr] = useState<string | null>(null);
  const [aiCatBusy, setAiCatBusy] = useState(false);
  const [aiCatStatus, setAiCatStatus] = useState<string | null>(null);

  const selectedDate = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);

  const selectedMonthKey = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, "0")}`;
  const selectedMonthLabel = selectedDate.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });

  const monthlyFlowData = useMemo(
    () => buildMonthlyFlowSeries(transactions, 6, selectedDate),
    [transactions, selectedDate]
  );

  const categoryStats = useMemo(() => {
    const expenseCats = categories.filter((c) => c.type === "expense");
    return expenseCats
      .map((cat) => {
        const total = transactions
          .filter(
            (t) =>
              t.type === "expense" &&
              t.categoryId === cat.id &&
              t.occurredAt.startsWith(selectedMonthKey)
          )
          .reduce((sum, t) => sum + t.amount * (t.scope === "shared" ? t.splitRatioOwner : 1), 0);
        const limit = cat.monthlyLimit ?? 500;
        const pct = Math.min(100, Math.round((total / limit) * 100));
        return { ...cat, total: Math.round(total * 100) / 100, limit, pct };
      })
      .sort((a, b) => b.total - a.total);
  }, [categories, transactions, selectedMonthKey]);

  const uncategorizedTotal = useMemo(() => {
    const sum = transactions
      .filter(
        (t) =>
          t.type === "expense" &&
          !t.categoryId &&
          t.occurredAt.startsWith(selectedMonthKey)
      )
      .reduce((acc, t) => acc + t.amount * (t.scope === "shared" ? t.splitRatioOwner : 1), 0);
    return Math.round(sum * 100) / 100;
  }, [transactions, selectedMonthKey]);

  const donutStats = useMemo(() => {
    const items = categoryStats
      .filter((c) => c.total > 0)
      .map((c) => ({ id: c.id, name: c.name, total: c.total, color: c.color }));
    if (uncategorizedTotal > 0) {
      items.push({
        id: "__uncategorized__",
        name: "Sem categoria",
        total: uncategorizedTotal,
        color: "#64748B",
      });
    }
    return items;
  }, [categoryStats, uncategorizedTotal]);

  const topMerchants = useMemo(() => {
    const map = new Map<string, { label: string; total: number; count: number }>();
    for (const t of transactions) {
      if (t.type !== "expense" || !t.occurredAt.startsWith(selectedMonthKey)) continue;
      const key = normalizeMerchantKey(t.description) || t.description.toLowerCase().slice(0, 24);
      const val = t.amount * (t.scope === "shared" ? t.splitRatioOwner : 1);
      const prev = map.get(key);
      if (prev) {
        prev.total += val;
        prev.count += 1;
      } else {
        map.set(key, { label: key, total: val, count: 1 });
      }
    }
    return Array.from(map.values())
      .map((m) => ({ ...m, total: Math.round(m.total * 100) / 100 }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [transactions, selectedMonthKey]);

  const installmentData = useMemo(
    () => buildInstallmentProjection(transactions, 6, selectedDate),
    [transactions, selectedDate]
  );

  const equityData = useMemo(
    () => buildEquitySeries(accounts, transactions, contributions, 6, selectedDate),
    [accounts, transactions, contributions, selectedDate]
  );

  const calendarEvents = useMemo(
    () =>
      buildMonthlyCalendarEvents(
        recurringBills,
        accounts,
        transactions,
        selectedDate.getFullYear(),
        selectedDate.getMonth()
      ),
    [recurringBills, accounts, transactions, selectedDate]
  );

  const daysInMonth = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth() + 1,
    0
  ).getDate();

  const topCat = categoryStats[0];

  const uncategorizedCount = useMemo(
    () =>
      transactions.filter(
        (t) =>
          t.type === "expense" &&
          !t.categoryId &&
          t.occurredAt.startsWith(selectedMonthKey)
      ).length,
    [transactions, selectedMonthKey]
  );

  const handleAiCategorize = async () => {
    if (isDemoMode || aiCatBusy) return;
    setAiCatBusy(true);
    setAiCatStatus(null);
    try {
      const res = await fetch("/api/ai/categorize", { method: "POST" });
      const data = (await res.json()) as {
        categorized?: number;
        skipped?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Falha ao categorizar.");
      await refreshData();
      setAiCatStatus(
        `${data.categorized ?? 0} lançamento(s) categorizado(s) pela IA.`
      );
    } catch (err) {
      setAiCatStatus(err instanceof Error ? err.message : "Erro ao categorizar.");
    } finally {
      setAiCatBusy(false);
    }
  };

  const handleGenerateInsights = async (force = false) => {
    if (isDemoMode || aiInsightsLoading) return;
    setAiInsightsLoading(true);
    setAiInsightsErr(null);
    try {
      const res = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthKey: selectedMonthKey, force }),
      });
      const data = (await res.json()) as {
        bullets?: string[];
        savingTip?: string;
        error?: string;
      };
      if (!res.ok || !data.bullets) {
        throw new Error(data.error || "Não foi possível gerar análise.");
      }
      setAiInsights({ bullets: data.bullets, savingTip: data.savingTip ?? "" });
    } catch (err) {
      setAiInsightsErr(err instanceof Error ? err.message : "Erro ao gerar análise.");
    } finally {
      setAiInsightsLoading(false);
    }
  };

  const handleSaveLimit = async (catId: string) => {
    const num = parseFloat(limitInput.replace(",", "."));
    if (!Number.isNaN(num) && num > 0) {
      await updateCategoryLimit(catId, num);
    }
    setEditingCatId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Relatórios Financeiros</h1>
          <p className="text-xs text-muted">
            Dados reais das suas contas, categorias, parcelas e calendário
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-2xl border border-borderSubtle bg-surface p-1">
          <button
            type="button"
            onClick={() => setMonthOffset((m) => m - 1)}
            aria-label="Mês anterior"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-elevated hover:text-ink"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[130px] text-center text-xs font-semibold capitalize">
            {selectedMonthLabel}
          </span>
          <button
            type="button"
            onClick={() => setMonthOffset((m) => m + 1)}
            aria-label="Próximo mês"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-elevated hover:text-ink"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Sub-abas limpas do Relatório */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-borderSubtle bg-surface p-1">
        {(
          [
            { id: "overview", label: "Visão Geral" },
            { id: "budgets", label: "Orçamento & Gastos" },
            { id: "future", label: "Futuro & Patrimônio" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`min-h-[42px] rounded-xl px-2 text-xs font-semibold transition-colors ${
              subTab === t.id
                ? "bg-emeraldAccent/15 text-emeraldAccent"
                : "text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Diagnóstico Inteligente */}
      {subTab === "overview" && (
      <>
      <section className="rounded-3xl border border-emeraldAccent/30 bg-emeraldAccent/5 p-4 sm:p-5">
        <div className="mb-2 flex items-center gap-2 text-sm font-bold text-emeraldAccent">
          <Sparkles className="h-4 w-4" />
          Diagnóstico Rápido do Mês
        </div>
        <ul className="space-y-1.5 text-xs text-ink/90 sm:text-sm">
          <li>
            • Sua reserva blindada de{" "}
            <strong className="font-mono">{formatBRL(summary.protectedTotal, hideValues)}</strong>{" "}
            rende cerca de{" "}
            <strong className="font-mono text-emeraldAccent">
              +{formatBRL(summary.estimatedMonthlyYield, hideValues)}/mês
            </strong>{" "}
            líquidos nos cofrinhos.
          </li>
          {topCat && topCat.total > 0 ? (
            <li>
              • Maior categoria neste mês: <strong>{topCat.name}</strong> (
              <span className="font-mono">{formatBRL(topCat.total, hideValues)}</span> — {topCat.pct}% do limite).
            </li>
          ) : (
            <li>• Ainda sem gastos categorizados em {selectedMonthLabel}.</li>
          )}
          <li>
            • Comprometimento em parcelas futuras no cartão está projetado para os próximos 6 meses abaixo.
          </li>
        </ul>

        {!isDemoMode && uncategorizedCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={aiCatBusy}
              onClick={handleAiCategorize}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emeraldAccent px-3 text-xs font-bold text-slate-950 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiCatBusy
                ? "Categorizando..."
                : `✨ Categorizar com IA (${uncategorizedCount})`}
            </button>
            {aiCatStatus && <span className="text-xs text-muted">{aiCatStatus}</span>}
          </div>
        )}

        {/* Análise da IA */}
        <div className="mt-4 rounded-2xl border border-borderSubtle bg-surface/80 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-ink">✨ Análise da IA</span>
            {!isDemoMode && (
              <div className="flex gap-1.5">
                {!aiInsights ? (
                  <button
                    type="button"
                    disabled={aiInsightsLoading}
                    onClick={() => void handleGenerateInsights(false)}
                    className="rounded-lg border border-emeraldAccent/40 bg-emeraldAccent/10 px-2.5 py-1 text-[11px] font-semibold text-emeraldAccent disabled:opacity-50"
                  >
                    {aiInsightsLoading ? "Gerando..." : "Gerar"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={aiInsightsLoading}
                    onClick={() => void handleGenerateInsights(true)}
                    className="rounded-lg border border-borderSubtle bg-canvas px-2.5 py-1 text-[11px] font-semibold text-muted hover:text-ink disabled:opacity-50"
                  >
                    {aiInsightsLoading ? "Atualizando..." : "Atualizar"}
                  </button>
                )}
              </div>
            )}
          </div>
          {isDemoMode ? (
            <p className="mt-1.5 text-xs text-muted">
              Faça login para gerar análise personalizada com Gemini.
            </p>
          ) : aiInsightsErr ? (
            <p className="mt-1.5 text-xs text-roseAccent">{aiInsightsErr}</p>
          ) : aiInsights ? (
            <div className="mt-2 space-y-1.5 text-xs text-ink/90">
              {aiInsights.bullets.map((b, i) => (
                <p key={i}>• {b}</p>
              ))}
              {aiInsights.savingTip && (
                <p className="pt-1 font-medium text-emeraldAccent">
                  💡 {aiInsights.savingTip}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-muted">
              Clique em <strong>Gerar</strong> para receber um diagnóstico em linguagem natural do mês.
            </p>
          )}
        </div>
      </section>

      {/* Fluxo de Caixa Mensal (Real) */}
      <section className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
        <h2 className="mb-3 text-base font-bold">Fluxo Mensal (Entradas × Gastos × Guardado)</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyFlowData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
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
              <Bar dataKey="entradas" name="Entradas" fill="#10B981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="gastos" name="Gastos" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              <Bar dataKey="guardado" name="Guardado" fill="#F43F5E" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
      </>
      )}

      {/* Categorias Donut + Orçamento Editável */}
      {subTab === "budgets" && (
      <>
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
          <h2 className="mb-2 text-base font-bold">Distribuição por Categoria</h2>
          {donutStats.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-muted">
              Sem gastos registrados neste mês.
            </div>
          ) : (
            <>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutStats}
                      dataKey="total"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {donutStats.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number) => formatBRL(value, hideValues)}
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        borderRadius: "12px",
                        color: "var(--text-primary)",
                        fontSize: "12px",
                      }}
                      itemStyle={{ color: "var(--text-primary)" }}
                      labelStyle={{ color: "var(--text-muted)" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {(() => {
                  const grandTotal = donutStats.reduce((s, d) => s + d.total, 0);
                  return donutStats.map((item) => {
                    const share = grandTotal > 0 ? Math.round((item.total / grandTotal) * 100) : 0;
                    const catParam = item.id === "__uncategorized__" ? "uncategorized" : item.id;
                    return (
                      <li key={item.id}>
                        <Link
                          href={`/lancamentos?category=${encodeURIComponent(catParam)}&monthOffset=${monthOffset}`}
                          className="flex items-center justify-between gap-2 rounded-xl bg-canvas px-2.5 py-2 text-xs transition-colors hover:bg-elevated active:scale-[0.99]"
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="truncate font-medium text-ink">{item.name}</span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums text-muted">
                            {share}% · {formatBRL(item.total, hideValues)} →
                          </span>
                        </Link>
                      </li>
                    );
                  });
                })()}
              </ul>
            </>
          )}
        </div>

        <div className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">Limites do Mês (Toque no lápis p/ editar)</h2>
          <div className="space-y-3">
            {categoryStats.map((cat) => (
              <div key={cat.id}>
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <Link
                    href={`/lancamentos?category=${encodeURIComponent(cat.id)}&monthOffset=${monthOffset}`}
                    className="font-medium text-ink hover:text-emeraldAccent hover:underline"
                  >
                    {cat.name} →
                  </Link>
                  {editingCatId === cat.id ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={limitInput}
                        onChange={(e) => setLimitInput(e.target.value)}
                        className="w-20 rounded-lg border border-borderSubtle bg-canvas px-2 py-1 font-mono text-xs text-ink"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveLimit(cat.id)}
                        className="rounded-lg bg-emeraldAccent px-2 py-1 text-[11px] font-bold text-slate-950"
                      >
                        OK
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(cat.id);
                        setLimitInput(String(cat.limit));
                      }}
                      className="flex items-center gap-1 font-mono tabular-nums text-muted hover:text-ink"
                    >
                      {formatBRL(cat.total, hideValues)} / {formatBRL(cat.limit, hideValues)}
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${cat.pct}%`,
                      backgroundColor: cat.pct >= 90 ? "#EF4444" : cat.color,
                    }}
                  />
                </div>
              </div>
            ))}
            {uncategorizedTotal > 0 && (
              <div className="pt-1 border-t border-borderSubtle/60">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-muted">Sem categoria</span>
                  <span className="font-mono tabular-nums text-muted">
                    {formatBRL(uncategorizedTotal, hideValues)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Onde mais gastei */}
      {topMerchants.length > 0 && (
        <section className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">Onde mais gastei</h2>
          <ul className="divide-y divide-borderSubtle/70">
            {topMerchants.map((m) => (
              <li
                key={m.label}
                className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0 text-xs"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span className="truncate font-medium capitalize text-ink">{m.label}</span>
                  <span className="rounded-full bg-elevated px-2 py-0.5 text-[10px] font-mono text-muted">
                    {m.count}x
                  </span>
                </div>
                <span className="shrink-0 font-mono font-semibold tabular-nums text-ink">
                  {formatBRL(m.total, hideValues)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      </>
      )}

      {/* Mapa de Parcelas Futuras + Evolução Patrimonial Real */}
      {subTab === "future" && (
      <>
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">Mapa de Parcelas Futuras (6 meses)</h2>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={installmentData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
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
                <Bar dataKey="total" name="Parcelas" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">Evolução Patrimonial Real</h2>
            <TrendingUp className="h-4 w-4 text-emeraldAccent" />
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={equityData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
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
                  dataKey="patrimonio"
                  name="Patrimônio"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Calendário Financeiro Mensal (estilo OpenMonetis) */}
      <section className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Calendar className="h-4 w-4 text-emeraldAccent" />
            Calendário de Vencimentos & Gastos
          </h2>
          <div className="flex gap-2 text-[10px] text-muted">
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-amberAccent inline-block" /> Conta/Fatura</span>
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-coralAccent inline-block" /> Gasto</span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const evs = calendarEvents[day] ?? [];
            const hasBillOrCard = evs.some((e) => e.kind !== "expense");
            const hasExpense = evs.some((e) => e.kind === "expense");
            return (
              <div
                key={day}
                title={evs.map((e) => `${e.title}${e.amount ? `: ${formatBRL(e.amount, hideValues)}` : ""}`).join(" | ")}
                className={`flex min-h-[44px] flex-col items-center justify-between rounded-xl border p-1.5 text-xs ${
                  hasBillOrCard
                    ? "border-amberAccent/40 bg-amberAccent/10"
                    : "border-borderSubtle bg-canvas/60"
                }`}
              >
                <span className="font-mono text-[11px] font-semibold">{day}</span>
                <div className="flex gap-1">
                  {hasBillOrCard && <span className="h-1.5 w-1.5 rounded-full bg-amberAccent" />}
                  {hasExpense && <span className="h-1.5 w-1.5 rounded-full bg-coralAccent" />}
                </div>
              </div>
            );
          })}
        </div>
      </section>
      </>
      )}
    </div>
  );
}
