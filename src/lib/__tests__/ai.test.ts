import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { parseModelJson, scrubPII } from "../ai/gemini";
import { buildAiFinancialContext } from "../ai/context";
import {
  DEMO_ACCOUNTS,
  DEMO_CATEGORIES,
  DEMO_GOALS,
  DEMO_RECURRING_BILLS,
  DEMO_TRANSACTIONS,
} from "../../data/demo-data";

test("scrubPII mascara CPF, email e telefone", () => {
  const input =
    "Pix para 123.456.789-00 email teste@exemplo.com tel +55 (11) 99888-7766";
  const out = scrubPII(input);
  assert.equal(out.includes("123.456.789-00"), false);
  assert.equal(out.includes("teste@exemplo.com"), false);
  assert.equal(out.includes("99888-7766"), false);
});

test("parseModelJson remove cercas markdown e valida schema Zod", () => {
  const schema = z.object({
    bullets: z.array(z.string()),
    savingTip: z.string(),
  });

  const raw = '```json\n{"bullets":["Item 1","Item 2","Item 3"],"savingTip":"Economize"}\n```';
  const parsed = parseModelJson(raw, schema);
  assert.equal(parsed.bullets.length, 3);
  assert.equal(parsed.savingTip, "Economize");
});

test("buildAiFinancialContext inclui totais e não expõe CPF", () => {
  const txsWithPii = [
    {
      ...DEMO_TRANSACTIONS[0],
      description: "Pix enviado 123.456.789-00 Mercado Central",
    },
  ];

  const context = buildAiFinancialContext({
    accounts: DEMO_ACCOUNTS,
    transactions: txsWithPii,
    categories: DEMO_CATEGORIES,
    recurringBills: DEMO_RECURRING_BILLS,
    goals: DEMO_GOALS,
    investments: [],
    paydayDay: 5,
    today: new Date("2026-12-18T12:00:00Z"),
  });

  assert.equal(context.includes("Livre para gastar no mês:"), true);
  assert.equal(context.includes("Reserva Blindada:"), true);
  assert.equal(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(context), false);
});
