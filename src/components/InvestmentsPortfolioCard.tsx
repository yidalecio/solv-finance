"use client";

import React, { useEffect, useMemo, useState } from "react";
import { TrendingUp } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { formatBRL } from "@/lib/finance-engine";
import { InstitutionBadge } from "@/components/InstitutionBadge";
import type { Institution, InvestmentAsset } from "@/types/finance";

const DEMO_INVESTMENTS: InvestmentAsset[] = [
  {
    id: "demo-inv-1",
    userId: "demo",
    pluggyItemId: "demo-item-1",
    pluggyInvestmentId: "demo-cdb-1",
    name: "CDB Liquidez Diária 102% CDI",
    type: "FIXED_INCOME",
    subtype: "CDB",
    balance: 4850,
    amountInvested: 4600,
    rate: 102,
    rateType: "CDI",
    institution: "picpay",
    status: "ACTIVE",
    updatedAt: new Date().toISOString(),
  },
  {
    id: "demo-inv-2",
    userId: "demo",
    pluggyItemId: "demo-item-2",
    pluggyInvestmentId: "demo-fii-1",
    name: "FII Renda Imobiliária",
    code: "HGLG11",
    type: "EQUITY",
    subtype: "REIT",
    balance: 320,
    amountInvested: 305,
    institution: "inter",
    status: "ACTIVE",
    updatedAt: new Date().toISOString(),
  },
  {
    id: "demo-inv-3",
    userId: "demo",
    pluggyItemId: "demo-item-2",
    pluggyInvestmentId: "demo-stock-1",
    name: "Ação Energia Brasil",
    code: "TAEE11",
    type: "EQUITY",
    subtype: "STOCK",
    balance: 210,
    amountInvested: 198,
    institution: "inter",
    status: "ACTIVE",
    updatedAt: new Date().toISOString(),
  },
  {
    id: "demo-inv-4",
    userId: "demo",
    pluggyItemId: "demo-item-2",
    pluggyInvestmentId: "demo-etf-1",
    name: "ETF Índice Amplo",
    code: "IVVB11",
    type: "ETF",
    balance: 180,
    amountInvested: 170,
    institution: "inter",
    status: "ACTIVE",
    updatedAt: new Date().toISOString(),
  },
];

type AssetGroup = "Renda Fixa" | "FIIs" | "Ações" | "ETF" | "Fundos" | "Outros";

const GROUP_COLORS: Record<AssetGroup, string> = {
  "Renda Fixa": "bg-emeraldAccent",
  FIIs: "bg-sky-400",
  Ações: "bg-amber-400",
  ETF: "bg-violet-400",
  Fundos: "bg-teal-400",
  Outros: "bg-slate-400",
};

function classifyInvestment(inv: InvestmentAsset): AssetGroup {
  if (inv.type === "FIXED_INCOME" || inv.type === "COE" || inv.type === "SECURITY") {
    return "Renda Fixa";
  }
  if (inv.type === "ETF") return "ETF";
  if (inv.type === "MUTUAL_FUND") return "Fundos";
  if (inv.type === "EQUITY") {
    const sub = (inv.subtype || "").toUpperCase();
    const code = (inv.code || inv.name || "").toUpperCase().trim();
    if (sub.includes("REAL_ESTATE") || sub.includes("REIT") || /11$/.test(code)) {
      return "FIIs";
    }
    return "Ações";
  }
  return "Outros";
}

function institutionLabel(inst: Institution): string {
  switch (inst) {
    case "inter":
      return "Inter";
    case "picpay":
      return "PicPay";
    case "santander":
      return "Santander";
    case "99pay":
      return "99Pay";
    case "nubank":
      return "Nubank";
    default:
      return "Outros";
  }
}

