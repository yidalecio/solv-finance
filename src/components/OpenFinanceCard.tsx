"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Landmark, Link2, RefreshCw, Trash2 } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";

interface PluggyItemRow {
  id: string;
  pluggy_item_id: string;
  connector_name: string;
  status: string;
  last_synced_at: string | null;
}

declare global {
  interface Window {
    PluggyConnect?: new (config: {
      connectToken: string;
      includeSandbox?: boolean;
      onSuccess?: (itemData: { item: { id: string; connector?: { name?: string } } }) => void;
      onError?: (error: { message?: string }) => void;
    }) => { init: () => void };
  }
}

function loadPluggyWidgetScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Sem janela do navegador."));
  if (window.PluggyConnect) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-pluggy-connect="true"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Falha ao carregar widget Pluggy.")));
      return;
    }

    const script = document.createElement("script");
    script.src = "https://cdn.pluggy.ai/pluggy-connect/v2.8.0/pluggy-connect.js";
    script.async = true;
    script.dataset.pluggyConnect = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Não foi possível carregar o Pluggy Connect."));
    document.body.appendChild(script);
  });
}

export function OpenFinanceCard() {
  const { isDemoMode, refreshData } = useFinance();
  const [items, setItems] = useState<PluggyItemRow[]>([]);
  const [configured, setConfigured] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualItemId, setManualItemId] = useState("");
  const [manualName, setManualName] = useState("");

  const fetchItems = useCallback(async () => {
    if (isDemoMode) return;
    try {
      const res = await fetch("/api/pluggy/items");
      if (!res.ok) return;
      const data = (await res.json()) as { items?: PluggyItemRow[]; configured?: boolean };
      setItems(data.items ?? []);
      if (typeof data.configured === "boolean") setConfigured(data.configured);
    } catch {
      // ignore network error
    }
  }, [isDemoMode]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleConnect = async () => {
    if (isDemoMode) {
      setStatusMsg("Faça login na sua conta real para conectar bancos via Open Finance.");
      return;
    }

    setBusy(true);
    setStatusMsg("Preparando conexão segura com Open Finance...");
    try {
      const res = await fetch("/api/pluggy/connect-token", { method: "POST" });
      const data = (await res.json()) as { accessToken?: string; error?: string };
      if (!res.ok || !data.accessToken) {
        throw new Error(data.error || "Não foi possível iniciar o Pluggy Connect.");
      }

      await loadPluggyWidgetScript();
      if (!window.PluggyConnect) {
        throw new Error("Widget Pluggy Connect indisponível no momento.");
      }

      const pluggyConnect = new window.PluggyConnect({
        connectToken: data.accessToken,
        includeSandbox: true,
        onSuccess: async (itemData) => {
          setStatusMsg("Banco autorizado! Sincronizando saldos e lançamentos...");
          try {
            const saveRes = await fetch("/api/pluggy/items", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                pluggyItemId: itemData.item.id,
                connectorName: itemData.item.connector?.name || "Open Finance",
                autoSync: true,
              }),
            });
            const saveData = (await saveRes.json()) as {
              ok?: boolean;
              error?: string;
              syncWarning?: string;
              syncResult?: { syncedAccounts: number; importedTransactions: number };
            };
            if (!saveRes.ok) throw new Error(saveData.error || "Erro ao salvar conexão.");

            await fetchItems();
            await refreshData();
            if (saveData.syncWarning) {
              setStatusMsg(`Conexão salva, mas houve aviso na sincronização: ${saveData.syncWarning}`);
            } else {
              const countAcc = saveData.syncResult?.syncedAccounts ?? 0;
              const countTx = saveData.syncResult?.importedTransactions ?? 0;
              setStatusMsg(
                `Conectado! ${countAcc} conta(s) atualizada(s) e ${countTx} lançamento(s) importado(s).`
              );
            }
          } catch (err) {
            setStatusMsg(err instanceof Error ? err.message : "Erro ao salvar conexão.");
          } finally {
            setBusy(false);
          }
        },
        onError: (err) => {
          setStatusMsg(err?.message || "Conexão cancelada ou não concluída.");
          setBusy(false);
        },
      });

      pluggyConnect.init();
      setStatusMsg(null);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Erro ao conectar.");
      setBusy(false);
    }
  };

  const handleSyncAll = async (pluggyItemId?: string) => {
    if (isDemoMode) return;
    setBusy(true);

    const targets = pluggyItemId
      ? [{ pluggy_item_id: pluggyItemId, connector_name: "banco" }]
      : items.length > 0
        ? items
        : [{ pluggy_item_id: "", connector_name: "contas" }];

    let totalAccounts = 0;
    let totalImported = 0;
    let totalGoals = 0;

    try {
      for (let idx = 0; idx < targets.length; idx += 1) {
        const target = targets[idx];
        setStatusMsg(
          targets.length > 1
            ? `Sincronizando ${idx + 1}/${targets.length}: ${target.connector_name}...`
            : "Sincronizando contas e extratos..."
        );

        const res = await fetch("/api/pluggy/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            target.pluggy_item_id ? { pluggyItemId: target.pluggy_item_id } : {}
          ),
        });
        const raw = await res.text();
        let data: {
          syncedAccounts?: number;
          importedTransactions?: number;
          reconciledCount?: number;
          goalDepositsDetected?: number;
          error?: string;
        } = {};
        try {
          data = JSON.parse(raw);
        } catch {
          throw new Error(
            res.status === 504
              ? `Tempo limite excedido ao sincronizar ${target.connector_name}. Tente novamente.`
              : `Erro do servidor (${res.status}) ao sincronizar.`
          );
        }

        if (!res.ok) throw new Error(data.error || "Falha na sincronização.");
        totalAccounts += data.syncedAccounts ?? 0;
        totalImported += data.importedTransactions ?? 0;
        totalGoals += data.goalDepositsDetected ?? 0;
      }

      await fetchItems();
      await refreshData();
      setStatusMsg(
        `Sincronizado: ${totalAccounts} conta(s), ${totalImported} novo(s) lançamento(s)${
          totalGoals ? ` e ${totalGoals} aporte(s) detectado(s)` : ""
        }.`
      );
      if (!isDemoMode) {
        void fetch("/api/ai/categorize", { method: "POST" })
          .then((r) => (r.ok ? refreshData() : undefined))
          .catch(() => undefined);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Erro ao sincronizar.");
    } finally {
      setBusy(false);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualItemId.trim()) return;
    setBusy(true);
    setStatusMsg("Vinculando Item ID...");
    try {
      const res = await fetch("/api/pluggy/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pluggyItemId: manualItemId.trim(),
          connectorName: manualName.trim() || "Meu Pluggy",
          autoSync: true,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        syncWarning?: string;
        syncResult?: { syncedAccounts: number; importedTransactions: number };
      };
      if (!res.ok) throw new Error(data.error || "Não foi possível vincular o Item ID.");

      setManualItemId("");
      setManualName("");
      setManualOpen(false);
      await fetchItems();
      await refreshData();
      if (data.syncWarning) {
        setStatusMsg(`Conexão vinculada, mas houve aviso na sincronização: ${data.syncWarning}`);
      } else {
        const countAcc = data.syncResult?.syncedAccounts ?? 0;
        const countTx = data.syncResult?.importedTransactions ?? 0;
        setStatusMsg(
          `Conexão vinculada! ${countAcc} conta(s) e ${countTx} lançamento(s) sincronizado(s).`
        );
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Erro ao vincular Item ID.");
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async (id: string) => {
    setBusy(true);
    try {
      await fetch("/api/pluggy/items", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      await fetchItems();
      setStatusMsg("Conexão removida.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-3xl border border-emeraldAccent/25 bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emeraldAccent/15 text-emeraldAccent">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-ink">Open Finance Brasil (Pluggy)</h2>
            <p className="text-xs text-muted">
              Conecte Inter, Santander, PicPay ou Nubank pelo fluxo oficial do Banco Central.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || !configured}
            onClick={handleConnect}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emeraldAccent px-3.5 text-xs font-semibold text-canvas disabled:opacity-50"
          >
            <Link2 className="h-3.5 w-3.5" />
            Conectar banco
          </button>
          {items.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSyncAll()}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-borderSubtle bg-elevated px-3 text-xs font-semibold text-ink disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
              Sincronizar agora
            </button>
          )}
        </div>
      </div>

      {!configured && !isDemoMode && (
        <p className="mt-3 rounded-xl bg-elevated px-3 py-2 text-xs text-amberAccent">
          Configure <code>PLUGGY_CLIENT_ID</code> e <code>PLUGGY_CLIENT_SECRET</code> na Vercel para ativar.
        </p>
      )}

      {items.length > 0 && (
        <div className="mt-4 space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-borderSubtle bg-canvas/60 px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emeraldAccent" />
                <div>
                  <p className="text-xs font-semibold text-ink">{item.connector_name}</p>
                  <p className="text-[11px] text-muted">
                    {item.last_synced_at
                      ? `Sincronizado em ${new Date(item.last_synced_at).toLocaleString("pt-BR")}`
                      : "Aguardando primeira sincronização"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSyncAll(item.pluggy_item_id)}
                  className="rounded-lg border border-borderSubtle px-2.5 py-1 text-[11px] font-medium text-muted hover:text-ink"
                >
                  Atualizar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDisconnect(item.id)}
                  aria-label="Desconectar banco"
                  className="rounded-lg p-1.5 text-muted hover:text-roseAccent"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!isDemoMode && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setManualOpen((v) => !v)}
            className="text-[11px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
          >
            {manualOpen ? "Fechar vínculo manual" : "Já conectou pelo Meu Pluggy? Colar Item ID"}
          </button>

          {manualOpen && (
            <form onSubmit={handleManualAdd} className="mt-2 flex flex-wrap gap-2">
              <input
                type="text"
                value={manualItemId}
                onChange={(e) => setManualItemId(e.target.value)}
                placeholder="Item ID da Pluggy"
                required
                className="min-w-[180px] flex-1 rounded-xl border border-borderSubtle bg-canvas px-3 py-2 text-xs text-ink"
              />
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Nome (ex: Inter)"
                className="w-36 rounded-xl border border-borderSubtle bg-canvas px-3 py-2 text-xs text-ink"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-elevated px-3 py-2 text-xs font-semibold text-ink hover:bg-emeraldAccent hover:text-canvas"
              >
                Vincular
              </button>
            </form>
          )}
        </div>
      )}

      {statusMsg && (
        <p className="mt-3 rounded-xl bg-elevated px-3 py-2 text-xs text-ink">{statusMsg}</p>
      )}
    </section>
  );
}
