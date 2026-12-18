import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  fetchPluggyAccounts,
  fetchPluggyInvestments,
  fetchPluggyItem,
  fetchPluggyTransactions,
  getPluggyApiKey,
  isPluggyConfigured,
} from "@/lib/pluggy";

export const maxDuration = 60;

/** Return raw Pluggy diagnostics (accounts, investments, category histogram, sample txs) for the logged-in user. */
export async function GET() {
  if (!isPluggyConfigured()) {
    return NextResponse.json(
      { error: "Credenciais PLUGGY_CLIENT_ID / PLUGGY_CLIENT_SECRET não configuradas." },
      { status: 503 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase não configurado." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { data: items, error: itemsErr } = await supabase
    .from("pluggy_items")
    .select("pluggy_item_id, connector_name, status, last_synced_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (itemsErr) {
    return NextResponse.json({ error: itemsErr.message }, { status: 500 });
  }

  const apiKey = await getPluggyApiKey();
  const fromDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const report = [];
  for (const item of items ?? []) {
    try {
      const [remoteItem, remoteAccounts, remoteInvestments] = await Promise.all([
        fetchPluggyItem(apiKey, item.pluggy_item_id),
        fetchPluggyAccounts(apiKey, item.pluggy_item_id),
        fetchPluggyInvestments(apiKey, item.pluggy_item_id).catch(() => []),
      ]);

      const categoryHistogram: Record<string, number> = {};
      const samples: Array<{
        date: string;
        description: string;
        amount: number;
        type: string;
        category: string | null;
      }> = [];

      for (const acc of remoteAccounts) {
        const txs = await fetchPluggyTransactions(apiKey, acc.id, fromDate).catch(() => []);
        for (const tx of txs) {
          const cat = tx.category || "(sem categoria)";
          categoryHistogram[cat] = (categoryHistogram[cat] ?? 0) + 1;
          if (samples.length < 15) {
            samples.push({
              date: tx.date,
              description: tx.description,
              amount: tx.amount,
              type: tx.type,
              category: tx.category ?? null,
            });
          }
        }
      }

      report.push({
        pluggyItemId: item.pluggy_item_id,
        connectorName: remoteItem.connector?.name || item.connector_name,
        status: remoteItem.status || item.status,
        lastSyncedAt: item.last_synced_at,
        accounts: remoteAccounts.map((a) => ({
          type: a.type,
          subtype: a.subtype ?? null,
          name: a.name,
          balance: a.balance,
          balanceCloseDate: a.creditData?.balanceCloseDate ?? null,
          balanceDueDate: a.creditData?.balanceDueDate ?? null,
        })),
        investments: remoteInvestments.map((inv) => ({
          type: inv.type,
          subtype: inv.subtype ?? null,
          name: inv.name,
          code: inv.code ?? null,
          balance: inv.balance,
          amount: inv.amount ?? null,
          rate: inv.rate ?? null,
          rateType: inv.rateType ?? null,
        })),
        categoryHistogram,
        samples,
      });
    } catch (err) {
      report.push({
        pluggyItemId: item.pluggy_item_id,
        connectorName: item.connector_name,
        error: err instanceof Error ? err.message : "Erro ao consultar Pluggy",
      });
    }
  }

  return NextResponse.json({ items: report });
}
