"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Clock, Heart, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import {
  calculateCoupleSettlement,
  calculateGoalProjection,
  formatBRL,
} from "@/lib/finance-engine";
import { QuickAddSheet } from "@/components/QuickAddSheet";
import { UserAvatar } from "@/components/UserAvatar";
import type { SharedGoal } from "@/types/finance";

export default function CouplePage() {
  const {
    profile,
    couple,
    goals,
    contributions,
    transactions,
    hideValues,
    addGoal,
    updateGoal,
    deleteGoal,
    confirmPendingContribution,
    toggleContributionReaction,
    settleCoupleBalance,
    createCoupleSpace,
    joinCoupleByCode,
  } = useFinance();

  const [subTab, setSubTab] = useState<"goals" | "split">("goals");
  const [depositGoalId, setDepositGoalId] = useState<string | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SharedGoal | null>(null);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalEmoji, setGoalEmoji] = useState("🎯");
  const [goalTarget, setGoalTarget] = useState("");

  const [coupleName, setCoupleName] = useState("Minhas Metas");
  const [inviteInput, setInviteInput] = useState("");
  const [coupleMsg, setCoupleMsg] = useState<string | null>(null);

  const totalCoupleSaved = useMemo(
    () =>
      contributions
        .filter((c) => c.status === "confirmed")
        .reduce((sum, c) => sum + c.amount, 0),
    [contributions]
  );

  const settlement = useMemo(
    () => calculateCoupleSettlement(transactions, profile.id),
    [transactions, profile.id]
  );

  const sharedExpenses = useMemo(
    () => transactions.filter((t) => t.scope === "shared" && t.type === "expense"),
    [transactions]
  );

  const openNewGoal = () => {
    setEditingGoal(null);
    setGoalTitle("");
    setGoalEmoji("🎯");
    setGoalTarget("");
    setGoalModalOpen(true);
  };

  const openEditGoal = (goal: SharedGoal) => {
    setEditingGoal(goal);
    setGoalTitle(goal.title);
    setGoalEmoji(goal.emoji);
    setGoalTarget(String(goal.targetAmount));
    setGoalModalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(goalTarget.replace(",", "."));
    if (!goalTitle.trim() || Number.isNaN(numeric) || numeric <= 0) return;
    if (editingGoal) {
      await updateGoal(editingGoal.id, {
        title: goalTitle.trim(),
        emoji: goalEmoji || "🎯",
        targetAmount: numeric,
      });
    } else {
      await addGoal(goalTitle.trim(), goalEmoji || "🎯", numeric);
    }
    setGoalModalOpen(false);
  };

  if (!couple) {
    return (
      <div className="space-y-5">
        <section className="rounded-3xl border border-emeraldAccent/30 bg-surface p-6">
          <h1 className="text-xl font-bold">Metas &amp; Cofrinhos</h1>
          <p className="mt-1 text-xs text-muted">
            Crie seus objetivos pessoais agora em 1 toque. Se quiser, você também pode compartilhar metas com alguém usando um código de convite.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-borderSubtle bg-canvas p-4">
              <h2 className="text-sm font-bold">1. Uso Pessoal (ou Criar Espaço)</h2>
              <input
                type="text"
                value={coupleName}
                onChange={(e) => setCoupleName(e.target.value)}
                placeholder="Ex.: Minhas Metas"
                className="mt-3 w-full rounded-xl border border-borderSubtle bg-surface px-3 py-2.5 text-base text-ink"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await createCoupleSpace(coupleName || "Minhas Metas");
                  } catch (err) {
                    setCoupleMsg(err instanceof Error ? err.message : "Erro ao criar metas");
                  }
                }}
                className="mt-3 min-h-[44px] w-full rounded-xl bg-emeraldAccent text-xs font-bold text-slate-950"
              >
                Ativar Minhas Metas
              </button>
            </div>

            <div className="rounded-2xl border border-borderSubtle bg-canvas p-4">
              <h2 className="text-sm font-bold">2. Modo Compartilhado (Opcional)</h2>
              <input
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Código de convite (Ex: A1B2C3D4)"
                className="mt-3 w-full rounded-xl border border-borderSubtle bg-surface px-3 py-2.5 font-mono text-base uppercase text-ink"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await joinCoupleByCode(inviteInput);
                  } catch (err) {
                    setCoupleMsg(err instanceof Error ? err.message : "Código inválido");
                  }
                }}
                className="mt-3 min-h-[44px] w-full rounded-xl border border-coupleAccent/40 bg-coupleAccent/15 text-xs font-bold text-coupleAccent"
              >
                Entrar em Espaço Compartilhado
              </button>
            </div>
          </div>

          {coupleMsg && (
            <p role="status" className="mt-3 rounded-xl bg-amberAccent/15 px-3 py-2 text-xs text-amberAccent">
              {coupleMsg}
            </p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header do Casal */}
      <section className="rounded-3xl border border-coupleAccent/30 bg-gradient-to-br from-coupleAccent/15 via-surface to-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex -space-x-2">
              <UserAvatar
                fullName={profile.fullName}
                avatarValue={profile.avatarEmoji}
                size="md"
              />
              {couple.partnerName && couple.partnerName !== "Parceiro(a)" && (
                <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-surface bg-coupleAccent/20 text-xs font-bold text-coupleAccent">
                  {couple.partnerName.slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>
            <div>
              <h1 className="text-lg font-bold">{couple.name}</h1>
              <p className="text-xs text-muted">
                Cofrinhos pessoais ou compartilhados • código{" "}
                <span className="font-semibold text-ink">{couple.inviteCode}</span>
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="text-[11px] text-muted">Total acumulado</p>
            <p className="text-2xl font-bold tabular-nums text-coupleAccent">
              {formatBRL(totalCoupleSaved, hideValues)}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-canvas/60 p-1">
          <button
            type="button"
            onClick={() => setSubTab("goals")}
            className={`min-h-[44px] rounded-xl text-xs font-semibold ${
              subTab === "goals" ? "bg-surface text-ink shadow-sm" : "text-muted"
            }`}
          >
            Metas &amp; Cofrinhos ({goals.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("split")}
            className={`min-h-[44px] rounded-xl text-xs font-semibold ${
              subTab === "split" ? "bg-surface text-ink shadow-sm" : "text-muted"
            }`}
          >
            Dividir Contas
          </button>
        </div>
      </section>

      {subTab === "goals" ? (
        <>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Objetivos do Casal</h2>
            <button
              type="button"
              onClick={openNewGoal}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-borderSubtle bg-surface px-3.5 text-xs font-semibold text-ink hover:border-coupleAccent/50"
            >
              <Plus className="h-4 w-4 text-coupleAccent" />
              Nova Meta
            </button>
          </div>

          {goals.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-borderSubtle bg-surface p-8 text-center text-xs text-muted">
              Nenhuma meta criada ainda. Crie <strong>Casamento 💍</strong> ou <strong>Viagens ✈️</strong> acima!
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {goals.map((goal) => {
                const proj = calculateGoalProjection(goal, contributions, profile.id);
                const ownerPct =
                  proj.totalSaved > 0
                    ? Math.round((proj.ownerAmount / proj.totalSaved) * 100)
                    : 50;

                return (
                  <article
                    key={goal.id}
                    className={`rounded-3xl border border-borderSubtle bg-gradient-to-br ${goal.coverGradient} bg-surface p-5`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl">{goal.emoji}</span>
                        <div>
                          <h3 className="text-base font-bold">{goal.title}</h3>
                          <p className="text-[11px] text-muted">
                            Previsão: {proj.estimatedCompletionLabel}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-surface/90 px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-coupleAccent">
                          {proj.progressPercent}%
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditGoal(goal)}
                          aria-label={`Editar ${goal.title}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface/80 text-muted hover:text-ink"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteGoal(goal.id)}
                          aria-label={`Excluir ${goal.title}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface/80 text-muted hover:text-coralAccent"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="flex items-baseline justify-between text-sm">
                        <span className="font-mono text-lg font-bold tabular-nums">
                          {formatBRL(proj.totalSaved, hideValues)}
                        </span>
                        <span className="font-mono text-xs text-muted tabular-nums">
                          de {formatBRL(goal.targetAmount, hideValues)}
                        </span>
                      </div>

                      <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-canvas/80">
                        <div
                          className="h-full bg-emeraldAccent transition-all"
                          style={{
                            width: `${(proj.progressPercent * ownerPct) / 100}%`,
                          }}
                        />
                        <div
                          className="h-full bg-coupleAccent transition-all"
                          style={{
                            width: `${(proj.progressPercent * (100 - ownerPct)) / 100}%`,
                          }}
                        />
                      </div>

                      {/* Marcos visuais de conquista */}
                      <div className="mt-2 flex items-center gap-1.5">
                        {[25, 50, 75, 100].map((m) => {
                          const hit = proj.progressPercent >= m;
                          return (
                            <span
                              key={m}
                              className={`flex-1 rounded-md py-0.5 text-center text-[10px] font-bold tabular-nums ${
                                hit
                                  ? "bg-emeraldAccent/20 text-emeraldAccent"
                                  : "bg-canvas/60 text-muted/60"
                              }`}
                            >
                              {hit ? `✓ ${m}%` : `${m}%`}
                            </span>
                          );
                        })}
                      </div>

                      <div className="mt-2 flex justify-between text-[11px] text-muted">
                        <span className="text-emeraldAccent">
                          Você: {formatBRL(proj.ownerAmount, hideValues)}
                        </span>
                        <span className="text-coupleAccent">
                          {couple.partnerName}: {formatBRL(proj.partnerAmount, hideValues)}
                        </span>
                      </div>
                    </div>

                    {proj.pendingReviewCount > 0 && (
                      <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-amberAccent/15 px-3 py-1.5 text-[11px] text-amberAccent">
                        <Clock className="h-3.5 w-3.5" />
                        {proj.pendingReviewCount} depósito detectado aguardando confirmação
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setDepositGoalId(goal.id)}
                      className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-surface/90 border border-borderSubtle text-xs font-bold text-ink transition-transform active:scale-[0.98] hover:border-coupleAccent/50"
                    >
                      <Plus className="h-4 w-4 text-coupleAccent" />
                      Depositar em {goal.title}
                    </button>
                  </article>
                );
              })}
            </div>
          )}

          {/* Timeline de Aportes */}
          <section className="rounded-3xl border border-borderSubtle bg-surface p-4 sm:p-5">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
              <Heart className="h-4 w-4 text-coupleAccent" />
              Timeline de Aportes
            </h2>

            {contributions.length === 0 ? (
              <p className="text-xs text-muted">Nenhum depósito registrado ainda.</p>
            ) : (
              <div className="space-y-3">
                {contributions.map((item) => {
                  const goal = goals.find((g) => g.id === item.goalId);
                  const isPending = item.status === "pending_review";

                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-3.5 ${
                        isPending
                          ? "border-amberAccent/40 bg-amberAccent/5"
                          : "border-borderSubtle bg-canvas/50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-ink">
                            {item.userName} depositou em {goal?.emoji} {goal?.title}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            Guardado em: <strong className="text-ink/80">{item.bankLabel}</strong>
                            {item.note ? ` • ${item.note}` : ""}
                          </p>
                        </div>
                        <p className="font-mono text-sm font-bold tabular-nums text-emeraldAccent">
                          +{formatBRL(item.amount, hideValues)}
                        </p>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex gap-1.5">
                          {["❤️", "🎉", "🔥"].map((emoji) => {
                            const count = item.reactions[emoji]?.length ?? 0;
                            const reacted = item.reactions[emoji]?.includes(profile.id);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => toggleContributionReaction(item.id, emoji)}
                                className={`min-h-[34px] rounded-full border px-2.5 text-xs ${
                                  reacted
                                    ? "border-coupleAccent/50 bg-coupleAccent/15 text-ink"
                                    : "border-borderSubtle bg-surface text-muted"
                                }`}
                              >
                                {emoji} {count > 0 ? count : ""}
                              </button>
                            );
                          })}
                        </div>

                        {isPending && (
                          <button
                            type="button"
                            onClick={() => confirmPendingContribution(item.id)}
                            className="flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amberAccent px-3 text-xs font-bold text-slate-950"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirmar aporte
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : (
        /* Sub-aba Dividir Contas */
        <section className="space-y-4">
          <div className="rounded-3xl border border-borderSubtle bg-surface p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Users className="h-4 w-4 text-coupleAccent" />
                  Acerto do Mês (com divisão flexível)
                </div>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums">
                  {settlement.netBalanceForOwner === 0
                    ? "Tudo quitado entre vocês!"
                    : settlement.netBalanceForOwner > 0
                      ? `${couple.partnerName} te deve ${formatBRL(settlement.netBalanceForOwner, hideValues)}`
                      : `Você deve ${formatBRL(Math.abs(settlement.netBalanceForOwner), hideValues)}`}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Total em despesas compartilhadas: {formatBRL(settlement.sharedTotal, hideValues)}
                </p>
              </div>

              {settlement.netBalanceForOwner !== 0 && (
                <button
                  type="button"
                  onClick={() =>
                    settleCoupleBalance(
                      Math.abs(settlement.netBalanceForOwner),
                      "Acerto de despesas do casal"
                    )
                  }
                  className="min-h-[44px] rounded-xl bg-emeraldAccent px-3.5 text-xs font-bold text-slate-950"
                >
                  Registrar Acerto
                </button>
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-borderSubtle bg-surface p-4">
            <h3 className="mb-3 text-sm font-bold">Despesas Compartilhadas</h3>
            {sharedExpenses.length === 0 ? (
              <p className="text-xs text-muted">Nenhuma despesa marcada como &quot;Nós dois&quot; ainda.</p>
            ) : (
              <ul className="divide-y divide-borderSubtle">
                {sharedExpenses.map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <p className="font-medium">{tx.description}</p>
                      <p className="text-xs text-muted">
                        Pago por {tx.userId === profile.id ? "Você" : couple.partnerName} • Divisão{" "}
                        {Math.round(tx.splitRatioOwner * 100)}/{Math.round((1 - tx.splitRatioOwner) * 100)}
                      </p>
                    </div>
                    <span className="font-mono font-bold tabular-nums">
                      {formatBRL(tx.amount, hideValues)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <QuickAddSheet
        open={Boolean(depositGoalId)}
        onClose={() => setDepositGoalId(null)}
        defaultTab="goal_deposit"
        defaultGoalId={depositGoalId ?? undefined}
      />

      {goalModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Meta do casal"
        >
          <div className="w-full max-w-md rounded-t-3xl border border-borderSubtle bg-surface p-5 sm:rounded-3xl safe-bottom">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingGoal ? "Editar Meta do Casal" : "Nova Meta do Casal"}
              </h3>
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                aria-label="Fechar"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-elevated text-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveGoal} className="space-y-3">
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label htmlFor="ng-emoji" className="mb-1 block text-xs text-muted">Emoji</label>
                  <input id="ng-emoji" type="text" value={goalEmoji} onChange={(e) => setGoalEmoji(e.target.value)} className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-center text-base" />
                </div>
                <div className="col-span-3">
                  <label htmlFor="ng-title" className="mb-1 block text-xs text-muted">Nome da Meta</label>
                  <input id="ng-title" type="text" required value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder="Ex: Casamento, Viagem" className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-base text-ink" />
                </div>
              </div>
              <div>
                <label htmlFor="ng-target" className="mb-1 block text-xs text-muted">Valor Objetivo (R$)</label>
                <input id="ng-target" type="text" inputMode="decimal" required value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} placeholder="10000" className="w-full rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 font-mono text-base text-ink" />
              </div>
              <button type="submit" className="min-h-[48px] w-full rounded-2xl bg-coupleAccent px-4 py-3 text-sm font-bold text-white">
                {editingGoal ? "Salvar Meta" : "Criar Meta Conjunta"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
