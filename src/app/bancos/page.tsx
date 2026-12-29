"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Bot,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  FileUp,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import {
  detectSubscriptionCandidates,
  estimateMonthlyCdiYield,
  exportTransactionsToCsv,
  formatBRL,
  parseOfxOrCsv,
} from "@/lib/finance-engine";
import { InstitutionBadge } from "@/components/InstitutionBadge";
import { OpenFinanceCard } from "@/components/OpenFinanceCard";
import type { Account, AccountType, Institution } from "@/types/finance";

export default function BancosPage() {
  const {
    profile,
    couple,
    accounts,
    categories,
    transactions,
    goals,
    recurringBills,
    isDemoMode,
    hideValues,
    addAccount,
    updateAccount,
    deleteAccount,
    transferBetweenAccounts,
    payCreditCardBill,
    addRecurringBill,
    deleteRecurringBill,
    toggleBillPaidCurrentMonth,
    toggleAccountProtected,
    linkAccountToGoal,
    importTransactionsBatch,
    createCoupleSpace,
    joinCoupleByCode,
    regenerateCoupleCode,
    resetDemoState,
  } = useFinance();

  const [selectedImportAccount, setSelectedImportAccount] = useState(accounts[0]?.id ?? "");
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [ignoredSubs, setIgnoredSubs] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("solv.ignoredSubscriptions");
      if (raw) setIgnoredSubs(JSON.parse(raw) as string[]);
    } catch {
      // ignore storage error
    }
  }, []);

  const subscriptionCandidates = useMemo(
    () =>
      detectSubscriptionCandidates(transactions, recurringBills).filter(
        (c) => !ignoredSubs.includes(c.key)
      ),
    [transactions, recurringBills, ignoredSubs]
  );

  const handleIgnoreSub = (key: string) => {
    const next = Array.from(new Set([...ignoredSubs, key]));
    setIgnoredSubs(next);
    try {
      localStorage.setItem("solv.ignoredSubscriptions", JSON.stringify(next));
    } catch {
      // ignore storage error
    }
  };

  // Modal Conta (Criar / Editar)
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [accName, setAccName] = useState("");
  const [accInst, setAccInst] = useState<Institution>("inter");
  const [accType, setAccType] = useState<AccountType>("checking");
  const [accBal, setAccBal] = useState("0");
  const [accCdi, setAccCdi] = useState("100");
  const [accProtected, setAccProtected] = useState(false);
  const [accLimit, setAccLimit] = useState("2000");
  const [accCloseDay, setAccCloseDay] = useState("10");
  const [accDueDay, setAccDueDay] = useState("17");

  // Modal Transferência / Pagar Fatura
  const [transferOpen, setTransferOpen] = useState(false);
  const [trFrom, setTrFrom] = useState("");
  const [trTo, setTrTo] = useState("");
  const [trAmt, setTrAmt] = useState("");
  const [trIsCardPay, setTrIsCardPay] = useState(false);

  // Modal Conta Fixa
  const [billOpen, setBillOpen] = useState(false);
  const [subTab, setSubTab] = useState<"accounts" | "bills" | "connect">("accounts");
  const [billTitle, setBillTitle] = useState("");
  const [billAmt, setBillAmt] = useState("");
  const [billDay, setBillDay] = useState("10");

  // Pareamento do Casal
  const [coupleNameInput, setCoupleNameInput] = useState("Nosso Espaço");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [coupleStatus, setCoupleStatus] = useState<string | null>(null);

  const nowMonthKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore
    }
  };

  const openCreateAccount = () => {
    setEditingAccount(null);
    setAccName("");
    setAccInst("inter");
    setAccType("checking");
    setAccBal("0");
    setAccCdi("100");
    setAccProtected(false);
    setAccLimit("2000");
    setAccCloseDay("10");
    setAccDueDay("17");
    setAccModalOpen(true);
  };

  const openEditAccount = (acc: Account) => {
    setEditingAccount(acc);
    setAccName(acc.name);
    setAccInst(acc.institution);
    setAccType(acc.type);
    setAccBal(String(acc.balance));
    setAccCdi(String(acc.cdiPercent));
    setAccProtected(acc.isProtected);
    setAccLimit(String(acc.creditLimit ?? 2000));
    setAccCloseDay(String(acc.closingDay ?? 10));
    setAccDueDay(String(acc.dueDay ?? 17));
    setAccModalOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const balance = parseFloat(accBal.replace(",", ".")) || 0;
    const cdiPercent = parseFloat(accCdi.replace(",", ".")) || 0;
    const payload = {
      name: accName.trim() || "Minha Conta",
      institution: accInst,
      type: accType,
      balance,
      cdiPercent: accType === "savings_pot" ? cdiPercent : 0,
      isProtected: accProtected,
      ...(accType === "credit_card"
        ? {
            creditLimit: parseFloat(accLimit.replace(",", ".")) || 1000,
            closingDay: parseInt(accCloseDay, 10) || 10,
            dueDay: parseInt(accDueDay, 10) || 17,
          }
        : {}),
    };
    if (editingAccount) {
      await updateAccount(editingAccount.id, payload);
    } else {
      await addAccount(payload);
    }
    setAccModalOpen(false);
  };

  const openTransfer = (cardTarget?: Account) => {
    const checking = accounts.find((a) => a.type === "checking") ?? accounts[0];
    setTrFrom(checking?.id ?? "");
    if (cardTarget) {
      setTrTo(cardTarget.id);
      setTrAmt(String(Math.abs(Math.min(0, cardTarget.balance))));
      setTrIsCardPay(true);
    } else {
      const other = accounts.find((a) => a.id !== checking?.id) ?? accounts[0];
      setTrTo(other?.id ?? "");
      setTrAmt("");
      setTrIsCardPay(false);
    }
    setTransferOpen(true);
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(trAmt.replace(",", "."));
    if (!trFrom || !trTo || Number.isNaN(num) || num <= 0) return;
    if (trIsCardPay) {
      await payCreditCardBill(trFrom, trTo, num);
    } else {
      await transferBetweenAccounts(trFrom, trTo, num);
    }
    setTransferOpen(false);
  };

  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(billAmt.replace(",", "."));
    if (!billTitle.trim() || Number.isNaN(num) || num <= 0) return;
    await addRecurringBill({
      title: billTitle.trim(),
      amount: num,
      dueDay: Math.min(31, Math.max(1, parseInt(billDay, 10) || 10)),
      scope: "personal",
    });
    setBillTitle("");
    setBillAmt("");
    setBillOpen(false);
  };

  const handleExportCsv = () => {
    const csv = exportTransactionsToCsv(transactions, accounts, categories);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `solv-extrato-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetAcc = selectedImportAccount || accounts[0]?.id || "";
    const text = await file.text();
    const parsed = parseOfxOrCsv(text, targetAcc, profile.id);
    if (parsed.length === 0) {
      setImportStatus("Nenhuma transação reconhecida neste arquivo OFX/CSV.");
      return;
    }
    const result = await importTransactionsBatch(parsed);
    setImportStatus(
      `Importado: ${result.inserted} novos lançamentos (${result.merged} duplicados evitados).`
    );
    e.target.value = "";
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Bancos & Conexões</h1>
          <p className="text-xs text-muted">
            Contas, cofrinhos, cartões, contas fixas e pareamento do casal
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openCreateAccount}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emeraldAccent px-3.5 text-xs font-bold text-slate-950"
          >
            <Plus className="h-4 w-4" />
            Nova Conta
          </button>
          {accounts.length >= 2 && (
            <button
              type="button"
              onClick={() => openTransfer()}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-borderSubtle bg-surface px-3 text-xs font-semibold text-ink"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-emeraldAccent" />
              Transferir
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-borderSubtle bg-surface px-3 text-xs font-semibold text-muted hover:text-ink"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </button>
          {isDemoMode && (
            <button
              type="button"
              onClick={resetDemoState}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-borderSubtle bg-surface px-3 text-xs font-medium text-muted hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar Demo
            </button>
          )}
        </div>
      </div>

      {/* Sub-abas de Bancos */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-borderSubtle bg-surface p-1">
        {(
          [
            { id: "accounts", label: "Contas & Cartões" },
            { id: "bills", label: "Fixas & Assinaturas" },
            { id: "connect", label: "Open Finance & Importar" },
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

      {subTab === "accounts" && (
      <>
      {/* Atalho para a aba dedicada de Investimentos */}
      <Link
        href="/investimentos"
        className="flex items-center justify-between gap-3 rounded-2xl border border-emeraldAccent/25 bg-emeraldAccent/10 px-4 py-3 text-xs font-semibold text-emeraldAccent transition-colors hover:bg-emeraldAccent/15"
      >
        <span>Carteira de investimentos, simulador e projeções têm aba própria agora</span>
        <span className="shrink-0 font-bold">Abrir →</span>
      </Link>

      {/* Contas e Cofrinhos */}
      {accounts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-borderSubtle bg-surface p-8 text-center">
          <p className="text-sm font-semibold text-ink">Nenhuma conta cadastrada ainda</p>
          <p className="mt-1 text-xs text-muted">
            Toque em <strong>+ Nova Conta</strong> acima para adicionar Inter, Santander, PicPay ou 99Pay.
          </p>
        </div>
      ) : (
        <section className="grid gap-3 sm:grid-cols-2">
          {accounts.map((acc) => {
            const monthlyYield =
              acc.cdiPercent > 0
                ? estimateMonthlyCdiYield(Math.max(0, acc.balance), acc.cdiPercent)
                : 0;

            return (
              <article
                key={acc.id}
                className="rounded-3xl border border-borderSubtle bg-surface p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <InstitutionBadge institution={acc.institution} />
                    <h2 className="mt-2 text-sm font-bold text-ink">{acc.name}</h2>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-lg font-bold tabular-nums text-ink">
                      {formatBRL(acc.balance, hideValues)}
                    </p>
                    <div className="mt-1 flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openEditAccount(acc)}
                        aria-label={`Editar ${acc.name}`}
                        className="rounded-lg bg-elevated p-1.5 text-muted hover:text-ink"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteAccount(acc.id)}
                        aria-label={`Excluir ${acc.name}`}
                        className="rounded-lg bg-elevated p-1.5 text-muted hover:text-coralAccent"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {acc.cdiPercent > 0 && (
                  <p className="mt-1.5 text-xs text-emeraldAccent">
                    Rende {acc.cdiPercent}% CDI (~+{formatBRL(monthlyYield, hideValues)}/mês)
                  </p>
                )}

                {acc.type === "credit_card" && (
                  <div className="mt-2 flex items-center justify-between text-xs text-muted">
                    <span>
                      Fecha dia {acc.closingDay ?? "-"} • Vence dia {acc.dueDay ?? "-"}
                    </span>
                    <button
                      type="button"
                      onClick={() => openTransfer(acc)}
                      className="flex items-center gap-1 rounded-lg bg-amberAccent/15 px-2.5 py-1 font-semibold text-amberAccent"
                    >
                      <CreditCard className="h-3 w-3" />
                      Pagar Fatura
                    </button>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-borderSubtle pt-3">
                  <button
                    type="button"
                    onClick={() => toggleAccountProtected(acc.id)}
                    className={`flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold ${
                      acc.isProtected
                        ? "bg-emeraldAccent/15 text-emeraldAccent"
                        : "bg-elevated text-muted hover:text-ink"
                    }`}
                  >
                    {acc.isProtected ? (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        Reserva Blindada
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3.5 w-3.5" />
                        Saldo Livre
                      </>
                    )}
                  </button>

                  {acc.type === "savings_pot" && (
                    <select
                      aria-label={`Vincular ${acc.name} a uma meta do casal`}
                      value={acc.linkedGoalId ?? ""}
                      onChange={(e) =>
                        linkAccountToGoal(acc.id, e.target.value || undefined)
                      }
                      className="min-h-[38px] flex-1 rounded-xl border border-borderSubtle bg-canvas px-2.5 text-xs text-ink"
                    >
                      <option value="">Sem vínculo com meta</option>
                      {goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          Meta: {g.emoji} {g.title}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
      </>
      )}

      {/* Assinaturas detectadas */}
      {subTab === "bills" && (
      <>
      {subscriptionCandidates.length > 0 && (
        <section className="rounded-3xl border border-indigo-500/30 bg-indigo-500/5 p-5">
          <div className="mb-3 flex items-center gap-2">
            <Repeat className="h-5 w-5 text-indigo-400" />
            <div>
              <h2 className="text-base font-bold">Assinaturas detectadas</h2>
              <p className="text-xs text-muted">
                Cobranças recorrentes encontradas nos seus extratos
              </p>
            </div>
          </div>
          <ul className="divide-y divide-borderSubtle">
            {subscriptionCandidates.map((cand) => {
              const acc = accounts.find((a) => a.id === cand.accountId);
              const isCard = acc?.type === "credit_card";
              const subsCatId = categories.find(
                (c) => c.name.toLowerCase() === "assinaturas"
              )?.id;

              return (
                <li
                  key={cand.key}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-semibold text-ink">{cand.title}</p>
                      {isCard && (
                        <span className="rounded-full bg-amberAccent/15 px-2 py-0.5 text-[10px] font-semibold text-amberAccent">
                          no cartão
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted">
                      <span className="font-mono font-semibold text-ink">
                        {formatBRL(cand.amount, hideValues)}
                      </span>{" "}
                      • dia ~{cand.dueDay} • {cand.occurrences} meses
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void addRecurringBill({
                          title: cand.title,
                          amount: cand.amount,
                          dueDay: cand.dueDay,
                          categoryId: subsCatId,
                          accountId: cand.accountId,
                          scope: "personal",
                        })
                      }
                      className="rounded-xl bg-emeraldAccent px-3 py-1.5 text-[11px] font-bold text-slate-950"
                    >
                      Adicionar como conta fixa
                    </button>
                    <button
                      type="button"
                      onClick={() => handleIgnoreSub(cand.key)}
                      className="rounded-xl border border-borderSubtle bg-surface px-2.5 py-1.5 text-[11px] font-medium text-muted hover:text-ink"
                    >
                      Ignorar
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Contas Fixas do Mês */}
      <section className="rounded-3xl border border-borderSubtle bg-surface p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-amberAccent" />
            <h2 className="text-base font-bold">Contas Fixas Recorrentes</h2>
          </div>
          <button
            type="button"
            onClick={() => setBillOpen(true)}
            className="flex min-h-[38px] items-center gap-1 rounded-xl border border-borderSubtle bg-elevated px-3 text-xs font-semibold text-ink"
          >
            <Plus className="h-3.5 w-3.5 text-emeraldAccent" />
            Nova Conta Fixa
          </button>
        </div>

        {recurringBills.length === 0 ? (
          <p className="text-xs text-muted">Nenhuma conta fixa cadastrada.</p>
        ) : (
          <ul className="divide-y divide-borderSubtle">
            {recurringBills.map((bill) => {
              const paidThisMonth = bill.lastPaidMonth === nowMonthKey;
              return (
                <li key={bill.id} className="flex items-center justify-between gap-2 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleBillPaidCurrentMonth(bill.id)}
                    className="flex items-center gap-2.5 text-left"
                  >
                    <CheckCircle2
                      className={`h-5 w-5 ${
                        paidThisMonth ? "text-emeraldAccent" : "text-muted"
                      }`}
                    />
                    <div>
                      <p className={`text-sm font-semibold ${paidThisMonth ? "line-through text-muted" : "text-ink"}`}>
                        {bill.title}
                      </p>
                      <p className="text-[11px] text-muted">
                        Vence todo dia {bill.dueDay} {paidThisMonth ? "• Paga neste mês" : ""}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold tabular-nums">
                      {formatBRL(bill.amount, hideValues)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteRecurringBill(bill.id)}
                      aria-label={`Excluir ${bill.title}`}
                      className="rounded-lg p-1.5 text-muted hover:text-coralAccent"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      </>
      )}

      {/* Importador OFX / CSV Funcional */}
      {subTab === "connect" && (
      <>
      <OpenFinanceCard />

      <section className="rounded-3xl border border-borderSubtle bg-surface p-5">
        <div className="mb-2 flex items-center gap-2">
          <FileUp className="h-5 w-5 text-emeraldAccent" />
          <h2 className="text-base font-bold">Importar Extrato (OFX ou CSV)</h2>
        </div>
        <p className="text-xs text-muted">
          Funciona offline no navegador com proteção anti-duplicidade para Inter, Santander e PicPay.
        </p>

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
          <select
            aria-label="Conta de destino da importação"
            value={selectedImportAccount || accounts[0]?.id || ""}
            onChange={(e) => setSelectedImportAccount(e.target.value)}
            className="min-h-[44px] rounded-xl border border-borderSubtle bg-canvas px-3 text-sm text-ink"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-emeraldAccent px-4 text-xs font-bold text-slate-950">
            <FileUp className="h-4 w-4" />
            Selecionar arquivo .OFX / .CSV
            <input
              type="file"
              accept=".ofx,.csv,.txt"
              onChange={handleFileImport}
              className="hidden"
            />
          </label>
        </div>

        {importStatus && (
          <p role="status" className="mt-3 rounded-xl bg-emeraldAccent/10 px-3 py-2 text-xs text-emeraldAccent">
            {importStatus}
          </p>
        )}
      </section>

      {/* Cards de Integração: Casal (Real RPC), Telegram e Open Finance */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-borderSubtle bg-surface p-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <ShieldCheck className="h-4 w-4 text-coupleAccent" />
            Espaço do Casal
          </div>

          {couple ? (
            <>
              <p className="mt-1.5 text-xs text-muted">
                Código seguro (máx. 2 pessoas) para vincular o celular do parceiro(a):
              </p>
              <div className="mt-3 flex items-center justify-between rounded-xl bg-canvas px-3 py-2">
                <code className="font-mono text-sm font-bold text-coupleAccent">
                  {couple.inviteCode}
                </code>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => handleCopy("couple", couple.inviteCode)}
                    aria-label="Copiar código do casal"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-elevated text-muted hover:text-ink"
                  >
                    {copiedKey === "couple" ? (
                      <Check className="h-4 w-4 text-emeraldAccent" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={regenerateCoupleCode}
                    aria-label="Gerar novo código do casal"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-elevated text-muted hover:text-ink"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="mt-2 space-y-2.5">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={coupleNameInput}
                  onChange={(e) => setCoupleNameInput(e.target.value)}
                  placeholder="Nome do espaço"
                  className="w-full rounded-xl border border-borderSubtle bg-canvas px-2.5 py-2 text-xs text-ink"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await createCoupleSpace(coupleNameInput);
                      setCoupleStatus("Espaço criado!");
                    } catch (err) {
                      setCoupleStatus(err instanceof Error ? err.message : "Erro ao criar");
                    }
                  }}
                  className="shrink-0 rounded-xl bg-coupleAccent px-3 text-xs font-bold text-white"
                >
                  Criar
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  placeholder="Código do parceiro"
                  className="w-full rounded-xl border border-borderSubtle bg-canvas px-2.5 py-2 font-mono text-xs uppercase text-ink"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await joinCoupleByCode(joinCodeInput);
                      setCoupleStatus("Conectado ao espaço!");
                    } catch (err) {
                      setCoupleStatus(err instanceof Error ? err.message : "Código inválido");
                    }
                  }}
                  className="shrink-0 rounded-xl border border-coupleAccent/40 bg-coupleAccent/15 px-3 text-xs font-bold text-coupleAccent"
                >
                  Entrar
                </button>
              </div>
              {coupleStatus && <p className="text-[11px] text-amberAccent">{coupleStatus}</p>}
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-borderSubtle bg-surface p-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Bot className="h-4 w-4 text-emeraldAccent" />
            Bot Telegram (Fase 2)
          </div>
          <p className="mt-1.5 text-xs text-muted">
            Código pessoal para parear com o bot e lançar por texto, áudio ou foto:
          </p>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-canvas px-3 py-2">
            <code className="font-mono text-sm font-bold text-emeraldAccent">
              /vincular {profile.telegramLinkCode}
            </code>
            <button
              type="button"
              onClick={() => handleCopy("tg", `/vincular ${profile.telegramLinkCode}`)}
              aria-label="Copiar comando do Telegram"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-elevated text-muted hover:text-ink"
            >
              {copiedKey === "tg" ? <Check className="h-4 w-4 text-emeraldAccent" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </section>
      </>
      )}

      {/* Modal Criar/Editar Conta */}
      {accModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Conta bancária">
          <div className="w-full max-w-md rounded-t-3xl border border-borderSubtle bg-surface p-5 sm:rounded-3xl safe-bottom">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">{editingAccount ? "Editar Conta" : "Nova Conta / Cofrinho"}</h3>
              <button type="button" onClick={() => setAccModalOpen(false)} aria-label="Fechar" className="flex h-10 w-10 items-center justify-center rounded-xl bg-elevated text-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAccount} className="space-y-3">
              <div>
                <label htmlFor="ac-name" className="mb-1 block text-xs text-muted">Nome da Conta</label>
                <input id="ac-name" type="text" required value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="Ex: Inter Conta, PicPay Reserva" className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ac-inst" className="mb-1 block text-xs text-muted">Banco</label>
                  <select id="ac-inst" value={accInst} onChange={(e) => setAccInst(e.target.value as Institution)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink">
                    <option value="inter">Inter</option>
                    <option value="santander">Santander</option>
                    <option value="picpay">PicPay</option>
                    <option value="99pay">99Pay</option>
                    <option value="nubank">Nubank</option>
                    <option value="other">Outro</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ac-type" className="mb-1 block text-xs text-muted">Tipo</label>
                  <select id="ac-type" value={accType} onChange={(e) => setAccType(e.target.value as AccountType)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink">
                    <option value="checking">Conta Corrente</option>
                    <option value="savings_pot">Cofrinho / CDB</option>
                    <option value="credit_card">Cartão de Crédito</option>
                    <option value="cash">Espécie</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ac-bal" className="mb-1 block text-xs text-muted">
                    {accType === "credit_card" ? "Fatura atual (negativa)" : "Saldo atual (R$)"}
                  </label>
                  <input id="ac-bal" type="text" inputMode="decimal" required value={accBal} onChange={(e) => setAccBal(e.target.value)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink" />
                </div>
                {accType === "savings_pot" && (
                  <div>
                    <label htmlFor="ac-cdi" className="mb-1 block text-xs text-muted">% do CDI</label>
                    <input id="ac-cdi" type="text" inputMode="decimal" value={accCdi} onChange={(e) => setAccCdi(e.target.value)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink" />
                  </div>
                )}
                {accType === "credit_card" && (
                  <div>
                    <label htmlFor="ac-lim" className="mb-1 block text-xs text-muted">Limite (R$)</label>
                    <input id="ac-lim" type="text" inputMode="decimal" value={accLimit} onChange={(e) => setAccLimit(e.target.value)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink" />
                  </div>
                )}
              </div>
              {accType === "credit_card" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ac-close" className="mb-1 block text-xs text-muted">Dia Fechamento</label>
                    <input id="ac-close" type="number" min={1} max={31} value={accCloseDay} onChange={(e) => setAccCloseDay(e.target.value)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink" />
                  </div>
                  <div>
                    <label htmlFor="ac-due" className="mb-1 block text-xs text-muted">Dia Vencimento</label>
                    <input id="ac-due" type="number" min={1} max={31} value={accDueDay} onChange={(e) => setAccDueDay(e.target.value)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink" />
                  </div>
                </div>
              )}
              <label className="flex items-center gap-2 rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-xs">
                <input type="checkbox" checked={accProtected} onChange={(e) => setAccProtected(e.target.checked)} />
                <span>Marcar como <strong>Reserva Blindada 🔒</strong> (fora do saldo livre)</span>
              </label>
              <button type="submit" className="min-h-[48px] w-full rounded-2xl bg-emeraldAccent px-4 py-3 text-sm font-bold text-slate-950">
                {editingAccount ? "Salvar Conta" : "Criar Conta"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Transferência / Pagar Fatura */}
      {transferOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Transferência">
          <div className="w-full max-w-md rounded-t-3xl border border-borderSubtle bg-surface p-5 sm:rounded-3xl safe-bottom">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">{trIsCardPay ? "Pagar Fatura do Cartão" : "Transferência entre Contas"}</h3>
              <button type="button" onClick={() => setTransferOpen(false)} aria-label="Fechar" className="flex h-10 w-10 items-center justify-center rounded-xl bg-elevated text-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleTransferSubmit} className="space-y-3">
              <div>
                <label htmlFor="tr-from" className="mb-1 block text-xs text-muted">Sai de</label>
                <select id="tr-from" value={trFrom} onChange={(e) => setTrFrom(e.target.value)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink">
                  {accounts.filter((a) => a.type !== "credit_card").map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tr-to" className="mb-1 block text-xs text-muted">Vai para</label>
                <select id="tr-to" value={trTo} onChange={(e) => setTrTo(e.target.value)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink">
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tr-amt" className="mb-1 block text-xs text-muted">Valor (R$)</label>
                <input id="tr-amt" type="text" inputMode="decimal" required value={trAmt} onChange={(e) => setTrAmt(e.target.value)} placeholder="0,00" className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink" />
              </div>
              <button type="submit" className="min-h-[48px] w-full rounded-2xl bg-emeraldAccent px-4 py-3 text-sm font-bold text-slate-950">
                Confirmar
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nova Conta Fixa */}
      {billOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Nova conta fixa">
          <div className="w-full max-w-md rounded-t-3xl border border-borderSubtle bg-surface p-5 sm:rounded-3xl safe-bottom">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">Nova Conta Fixa</h3>
              <button type="button" onClick={() => setBillOpen(false)} aria-label="Fechar" className="flex h-10 w-10 items-center justify-center rounded-xl bg-elevated text-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddBill} className="space-y-3">
              <div>
                <label htmlFor="bl-title" className="mb-1 block text-xs text-muted">Nome da conta</label>
                <input id="bl-title" type="text" required value={billTitle} onChange={(e) => setBillTitle(e.target.value)} placeholder="Ex: Internet, Energia" className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bl-amt" className="mb-1 block text-xs text-muted">Valor (R$)</label>
                  <input id="bl-amt" type="text" inputMode="decimal" required value={billAmt} onChange={(e) => setBillAmt(e.target.value)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink" />
                </div>
                <div>
                  <label htmlFor="bl-day" className="mb-1 block text-xs text-muted">Dia Vencimento</label>
                  <input id="bl-day" type="number" min={1} max={31} required value={billDay} onChange={(e) => setBillDay(e.target.value)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink" />
                </div>
              </div>
              <button type="submit" className="min-h-[48px] w-full rounded-2xl bg-emeraldAccent px-4 py-3 text-sm font-bold text-slate-950">
                Salvar Conta Fixa
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
