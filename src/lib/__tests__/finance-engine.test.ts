import assert from "node:assert/strict";
import test from "node:test";
import {
  buildInstallmentProjection,
  calculateFreeToSpend,
  calculateGoalProjection,
  estimateMonthlyCdiYield,
  parseOfxOrCsv,
  parseQuickEntryLocal,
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

  // Conta corrente livre = 1450; contas fixas pendentes (dia 15 e 20 >= 8) = 150 -> 1300
  // A Reserva Blindada (6000) NÃO pode entrar no freeToSpend!
  assert.equal(summary.protectedTotal, 6000);
  assert.equal(summary.freeToSpend, 1300);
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
