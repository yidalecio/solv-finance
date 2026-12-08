"use client";

import React, { useState } from "react";
import {
  Bot,
  Check,
  Copy,
  FileUp,
  Landmark,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import {
  estimateMonthlyCdiYield,
  formatBRL,
  parseOfxOrCsv,
} from "@/lib/finance-engine";
import { InstitutionBadge } from "@/components/InstitutionBadge";

export default function BancosPage() {
  const {
    profile,
    couple,
    accounts,
    goals,
    isDemoMode,
    hideValues,
    toggleAccountProtected,
    linkAccountToGoal,
    importTransactionsBatch,
    resetDemoState,
  } = useFinance();

  const [selectedImportAccount, setSelectedImportAccount] = useState(
    accounts[0]?.id ?? ""
  );
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseOfxOrCsv(text, selectedImportAccount, profile.id);
    if (parsed.length === 0) {
      setImportStatus("Nenhuma transação reconhecida neste arquivo OFX/CSV.");
      return;
    }
    const result = await importTransactionsBatch(parsed);
    setImportStatus(
      `Importado com sucesso: ${result.inserted} novos lançamentos (${result.merged} duplicados evitados).`
    );
    e.target.value = "";
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Bancos & Conexões</h1>
          <p className="text-xs text-muted">
            Inter, Santander, PicPay e 99Pay • Cofrinhos, OFX/CSV e pareamento
          </p>
        </div>

        {isDemoMode && (
          <button
            type="button"
            onClick={resetDemoState}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-borderSubtle bg-surface px-3 text-xs font-medium text-muted hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar Demo
          </button>
        )}
      </div>

      {/* Contas e Cofrinhos */}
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
                <p className="font-mono text-lg font-bold tabular-nums text-ink">
                  {formatBRL(acc.balance, hideValues)}
                </p>
              </div>

              {acc.cdiPercent > 0 && (
                <p className="mt-1.5 text-xs text-emeraldAccent">
                  Rende {acc.cdiPercent}% CDI (~+{formatBRL(monthlyYield, hideValues)}/mês)
                </p>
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

      {/* Importador OFX / CSV Funcional */}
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
            value={selectedImportAccount}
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

      {/* Cards de Integração: Casal, Telegram e Open Finance */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-borderSubtle bg-surface p-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <ShieldCheck className="h-4 w-4 text-coupleAccent" />
            Convite do Casal
          </div>
          <p className="mt-1.5 text-xs text-muted">
            Envie este código para sua namorada vincular o iPhone ao mesmo espaço:
          </p>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-canvas px-3 py-2">
            <code className="font-mono text-sm font-bold text-coupleAccent">
              {couple?.inviteCode ?? "CASAL2026"}
            </code>
            <button
              type="button"
              onClick={() => handleCopy("couple", couple?.inviteCode ?? "CASAL2026")}
              aria-label="Copiar código do casal"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-elevated text-muted hover:text-ink"
            >
              {copiedKey === "couple" ? <Check className="h-4 w-4 text-emeraldAccent" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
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

        <div className="rounded-3xl border border-borderSubtle bg-surface p-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Landmark className="h-4 w-4 text-amberAccent" />
            Open Finance (Fase 3)
          </div>
          <p className="mt-1.5 text-xs text-muted">
            Conexão automática via Meu Pluggy para Inter, Santander, PicPay e 99Pay.
          </p>
          <button
            type="button"
            disabled
            className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-borderSubtle bg-elevated text-xs font-semibold text-muted"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Disponível na Fase 3
          </button>
        </div>
      </section>
    </div>
  );
}
