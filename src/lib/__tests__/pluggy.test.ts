import test from "node:test";
import assert from "node:assert/strict";
import {
  formatInstitutionLabel,
  mapPluggyAccountType,
  mapPluggyCategoryName,
  mapPluggyInstitution,
  mapPluggyTransaction,
} from "../pluggy";

test("mapPluggyInstitution mapeia bancos brasileiros corretamente", () => {
  assert.equal(mapPluggyInstitution("Banco Inter"), "inter");
  assert.equal(mapPluggyInstitution("Santander Brasil"), "santander");
  assert.equal(mapPluggyInstitution("PicPay"), "picpay");
  assert.equal(mapPluggyInstitution("99Pay"), "99pay");
  assert.equal(mapPluggyInstitution("Nubank"), "nubank");
  assert.equal(mapPluggyInstitution("Banco XYZ"), "other");
});

test("mapPluggyAccountType identifica conta corrente, cofrinho e cartão", () => {
  assert.equal(mapPluggyAccountType("CREDIT", "CREDIT_CARD"), "credit_card");
  assert.equal(mapPluggyAccountType("BANK", "SAVINGS_ACCOUNT"), "savings_pot");
  assert.equal(mapPluggyAccountType("BANK", "CHECKING_ACCOUNT"), "checking");
});

test("mapPluggyTransaction normaliza débito, crédito e externalId", () => {
  const debit = mapPluggyTransaction(
    {
      id: "pluggy-tx-1",
      accountId: "acc-1",
      description: "Padaria Central",
      amount: -24.5,
      date: "2026-12-14T10:00:00Z",
      type: "DEBIT",
      paymentData: { paymentMethod: "PIX" },
    },
    "local-acc-1",
    "checking"
  );

  assert.equal(debit.type, "expense");
  assert.equal(debit.amount, 24.5);
  assert.equal(debit.externalId, "pluggy-tx-1");
  assert.equal(debit.source, "pluggy");
  assert.equal(debit.paymentMethod, "pix");

  const credit = mapPluggyTransaction(
    {
      id: "pluggy-tx-2",
      accountId: "acc-1",
      description: "Transferência recebida",
      amount: 500,
      date: "2026-12-14T11:00:00Z",
      type: "CREDIT",
    },
    "local-acc-1",
    "checking"
  );

  assert.equal(credit.type, "income");
  assert.equal(credit.amount, 500);
});

test("mapPluggyTransaction detecta Same person transfer e mapeia categorias", () => {
  const ownTransfer = mapPluggyTransaction(
    {
      id: "pluggy-tx-3",
      accountId: "acc-1",
      description: "Pix enviado - Francisco Idalecio",
      amount: -200,
      date: "2026-12-14T12:00:00Z",
      type: "DEBIT",
      category: "Same person transfer",
    },
    "local-acc-1",
    "checking"
  );

  assert.equal(ownTransfer.type, "transfer");
  assert.equal(ownTransfer.suggestedCategoryName, null);

  assert.equal(mapPluggyCategoryName("Eating out"), "Alimentação");
  assert.equal(mapPluggyCategoryName("Groceries"), "Alimentação");
  assert.equal(mapPluggyCategoryName("Shopping"), "Compras");
  assert.equal(mapPluggyCategoryName("Healthcare"), "Saúde");
  assert.equal(mapPluggyCategoryName("Proceeds interests and dividends"), "Salário & Renda");
  assert.equal(formatInstitutionLabel("picpay", "MeuPluggy"), "PicPay");
});