export function InvestmentsPortfolioCard() {
  const { isDemoMode, hideValues, accounts } = useFinance();
  const [assets, setAssets] = useState<InvestmentAsset[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    if (isDemoMode || !isSupabaseConfigured()) {
      setAssets(DEMO_INVESTMENTS);
      setLoaded(true);
      return;
    }

    (async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("investments")
          .select("*")
          .gt("balance", 0)
          .order("balance", { ascending: false });

        if (!active) return;
        if (!error && data) {
          setAssets(
            data.map((row) => ({
              id: row.id,
              userId: row.user_id,
              pluggyItemId: row.pluggy_item_id,
              pluggyInvestmentId: row.pluggy_investment_id,
              name: row.name,
              code: row.code ?? undefined,
              type: row.type,
              subtype: row.subtype ?? undefined,
              balance: Number(row.balance),
              amountInvested: row.amount_invested != null ? Number(row.amount_invested) : undefined,
              rate: row.rate != null ? Number(row.rate) : undefined,
              rateType: row.rate_type ?? undefined,
              institution: (row.institution as Institution) ?? "other",
              status: row.status ?? undefined,
              updatedAt: row.updated_at,
            }))
          );
        }
      } finally {
        if (active) setLoaded(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [isDemoMode, accounts.length]);

  const total = useMemo(
    () => Math.round(assets.reduce((sum, a) => sum + a.balance, 0) * 100) / 100,
    [assets]
  );

  const groups = useMemo(() => {
    const map = new Map<AssetGroup, number>();
    for (const a of assets) {
      const g = classifyInvestment(a);
      map.set(g, (map.get(g) ?? 0) + a.balance);
    }
    return Array.from(map.entries())
      .map(([group, amount]) => ({
        group,
        amount: Math.round(amount * 100) / 100,
        pct: total > 0 ? Math.round((amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [assets, total]);

  const byInstitution = useMemo(() => {
    const map = new Map<Institution, InvestmentAsset[]>();
    for (const a of assets) {
      const list = map.get(a.institution) ?? [];
      list.push(a);
      map.set(a.institution, list);
    }
    return Array.from(map.entries());
  }, [assets]);

  if (!loaded || assets.length === 0) return null;

  return (
    <section className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-emeraldAccent" />
          <h2 className="text-base font-bold">Carteira de Investimentos</h2>
        </div>
        <span className="font-mono text-base font-bold text-emeraldAccent">
          {formatBRL(total, hideValues)}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-muted">
        Detalhamento dos ativos sincronizados via Open Finance (CDBs, FIIs, Ações e Fundos).
      </p>

      {/* Barras de alocação */}
      <div className="mt-3 space-y-2">
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-canvas">
          {groups.map((g) => (
            <div
              key={g.group}
              className={GROUP_COLORS[g.group]}
              style={{ width: `${Math.max(2, g.pct)}%` }}
              title={`${g.group}: ${g.pct}%`}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] text-muted">
          {groups.map((g) => (
            <span key={g.group} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${GROUP_COLORS[g.group]}`} />
              <span className="font-medium text-ink">{g.group}</span>
              <span className="font-mono">{g.pct}%</span>
            </span>
          ))}
        </div>
      </div>

      {/* Lista agrupada por instituição */}
      <div className="mt-4 space-y-3">
        {byInstitution.map(([inst, list]) => (
          <div key={inst} className="rounded-2xl border border-borderSubtle bg-canvas/60 p-3">
            <div className="mb-2 flex items-center justify-between">
              <InstitutionBadge institution={inst} />
              <span className="font-mono text-xs font-semibold text-muted">
                {institutionLabel(inst)} • {list.length} ativo(s)
              </span>
            </div>
            <div className="divide-y divide-borderSubtle/60">
              {list.map((asset) => {
                const hasGain =
                  asset.amountInvested != null && asset.amountInvested > 0;
                const gain = hasGain
                  ? Math.round((asset.balance - (asset.amountInvested ?? 0)) * 100) / 100
                  : null;
                const rateLabel =
                  asset.rateType === "CDI" && asset.rate != null
                    ? `${asset.rate}% CDI`
                    : null;

                return (
                  <div
                    key={asset.id}
                    className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink">
                        {asset.code ? `${asset.code} — ${asset.name}` : asset.name}
                      </p>
                      <p className="text-[11px] text-muted">
                        {classifyInvestment(asset)}
                        {rateLabel ? ` • ${rateLabel}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-xs font-bold text-ink">
                        {formatBRL(asset.balance, hideValues)}
                      </p>
                      {gain !== null && (
                        <p
                          className={`font-mono text-[10px] ${
                            gain >= 0 ? "text-emeraldAccent" : "text-roseAccent"
                          }`}
                        >
                          {gain >= 0 ? "+" : ""}
                          {formatBRL(gain, hideValues)}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
