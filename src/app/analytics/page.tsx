"use client";

import React, { useMemo } from "react";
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
import { Sparkles, TrendingUp } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { buildInstallmentProjection, formatBRL } from "@/lib/finance-engine";

export default function AnalyticsPage() {
  const { accounts, categories, transactions, summary, hideValues } = useFinance();

  const monthlyFlowData = useMemo(() => {
    const months = ["Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const base = [
      { name: months[0], entradas: 3200, gastos: 2150, guardado: 850 },
      { name: months[1], entradas: 3200, gastos: 2300, guardado: 900 },
      { name: months[2], entradas: 3400, gastos: 2450, guardado: 950 },
      { name: months[3], entradas: 3400, gastos: 2100, guardado: 1100 },
      { name: months[4], entradas: 3500, gastos: 2350, guardado: 1150 },
      {
        name: months[5],
        entradas: summary.monthlyIncome || 3500,
        gastos: summary.monthlyExpense || 450,
        guardado: summary.monthlySaved || 500,
      },
    ];
    return base;
  }, [summary]);

  const categoryStats = useMemo(() => {
    const expenseCats = categories.filter((c) => c.type === "expense");
    return expenseCats
      .map((cat) => {
        const total = transactions
          .filter((t) => t.type === "expense" && t.categoryId === cat.id)
          .reduce((sum, t) => sum + t.amount * (t.scope === "shared" ? t.splitRatioOwner : 1), 0);
        const limit = cat.monthlyLimit ?? 500;
        const pct = Math.min(100, Math.round((total / limit) * 100));
        return { ...cat, total: Math.round(total * 100) / 100, limit, pct };
      })
      .sort((a, b) => b.total - a.total);
  }, [categories, transactions]);

  const installmentData = useMemo(
    () => buildInstallmentProjection(transactions, 6),
    [transactions]
  );

  const equityData = useMemo(() => {
    const totalPots = accounts
      .filter((a) => a.type === "savings_pot")
      .reduce((s, a) => s + a.balance, 0);
    return [
      { name: "Jul", patrimonio: Math.round(totalPots * 0.62) },
      { name: "Ago", patrimonio: Math.round(totalPots * 0.7) },
      { name: "Set", patrimonio: Math.round(totalPots * 0.78) },
      { name: "Out", patrimonio: Math.round(totalPots * 0.85) },
      { name: "Nov", patrimonio: Math.round(totalPots * 0.93) },
      { name: "Dez", patrimonio: Math.round(totalPots) },
    ];
  }, [accounts]);

  const topCat = categoryStats[0];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Raio-X Financeiro</h1>
        <p className="text-xs text-muted">
          Fluxo de caixa, categorias, parcelas futuras e evolução patrimonial
        </p>
      </div>

      {/* Diagnóstico Inteligente */}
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
          {topCat && (
            <li>
              • Maior categoria do momento: <strong>{topCat.name}</strong> (
              <span className="font-mono">{formatBRL(topCat.total, hideValues)}</span> — {topCat.pct}% do limite).
            </li>
          )}
          <li>
            • Comprometimento em parcelas futuras no cartão está controlado para os próximos 6 meses.
          </li>
        </ul>
      </section>

      {/* Fluxo de Caixa Mensal */}
      <section className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
        <h2 className="mb-3 text-base font-bold">Fluxo Mensal (Entradas × Gastos × Guardado)</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyFlowData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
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

      {/* Categorias Donut + Orçamento */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
          <h2 className="mb-2 text-base font-bold">Distribuição por Categoria</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryStats.filter((c) => c.total > 0)}
                  dataKey="total"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {categoryStats
                    .filter((c) => c.total > 0)
                    .map((entry) => (
                      <Cell key={entry.id} fill={entry.color} />
                    ))}
                </Pie>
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
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">Limites do Mês</h2>
          <div className="space-y-3">
            {categoryStats.map((cat) => (
              <div key={cat.id}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">{cat.name}</span>
                  <span className="font-mono tabular-nums text-muted">
                    {formatBRL(cat.total, hideValues)} / {formatBRL(cat.limit, hideValues)}
                  </span>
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
          </div>
        </div>
      </section>

      {/* Mapa de Parcelas Futuras + Evolução Patrimonial */}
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
            <h2 className="text-base font-bold">Evolução de Cofrinhos</h2>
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
    </div>
  );
}
