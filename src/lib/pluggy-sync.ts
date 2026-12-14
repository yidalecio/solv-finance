import type { SupabaseClient } from "@supabase/supabase-js";
import { reconcileIncomingTransactions } from "@/lib/finance-engine";
import {
  fetchPluggyAccounts,
  fetchPluggyItem,
  fetchPluggyTransactions,
  getPluggyApiKey,
  mapPluggyAccountType,
  mapPluggyInstitution,
  mapPluggyTransaction,
} from "@/lib/pluggy";
import type { Transaction } from "@/types/finance";

export interface SyncPluggyResult {
  syncedItems: number;
  syncedAccounts: number;
  importedTransactions: number;
  reconciledCount: number;
  goalDepositsDetected: number;
}

export async function syncPluggyForUser(
  supabase: SupabaseClient,
  userId: string,
  targetItemId?: string
): Promise<SyncPluggyResult> {
  let itemsQuery = supabase
    .from("pluggy_items")
    .select("*")
    .eq("user_id", userId);

  if (targetItemId) {
    itemsQuery = itemsQuery.eq("pluggy_item_id", targetItemId);
  }

  const { data: items, error: itemsErr } = await itemsQuery;
  if (itemsErr) throw itemsErr;
  if (!items || items.length === 0) {
    return {
      syncedItems: 0,
      syncedAccounts: 0,
      importedTransactions: 0,
      reconciledCount: 0,
      goalDepositsDetected: 0,
    };
  }

  const apiKey = await getPluggyApiKey();
  const fromDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  // Carrega transações recentes para conciliação anti-duplicidade (48h)
  const { data: existingTxRows } = await supabase
    .from("transactions")
    .select("id, user_id, account_id, scope, type, amount, description, occurred_at, source, external_id, split_ratio_owner")
    .eq("user_id", userId)
    .order("occurred_at", { ascending: false })
    .limit(500);

  const existingTransactions: Transaction[] = (existingTxRows ?? []).map((r) => ({
    id: r.id,
    userId: r.user_id,
    accountId: r.account_id ?? undefined,
    scope: r.scope,
    type: r.type,
    amount: Number(r.amount),
    description: r.description,
    occurredAt: r.occurred_at,
    source: r.source,
    externalId: r.external_id ?? undefined,
    splitRatioOwner: Number(r.split_ratio_owner ?? 0.5),
  }));

  let syncedAccounts = 0;
  let importedTransactions = 0;
  let reconciledCount = 0;
  let goalDepositsDetected = 0;

  for (const item of items) {
    const remoteItem = await fetchPluggyItem(apiKey, item.pluggy_item_id);
    const connectorName = remoteItem.connector?.name || item.connector_name || "Open Finance";
    const institution = mapPluggyInstitution(connectorName);

    const remoteAccounts = await fetchPluggyAccounts(apiKey, item.pluggy_item_id);

    for (const remoteAcc of remoteAccounts) {
      const accType = mapPluggyAccountType(remoteAcc.type, remoteAcc.subtype);
      const normalizedBalance =
        accType === "credit_card" ? -Math.abs(remoteAcc.balance) : remoteAcc.balance;

      const { data: existingAcc } = await supabase
        .from("accounts")
        .select("id, linked_goal_id, name")
        .eq("user_id", userId)
        .eq("pluggy_account_id", remoteAcc.id)
        .maybeSingle();

      let localAccountId = existingAcc?.id as string | undefined;
      const linkedGoalId = existingAcc?.linked_goal_id as string | null | undefined;
      const localAccountName = existingAcc?.name || remoteAcc.name || connectorName;

      if (localAccountId) {
        await supabase
          .from("accounts")
          .update({
            balance: normalizedBalance,
            credit_limit: remoteAcc.creditData?.creditLimit ?? null,
            pluggy_item_id: item.pluggy_item_id,
          })
          .eq("id", localAccountId);
      } else {
        const { data: insertedAcc, error: accInsertErr } = await supabase
          .from("accounts")
          .insert({
            user_id: userId,
            name: remoteAcc.name || connectorName,
            institution,
            type: accType,
            balance: normalizedBalance,
            cdi_percent: accType === "savings_pot" ? 100 : 0,
            is_protected: accType === "savings_pot",
            pluggy_account_id: remoteAcc.id,
            pluggy_item_id: item.pluggy_item_id,
            credit_limit: remoteAcc.creditData?.creditLimit ?? null,
          })
          .select("id")
          .single();

        if (accInsertErr) throw accInsertErr;
        localAccountId = insertedAcc.id;
      }

      syncedAccounts += 1;
      if (!localAccountId) continue;

      const remoteTxs = await fetchPluggyTransactions(apiKey, remoteAcc.id, fromDate);
      const mappedIncoming: Transaction[] = remoteTxs.map((tx) => {
        const base = mapPluggyTransaction(tx, localAccountId, accType);
        return {
          id: `pluggy-${tx.id}`,
          userId,
          scope: "personal",
          splitRatioOwner: 0.5,
          ...base,
        };
      });

      const { toInsert, mergedExternalIds } = reconcileIncomingTransactions(
        existingTransactions,
        mappedIncoming
      );

      if (toInsert.length > 0) {
        const rowsToInsert = toInsert.map((tx) => ({
          user_id: userId,
          account_id: tx.accountId,
          scope: "personal",
          type: tx.type,
          amount: tx.amount,
          description: tx.description,
          occurred_at: tx.occurredAt,
          payment_method: tx.paymentMethod,
          source: "pluggy",
          external_id: tx.externalId,
          split_ratio_owner: 0.5,
        }));

        const { error: txInsertErr } = await supabase
          .from("transactions")
          .insert(rowsToInsert);
        if (txInsertErr) throw txInsertErr;

        importedTransactions += rowsToInsert.length;

        // Se a conta está vinculada a uma meta do casal e entrou um depósito, cria sugestão pendente
        if (linkedGoalId) {
          for (const tx of toInsert) {
            if (tx.type === "income" && tx.amount > 0) {
              const { data: existingContrib } = await supabase
                .from("goal_contributions")
                .select("id")
                .eq("external_id", tx.externalId)
                .maybeSingle();

              if (!existingContrib) {
                await supabase.from("goal_contributions").insert({
                  goal_id: linkedGoalId,
                  user_id: userId,
                  account_id: localAccountId,
                  bank_label: localAccountName,
                  amount: tx.amount,
                  note: `Detectado via Open Finance: ${tx.description}`,
                  status: "pending_review",
                  source: "pluggy",
                  external_id: tx.externalId,
                  contributed_at: tx.occurredAt,
                });
                goalDepositsDetected += 1;
              }
            }
          }
        }
      }

      for (const pair of mergedExternalIds) {
        await supabase
          .from("transactions")
          .update({ external_id: pair.externalId })
          .eq("id", pair.targetId);
        reconciledCount += 1;
      }
    }

    await supabase
      .from("pluggy_items")
      .update({
        connector_name: connectorName,
        status: remoteItem.status || "UPDATED",
        last_synced_at: new Date().toISOString(),
      })
      .eq("id", item.id);
  }

  return {
    syncedItems: items.length,
    syncedAccounts,
    importedTransactions,
    reconciledCount,
    goalDepositsDetected,
  };
}
