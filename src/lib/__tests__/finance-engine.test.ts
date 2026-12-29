import assert from "node:assert/strict";
import test from "node:test";
import {
  buildInstallmentProjection,
  buildPortfolioTips,
  calculateFreeToSpend,
  calculateGoalProjection,
  detectInternalTransferPairs,
  estimateMonthlyCdiYield,
  isSelfTransferByName,
  parseOfxOrCsv,
  parseQuickEntryLocal,
  projectInvestmentGrowth,
  reconcileIncomingTransactions,
} from "../finance-engine";
import {
  DEMO_ACCOUNTS,
  DEMO_CATEGORIES,
  DEMO_CONTRIBUTIONS,
  DEMO_GOALS,
  DEMO_RECURRING_BILLS,
  DEMO_TRANSACTIONS,
  DEMO_USER_ID,
} from "../../data/demo-data";

test("calculateFreeToSpend exclui rigorosamente contas com isProtected=true", () => {
  const today = new Date("2026-12-08T12:00:00Z");
  const summary = calculateFreeToSpend(
    DEMO_ACCOUNTS,
    DEMO_TRANSACTIONS,
    DEMO_RECURRING_BILLS,
    5,
    today
  );

  // Conta corrente livre = 1450; bill-1 (dia 15, conta corrente) = 100 -> 1350
  // (bill-2 está no cartão de crédito, já contabilizada na fatura)
  // A Reserva Blindada (6000) NÃO pode entrar no freeToSpend!
  assert.equal(summary.protectedTotal, 6000);
  assert.equal(summary.freeToSpend, 1350);
  assert.ok(summary.dailyCap > 0);
  assert.equal(summary.openCardTotal, 620);
});

test("estimateMonthlyCdiYield calcula rendimento positivo proporcional ao CDI", () => {
  const y100 = estimateMonthlyCdiYield(1000, 100);
  const y125 = estimateMonthlyCdiYield(1000, 125);
  assert.ok(y100 > 5 && y100 < 20);
  assert.ok(y125 > y100);
  assert.equal(estimateMonthlyCdiYield(0, 125), 0);
});

test("calculateGoalProjection soma apenas aportes confirmados e conta pendências", () => {
  const wedding = DEMO_GOALS[0];
  const proj = calculateGoalProjection(wedding, DEMO_CONTRIBUTIONS, DEMO_USER_ID);
  assert.equal(proj.totalSaved, 4500);
  assert.equal(proj.ownerAmount, 2400);
  assert.equal(proj.partnerAmount, 2100);
  assert.equal(proj.pendingReviewCount, 1);
  assert.equal(proj.progressPercent, 15);
});

test("buildInstallmentProjection projeta parcelas futuras no cartão", () => {
  const buckets = buildInstallmentProjection(DEMO_TRANSACTIONS, 4, new Date("2026-12-08T12:00:00Z"));
  assert.equal(buckets.length, 4);
  // Parcela 2/4 de 120 => mês 0 (120), mês +1 (120), mês +2 (120), mês +3 (0)
  assert.equal(buckets[0].total, 120);
  assert.equal(buckets[1].total, 120);
  assert.equal(buckets[2].total, 120);
  assert.equal(buckets[3].total, 0);
});

test("buildInstallmentProjection inclui lançamentos futuros do Open Finance sem installmentTotal", () => {
  const futurePluggyTxs = [
    {
      ...DEMO_TRANSACTIONS[0],
      id: "pluggy-fut-1",
      type: "expense" as const,
      amount: 162.25,
      occurredAt: "2027-01-28T12:00:00Z",
      installmentNumber: undefined,
      installmentTotal: undefined,
      source: "pluggy" as const,
    },
    {
      ...DEMO_TRANSACTIONS[0],
      id: "pluggy-fut-2",
      type: "expense" as const,
      amount: 79.3,
      occurredAt: "2027-02-28T12:00:00Z",
      installmentNumber: undefined,
      installmentTotal: undefined,
      source: "pluggy" as const,
    },
  ];

  const buckets = buildInstallmentProjection(futurePluggyTxs, 4, new Date("2026-12-18T12:00:00Z"));
  assert.equal(buckets[0].total, 0);
  assert.equal(buckets[1].total, 162.25);
  assert.equal(buckets[2].total, 79.3);
  assert.equal(buckets[3].total, 0);
});

test("reconcileIncomingTransactions evita duplicidade com lançamento Telegram em janela de 48h", () => {
  const now = new Date().toISOString();
  const incoming = [
    {
      ...DEMO_TRANSACTIONS[1], // 6 reais no inter (telegram)
      id: "pluggy-1",
      source: "pluggy" as const,
      externalId: "ext-coxinha-6",
      occurredAt: now,
    },
    {
      id: "pluggy-2",
      userId: DEMO_USER_ID,
      accountId: "acc-inter",
      scope: "personal" as const,
      type: "expense" as const,
      amount: 99.9,
      description: "Farmácia",
      occurredAt: now,
      source: "pluggy" as const,
      externalId: "ext-farmacia-99",
      splitRatioOwner: 0.5,
    },
  ];

  const result = reconcileIncomingTransactions(DEMO_TRANSACTIONS, incoming);
  assert.equal(result.mergedExternalIds.length, 1);
  assert.equal(result.mergedExternalIds[0].targetId, "tx-2");
  assert.equal(result.toInsert.length, 1);
  assert.equal(result.toInsert[0].externalId, "ext-farmacia-99");
});

