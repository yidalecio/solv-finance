import {
  buildInstallmentProjection,
  calculateFreeToSpend,
} from "@/lib/finance-engine";
import { normalizeMerchantKey } from "@/lib/pluggy";
import { scrubPII } from "@/lib/ai/gemini";
import type {
  Account,
  Category,
  InvestmentAsset,
  RecurringBill,
  SharedGoal,
  Transaction,
} from "@/types/finance";

export interface BuildAiContextInput {
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
  recurringBills: RecurringBill[];
  goals: SharedGoal[];
  investments: InvestmentAsset[];
  paydayDay?: number;
  today?: Date;
}

function formatMoney(n: number): string {
  return `R$ ${n.toFixed(2).replace(".", ",")}`;
}

/** Build a compact, PII-scrubbed PT-BR financial summary (capped at ~8k chars) for Gemini. */
export function buildAiFinancialContext({
  accounts,
  transactions,
  categories,
  recurringBills,
  goals,
  investments,
  paydayDay = 5,
  today = new Date(),
}: BuildAiContextInput): string {
  const summary = calculateFreeToSpend(accounts, transactions, recurringBills, paydayDay, today);

  const curMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const prevDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const prevMonthKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;

  const catNameById = new Map(categories.map((c) => [c.id, c.name]));

  const sumByCategory = (monthKey: string) => {
    const totals = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== "expense" || !tx.occurredAt.startsWith(monthKey)) continue;
      const name = (tx.categoryId && catNameById.get(tx.categoryId)) || "Sem categoria";
      totals.set(name, (totals.get(name) ?? 0) + tx.amount);
    }
    return Array.from(totals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, val]) => `- ${name}: ${formatMoney(val)}`)
      .join("\n");
  };

  const merchantTotals = new Map<string, { total: number; count: number }>();
  for (const tx of transactions) {
    if (tx.type !== "expense" || !tx.occurredAt.startsWith(curMonthKey)) continue;
    const key = scrubPII(normalizeMerchantKey(tx.description) || tx.description.slice(0, 24));
    const entry = merchantTotals.get(key) ?? { total: 0, count: 0 };
    entry.total += tx.amount;
    entry.count += 1;
    merchantTotals.set(key, entry);
  }
  const topMerchants = Array.from(merchantTotals.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 10)
    .map(([k, v]) => `- ${k}: ${formatMoney(v.total)} (${v.count}x)`)
    .join("\n");

  const accountLines = accounts
    .map(
      (a) =>
        `- ${scrubPII(a.name)} (${a.type}${a.isProtected ? ", Reserva Blindada" : ""}): ${formatMoney(a.balance)}`
    )
    .join("\n");

  const billsLines = recurringBills
    .filter((b) => b.active)
    .map((b) => `- ${scrubPII(b.title)}: ${formatMoney(b.amount)} (dia ${b.dueDay})`)
    .join("\n");

  const installments = buildInstallmentProjection(transactions, 6, today)
    .map((b) => `${b.label}: ${formatMoney(b.total)}`)
    .join(" | ");

  const goalsLines = goals
    .map((g) => `- ${g.title}: meta ${formatMoney(g.targetAmount)}`)
    .join("\n");

  const invByType = new Map<string, number>();
  for (const inv of investments) {
    if (inv.balance <= 0) continue;
    invByType.set(inv.type, (invByType.get(inv.type) ?? 0) + inv.balance);
  }
  const invLines = Array.from(invByType.entries())
    .map(([type, val]) => `- ${type}: ${formatMoney(val)}`)
    .join("\n");

  const todayIso = today.toISOString().slice(0, 10);
  const recentTxs = transactions
    .filter((t) => t.occurredAt.slice(0, 10) <= todayIso)
    .slice(0, 20)
    .map((t) => {
      const cat = (t.categoryId && catNameById.get(t.categoryId)) || "Sem categoria";
      return `- ${t.occurredAt.slice(0, 10)} | ${t.type} | ${formatMoney(t.amount)} | ${scrubPII(t.description)} | ${cat}`;
    })
    .join("\n");

  const text = [
    `RESUMO (${curMonthKey}, hoje ${todayIso}):`,
    `- Livre para gastar no mês: ${formatMoney(summary.freeToSpend)}`,
    `- Teto diário (${summary.daysUntilPayday}d p/ pagamento): ${formatMoney(summary.dailyCap)}/dia`,
    `- Entradas no mês: ${formatMoney(summary.monthlyIncome)}`,
    `- Gastos no mês: ${formatMoney(summary.monthlyExpense)}`,
    `- Guardado em metas: ${formatMoney(summary.monthlySaved)}`,
    `- Reserva Blindada: ${formatMoney(summary.protectedTotal)} (rendimento est. +${formatMoney(summary.estimatedMonthlyYield)}/mês)`,
    `- Faturas abertas: ${formatMoney(summary.openCardTotal)}`,
    "",
    "CONTAS:",
    accountLines || "- Nenhuma conta",
    "",
    `GASTOS POR CATEGORIA (${curMonthKey}):`,
    sumByCategory(curMonthKey) || "- Sem gastos",
    "",
    `GASTOS POR CATEGORIA (${prevMonthKey}):`,
    sumByCategory(prevMonthKey) || "- Sem gastos",
    "",
    "TOP 10 ESTABELECIMENTOS DO MÊS:",
    topMerchants || "- Nenhum",
    "",
    "CONTAS FIXAS ATIVAS:",
    billsLines || "- Nenhuma",
    "",
    `PARCELAS FUTURAS (6 MESES): ${installments}`,
    "",
    "INVESTIMENTOS POR CLASSE:",
    invLines || "- Nenhum",
    "",
    "METAS DO CASAL:",
    goalsLines || "- Nenhuma",
    "",
    "ÚLTIMOS 20 LANÇAMENTOS:",
    recentTxs || "- Nenhum",
  ].join("\n");

  return scrubPII(text).slice(0, 8000);
}