test("parseQuickEntryLocal interpreta gasto em PT-BR e aporte em meta do casal", () => {
  const snack = parseQuickEntryLocal(
    "comprei 2 coxinhas por 6 reais no inter",
    DEMO_ACCOUNTS,
    DEMO_CATEGORIES,
    DEMO_GOALS
  );
  assert.equal(snack.type, "expense");
  assert.equal(snack.amount, 6);
  assert.equal(snack.accountId, "acc-inter");
  assert.equal(snack.categoryId, "cat-food");

  const deposit = parseQuickEntryLocal(
    "depositei 200 no casamento no 99pay",
    DEMO_ACCOUNTS,
    DEMO_CATEGORIES,
    DEMO_GOALS
  );
  assert.equal(deposit.type, "goal_deposit");
  assert.equal(deposit.amount, 200);
  assert.equal(deposit.goalId, "goal-wedding");
  assert.equal(deposit.accountId, "acc-99pay-metas");
});

test("parseOfxOrCsv importa CSV brasileiro com vírgula decimal e data DD/MM/AAAA", () => {
  const csv = "Data;Descricao;Valor\n08/12/2026;Supermercado Teste;-145,50\n05/12/2026;Bonus;500,00";
  const parsed = parseOfxOrCsv(csv, "acc-inter", DEMO_USER_ID);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].type, "expense");
  assert.equal(parsed[0].amount, 145.5);
  assert.equal(parsed[1].type, "income");
  assert.equal(parsed[1].amount, 500);
});

import {
  buildEquitySeries,
  buildMonthlyCalendarEvents,
  buildMonthlyFlowSeries,
  detectSubscriptionCandidates,
  exportTransactionsToCsv,
} from "../finance-engine";

test("calculateFreeToSpend ignora conta fixa já marcada como paga no mês", () => {
  const today = new Date("2026-12-08T12:00:00Z");
  const bills = DEMO_RECURRING_BILLS.map((b, i) =>
    i === 0 ? { ...b, lastPaidMonth: "2026-12" } : b
  );
  const summary = calculateFreeToSpend(DEMO_ACCOUNTS, DEMO_TRANSACTIONS, bills, 5, today);
  // Conta livre 1450 - bill-1 já paga e bill-2 no cartão = 1450
  assert.equal(summary.freeToSpend, 1450);
});

test("buildMonthlyFlowSeries agrega transações reais nos respectivos meses", () => {
  const ref = new Date("2026-12-10T12:00:00Z");
  const txs = [
    { ...DEMO_TRANSACTIONS[0], occurredAt: "2026-11-05T12:00:00Z", amount: 2000 },
    { ...DEMO_TRANSACTIONS[1], occurredAt: "2026-12-02T12:00:00Z", amount: 50 },
  ];
  const series = buildMonthlyFlowSeries(txs, 6, ref);
  assert.equal(series.length, 6);
  assert.equal(series[4].monthKey, "2026-11");
  assert.equal(series[4].entradas, 2000);
  assert.equal(series[5].monthKey, "2026-12");
  assert.equal(series[5].gastos, 50);
});

test("buildEquitySeries calcula evolução patrimonial sem valores chumbados", () => {
  const series = buildEquitySeries(DEMO_ACCOUNTS, DEMO_TRANSACTIONS, DEMO_CONTRIBUTIONS, 4, new Date("2026-12-08T12:00:00Z"));
  assert.equal(series.length, 4);
  assert.equal(series[3].patrimonio, 9850); // 1450 + 6000 + 2400
});

test("buildMonthlyCalendarEvents mapeia vencimentos, fechamento de cartão e gastos", () => {
  const events = buildMonthlyCalendarEvents(
    DEMO_RECURRING_BILLS,
    DEMO_ACCOUNTS,
    [{ ...DEMO_TRANSACTIONS[1], occurredAt: "2026-12-08T10:00:00Z" }],
    2026,
    11
  );
  assert.ok(events[15]?.some((e) => e.kind === "bill_due"));
  assert.ok(events[12]?.some((e) => e.kind === "card_closing"));
  assert.ok(events[8]?.some((e) => e.kind === "expense"));
});

test("exportTransactionsToCsv gera CSV com BOM e proteção contra formula injection", () => {
  const csv = exportTransactionsToCsv(
    [{ ...DEMO_TRANSACTIONS[1], description: "=CMD()" }],
    DEMO_ACCOUNTS,
    DEMO_CATEGORIES
  );
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes(`"'=CMD()"`));
});

test("detectSubscriptionCandidates detecta cobrança mensal consistente e ignora pontual/já cadastrada", () => {
  const txs = [
    { ...DEMO_TRANSACTIONS[1], id: "sub-1", description: "CURSO ONLINE", amount: 79.3, occurredAt: "2026-10-29T10:00:00Z" },
    { ...DEMO_TRANSACTIONS[1], id: "sub-2", description: "CURSO ONLINE", amount: 79.3, occurredAt: "2026-11-29T10:00:00Z" },
    { ...DEMO_TRANSACTIONS[1], id: "sub-3", description: "CURSO ONLINE", amount: 79.3, occurredAt: "2026-12-29T10:00:00Z" },
    { ...DEMO_TRANSACTIONS[1], id: "one-off", description: "PADARIA CENTRAL", amount: 15, occurredAt: "2026-12-10T10:00:00Z" },
    { ...DEMO_TRANSACTIONS[1], id: "dup-1", description: "STREAMING CO", amount: 39.9, occurredAt: "2026-11-10T10:00:00Z" },
    { ...DEMO_TRANSACTIONS[1], id: "dup-2", description: "STREAMING CO", amount: 39.9, occurredAt: "2026-12-10T10:00:00Z" },
  ];

  const existingBills = [
    { ...DEMO_RECURRING_BILLS[0], title: "STREAMING CO", amount: 39.9 },
  ];

  const cands = detectSubscriptionCandidates(txs, existingBills);
  assert.equal(cands.length, 1);
  assert.equal(cands[0].title, "CURSO ONLINE");
  assert.equal(cands[0].amount, 79.3);
  assert.equal(cands[0].occurrences, 3);
});

test("calculateFreeToSpend exclui conta fixa vinculada a cartão de crédito", () => {
  const today = new Date("2026-12-08T12:00:00Z");
  const cardAcc = DEMO_ACCOUNTS.find((a) => a.type === "credit_card");
  const checkingAcc = DEMO_ACCOUNTS.find((a) => a.type === "checking");
  assert.ok(cardAcc && checkingAcc);

  const bills = [
    { ...DEMO_RECURRING_BILLS[0], id: "b-card", accountId: cardAcc.id, amount: 100, dueDay: 20, lastPaidMonth: undefined },
    { ...DEMO_RECURRING_BILLS[1], id: "b-chk", accountId: checkingAcc.id, amount: 50, dueDay: 20, lastPaidMonth: undefined },
  ];

  const summary = calculateFreeToSpend(DEMO_ACCOUNTS, DEMO_TRANSACTIONS, bills, 5, today);
  // Conta livre 1450 - apenas b-chk (50) = 1400 (b-card excluída pois já compõe a fatura)
  assert.equal(summary.freeToSpend, 1400);
});

test("isSelfTransferByName identifica Pix para o próprio titular ignorando acentos", () => {
  assert.equal(
    isSelfTransferByName("Pix enviado para MARIA SILVA OLIVEIRA", "Maria Silva Oliveira"),
    true
  );
  assert.equal(
    isSelfTransferByName("PIX RECEBIDO JOSE CARLOS", "José Carlos Pereira"),
    true
  );
  assert.equal(
    isSelfTransferByName("Compra Supermercado Central", "Maria Silva Oliveira"),
    false
  );
});

test("detectInternalTransferPairs pareia saída e entrada de mesmo valor entre contas distintas em 24h", () => {
  const txs = [
    {
      ...DEMO_TRANSACTIONS[1],
      id: "tx-out",
      accountId: "acc-1",
      type: "expense" as const,
      amount: 350,
      occurredAt: "2026-12-20T10:00:00Z",
    },
    {
      ...DEMO_TRANSACTIONS[0],
      id: "tx-in",
      accountId: "acc-2",
      type: "income" as const,
      amount: 350,
      occurredAt: "2026-12-20T10:05:00Z",
    },
    {
      ...DEMO_TRANSACTIONS[1],
      id: "tx-other",
      accountId: "acc-1",
      type: "expense" as const,
      amount: 80,
      occurredAt: "2026-12-20T12:00:00Z",
    },
  ];

  const matched = detectInternalTransferPairs(txs);
  assert.equal(matched.has("tx-out"), true);
  assert.equal(matched.has("tx-in"), true);
  assert.equal(matched.has("tx-other"), false);
});

test("projectInvestmentGrowth projeta juros compostos líquidos pós-IR", () => {
  const res = projectInvestmentGrowth({
    principal: 5000,
    monthlyContribution: 500,
    annualRatePct: 14,
    months: 24,
    applyIr: true,
  });

  assert.equal(res.finalInvested, 17000);
  assert.ok(res.finalGross > res.finalNet);
  assert.ok(res.finalNet > res.finalInvested);
  assert.ok(res.estimatedMonthlyPassive > 0);
});

test("buildPortfolioTips identifica saldo parado a 0% CDI e concentração", () => {
  const tips = buildPortfolioTips({
    accounts: [
      {
        id: "chk-idle",
        userId: DEMO_USER_ID,
        name: "Conta Parada",
        institution: "santander",
        type: "checking",
        balance: 2000,
        cdiPercent: 0,
        isProtected: false,
      },
    ],
    totalInvested: 10000,
    topInstitutionPct: 80,
    topInstitutionLabel: "PicPay",
  });

  assert.ok(tips.some((t) => t.id === "idle-cash"));
  assert.ok(tips.some((t) => t.id === "concentration"));
});
