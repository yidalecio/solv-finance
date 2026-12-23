import type { SupabaseClient } from "@supabase/supabase-js";
import {
  detectInternalTransferPairs,
  isSelfTransferByName,
  reconcileIncomingTransactions,
} from "@/lib/finance-engine";
import {
  fetchPluggyAccounts,
  fetchPluggyInvestments,
  fetchPluggyItem,
  fetchPluggyTransactions,
  formatInstitutionLabel,
  getPluggyApiKey,
  mapPluggyAccountType,
  mapPluggyInstitution,
  mapPluggyTransaction,
  normalizeMerchantKey,
} from "@/lib/pluggy";
import type { Institution, Transaction, TransactionType } from "@/types/finance";

export interface SyncPluggyResult {
  syncedItems: number;
  syncedAccounts: number;
  importedTransactions: number;
  reconciledCount: number;
  goalDepositsDetected: number;
  syncWarning?: string;
}

interface ExistingPluggyTxRow {
  id: string;
  external_id: string;
  type: string;
  description: string;
  category_id: string | null;
  provider_category: string | null;
  user_edited: boolean;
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

  // Na primeira carga histórica, busca até 365 dias no Pluggy; nas seguintes, 30 dias para manter o sync rápido
  const fortyFiveDaysAgo = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString();
  const { data: olderPluggyTx } = await supabase
    .from("transactions")
    .select("id")
    .eq("user_id", userId)
    .eq("source", "pluggy")
    .lt("occurred_at", fortyFiveDaysAgo)
    .limit(1);

  const lookbackDays = olderPluggyTx && olderPluggyTx.length > 0 ? 30 : 365;
  const fromDate = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const { data: profileRow } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .maybeSingle();
  const ownerFullName = (profileRow?.full_name as string | null) ?? null;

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

  const { data: categoryRows } = await supabase
    .from("categories")
    .select("id, name")
    .eq("user_id", userId);

  const categoryIdByName = new Map<string, string>();
  for (const cat of categoryRows ?? []) {
    if (cat.name && cat.id) {
      categoryIdByName.set(String(cat.name).toLowerCase(), String(cat.id));
    }
  }

  // Regras aprendidas de categorização (migration 005; fallback silencioso se ainda não existir)
  const ruleByMatch = new Map<
    string,
    { categoryId: string | null; forceType: TransactionType | null }
  >();
  try {
    const { data: ruleRows } = await supabase
      .from("category_rules")
      .select("match_text, category_id, force_type")
      .eq("user_id", userId);
    for (const r of ruleRows ?? []) {
      if (r.match_text) {
        ruleByMatch.set(String(r.match_text), {
          categoryId: (r.category_id as string | null) ?? null,
          forceType: (r.force_type as TransactionType | null) ?? null,
        });
      }
    }
  } catch {
    // Tabela category_rules ainda não criada
  }

  let syncedAccounts = 0;
  let importedTransactions = 0;
  let reconciledCount = 0;
  let goalDepositsDetected = 0;
  let syncWarning: string | undefined;

  for (const item of items) {
    const remoteItem = await fetchPluggyItem(apiKey, item.pluggy_item_id);
    const rawConnectorName = remoteItem.connector?.name || item.connector_name || "Open Finance";
    const connectorInstitution = mapPluggyInstitution(rawConnectorName);
    let detectedInstitution: Institution = connectorInstitution;

    const remoteAccounts = await fetchPluggyAccounts(apiKey, item.pluggy_item_id);

    if (detectedInstitution === "other") {
      for (const acc of remoteAccounts) {
        const inferred = mapPluggyInstitution(acc.name || "");
        if (inferred !== "other") {
          detectedInstitution = inferred;
          break;
        }
      }
    }

    for (const remoteAcc of remoteAccounts) {
      const accType = mapPluggyAccountType(remoteAcc.type, remoteAcc.subtype);
      const fromAccName = mapPluggyInstitution(remoteAcc.name || "");
      const accountInstitution =
        fromAccName !== "other"
          ? fromAccName
          : detectedInstitution !== "other"
            ? detectedInstitution
            : "other";

      const normalizedBalance =
        accType === "credit_card" ? -Math.abs(remoteAcc.balance) : remoteAcc.balance;
      const closingDay = remoteAcc.creditData?.balanceCloseDate
        ? new Date(remoteAcc.creditData.balanceCloseDate).getUTCDate()
        : null;
      const dueDay = remoteAcc.creditData?.balanceDueDate
        ? new Date(remoteAcc.creditData.balanceDueDate).getUTCDate()
        : null;

      const { data: existingAcc } = await supabase
        .from("accounts")
        .select("id, linked_goal_id, name, institution, closing_day, due_day")
        .eq("user_id", userId)
        .eq("pluggy_account_id", remoteAcc.id)
        .maybeSingle();

      let localAccountId = existingAcc?.id as string | undefined;
      const linkedGoalId = existingAcc?.linked_goal_id as string | null | undefined;
      const localAccountName = existingAcc?.name || remoteAcc.name || rawConnectorName;

      if (localAccountId) {
        await supabase
          .from("accounts")
          .update({
            balance: normalizedBalance,
            institution:
              existingAcc?.institution === "other" && accountInstitution !== "other"
                ? accountInstitution
                : existingAcc?.institution,
            credit_limit: remoteAcc.creditData?.creditLimit ?? null,
            closing_day: closingDay ?? existingAcc?.closing_day ?? null,
            due_day: dueDay ?? existingAcc?.due_day ?? null,
            pluggy_item_id: item.pluggy_item_id,
          })
          .eq("id", localAccountId);
      } else {
        const { data: insertedAcc, error: accInsertErr } = await supabase
          .from("accounts")
          .insert({
            user_id: userId,
            name: remoteAcc.name || rawConnectorName,
            institution: accountInstitution,
            type: accType,
            balance: normalizedBalance,
            cdi_percent: accType === "savings_pot" ? 100 : 0,
            is_protected: accType === "savings_pot",
            pluggy_account_id: remoteAcc.id,
            pluggy_item_id: item.pluggy_item_id,
            credit_limit: remoteAcc.creditData?.creditLimit ?? null,
            closing_day: closingDay,
            due_day: dueDay,
          })
          .select("id")
          .single();

        if (accInsertErr) throw accInsertErr;
        localAccountId = insertedAcc.id;
      }

      syncedAccounts += 1;
      if (!localAccountId) continue;

      const remoteTxs = await fetchPluggyTransactions(apiKey, remoteAcc.id, fromDate);
      const categoryByExternalId = new Map<string, string | null>();
      const providerCatByExternalId = new Map<string, string | null>();
      const mappedIncoming: Transaction[] = remoteTxs.map((tx) => {
        const base = mapPluggyTransaction(tx, localAccountId, accType);
        const merchantKey = normalizeMerchantKey(base.description);
        const rule = merchantKey ? ruleByMatch.get(merchantKey) : undefined;
        let resolvedType = rule?.forceType ?? base.type;
        if (
          !rule?.forceType &&
          resolvedType !== "transfer" &&
          isSelfTransferByName(base.description, ownerFullName)
        ) {
          resolvedType = "transfer";
        }
        const matchedCategoryId =
          resolvedType === "transfer"
            ? null
            : rule
              ? rule.categoryId
              : base.suggestedCategoryName
                ? (categoryIdByName.get(base.suggestedCategoryName.toLowerCase()) ?? null)
                : null;
        categoryByExternalId.set(base.externalId, matchedCategoryId);
        providerCatByExternalId.set(base.externalId, base.providerCategory);

        return {
          id: `pluggy-${tx.id}`,
          userId,
          scope: "personal",
          splitRatioOwner: 0.5,
          categoryId: matchedCategoryId ?? undefined,
          accountId: base.accountId,
          type: resolvedType,
          amount: base.amount,
          description: base.description,
          occurredAt: base.occurredAt,
          paymentMethod: base.paymentMethod,
          source: base.source,
          externalId: base.externalId,
          providerCategory: base.providerCategory ?? undefined,
        };
      });

      // Consulta no banco em lotes de 100 para deduplicar e limpar registros antigos não editados
      const existingByExternalId = new Map<string, ExistingPluggyTxRow>();
      const remoteExtIds = mappedIncoming
        .map((m) => m.externalId)
        .filter((id): id is string => Boolean(id));

      for (let i = 0; i < remoteExtIds.length; i += 100) {
        const chunk = remoteExtIds.slice(i, i + 100);
        const { data: foundRows } = await supabase
          .from("transactions")
          .select("id, external_id, type, description, category_id, provider_category, user_edited")
          .eq("user_id", userId)
          .eq("source", "pluggy")
          .in("external_id", chunk);

        for (const row of (foundRows ?? []) as ExistingPluggyTxRow[]) {
          if (row.external_id) {
            existingByExternalId.set(row.external_id, row);
          }
        }
      }

      const freshIncoming: Transaction[] = [];
      const updatesToApply: Array<{
        id: string;
        type: string;
        description: string;
        category_id: string | null;
        provider_category: string | null;
      }> = [];

      for (const inc of mappedIncoming) {
        const extId = inc.externalId;
        if (!extId) continue;
        const dbRow = existingByExternalId.get(extId);
        if (!dbRow) {
          freshIncoming.push(inc);
          continue;
        }

        if (!dbRow.user_edited) {
          const nextCatId = categoryByExternalId.get(extId) ?? null;
          const nextProvCat = providerCatByExternalId.get(extId) ?? null;
          const changed =
            dbRow.type !== inc.type ||
            dbRow.description !== inc.description ||
            (dbRow.category_id ?? null) !== nextCatId ||
            (dbRow.provider_category ?? null) !== nextProvCat;

          if (changed) {
            updatesToApply.push({
              id: dbRow.id,
              type: inc.type,
              description: inc.description,
              category_id: nextCatId,
              provider_category: nextProvCat,
            });
          }
        }
      }

      for (let i = 0; i < updatesToApply.length; i += 15) {
        const batch = updatesToApply.slice(i, i + 15);
        await Promise.all(
          batch.map((u) =>
            supabase
              .from("transactions")
              .update({
                type: u.type,
                description: u.description,
                category_id: u.category_id,
                provider_category: u.provider_category,
              })
              .eq("id", u.id)
          )
        );
        reconciledCount += batch.length;
      }

      const { toInsert, mergedExternalIds } = reconcileIncomingTransactions(
        existingTransactions,
        freshIncoming
      );

      if (toInsert.length > 0) {
        const rowsToInsert = toInsert.map((tx) => ({
          user_id: userId,
          account_id: tx.accountId,
          category_id: tx.externalId ? (categoryByExternalId.get(tx.externalId) ?? null) : null,
          provider_category: tx.externalId ? (providerCatByExternalId.get(tx.externalId) ?? null) : null,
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
        existingTransactions.push(...toInsert);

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

    // Sincroniza investimentos (CDBs/Cofrinhos e Ações/FIIs) como Reserva Blindada
    try {
      const remoteInvestments = await fetchPluggyInvestments(apiKey, item.pluggy_item_id);
      let fixedTotal = 0;
      let fixedWeightedCdi = 0;
      let fixedCdiBase = 0;
      let equityTotal = 0;

      for (const inv of remoteInvestments) {
        const bal = Number(inv.balance ?? 0);
        if (bal <= 0) continue;

        if (detectedInstitution === "other" && inv.institution?.name) {
          const fromInv = mapPluggyInstitution(inv.institution.name);
          if (fromInv !== "other") detectedInstitution = fromInv;
        }

        if (inv.type === "EQUITY" || inv.type === "ETF" || inv.type === "OTHER") {
          equityTotal += bal;
        } else {
          fixedTotal += bal;
          if (inv.rateType === "CDI" && typeof inv.rate === "number" && inv.rate > 0) {
            fixedWeightedCdi += bal * inv.rate;
            fixedCdiBase += bal;
          }
        }
      }

      // Persiste ativos individuais na tabela public.investments (quando a migration 004 já rodou)
      if (remoteInvestments.length > 0) {
        try {
          const invRows = remoteInvestments.map((inv) => ({
            user_id: userId,
            pluggy_item_id: item.pluggy_item_id,
            pluggy_investment_id: inv.id,
            name: inv.name,
            code: inv.code ?? null,
            type: inv.type,
            subtype: inv.subtype ?? null,
            balance: Number(inv.balance ?? 0),
            amount_invested: inv.amount != null ? Number(inv.amount) : null,
            rate: inv.rate != null ? Number(inv.rate) : null,
            rate_type: inv.rateType ?? null,
            institution:
              inv.institution?.name && mapPluggyInstitution(inv.institution.name) !== "other"
                ? mapPluggyInstitution(inv.institution.name)
                : detectedInstitution,
            status: inv.status ?? null,
            updated_at: new Date().toISOString(),
          }));

          const { error: invUpsertErr } = await supabase
            .from("investments")
            .upsert(invRows, { onConflict: "user_id,pluggy_investment_id" });

          if (invUpsertErr) {
            syncWarning = "Tabela investments ainda não criada (execute a migration 004).";
          }
        } catch {
          syncWarning = "Tabela investments ainda não disponível.";
        }
      }

      const detectedCdiPercent =
        fixedCdiBase > 0 ? Math.round((fixedWeightedCdi / fixedCdiBase) * 10) / 10 : 100;

      const instLabel = formatInstitutionLabel(detectedInstitution, rawConnectorName);
      const investmentBuckets = [
        {
          pluggyAccId: `inv-fixed:${item.pluggy_item_id}`,
          name: `Reserva ${instLabel} (CDBs)`,
          total: Math.round(fixedTotal * 100) / 100,
          cdiPercent: detectedCdiPercent,
        },
        {
          pluggyAccId: `inv-equity:${item.pluggy_item_id}`,
          name: `Investimentos ${instLabel}`,
          total: Math.round(equityTotal * 100) / 100,
          cdiPercent: 0,
        },
      ];

      for (const bucket of investmentBuckets) {
        const { data: existingInvAcc } = await supabase
          .from("accounts")
          .select("id")
          .eq("user_id", userId)
          .eq("pluggy_account_id", bucket.pluggyAccId)
          .maybeSingle();

        if (existingInvAcc?.id) {
          await supabase
            .from("accounts")
            .update({
              balance: bucket.total,
              institution: detectedInstitution,
              pluggy_item_id: item.pluggy_item_id,
            })
            .eq("id", existingInvAcc.id);
          syncedAccounts += 1;
        } else if (bucket.total > 0) {
          const { error: invInsertErr } = await supabase.from("accounts").insert({
            user_id: userId,
            name: bucket.name,
            institution: detectedInstitution,
            type: "savings_pot",
            balance: bucket.total,
            cdi_percent: bucket.cdiPercent,
            is_protected: true,
            pluggy_account_id: bucket.pluggyAccId,
            pluggy_item_id: item.pluggy_item_id,
          });
          if (!invInsertErr) syncedAccounts += 1;
        }
      }
    } catch {
      // Alguns conectores podem não expor /investments; não impede o sync principal.
    }

    const displayConnectorName =
      rawConnectorName.toLowerCase().includes("meupluggy") && detectedInstitution !== "other"
        ? `MeuPluggy (${formatInstitutionLabel(detectedInstitution, rawConnectorName)})`
        : rawConnectorName;

    await supabase
      .from("pluggy_items")
      .update({
        connector_name: displayConnectorName,
        status: remoteItem.status || "UPDATED",
        last_synced_at: new Date().toISOString(),
      })
      .eq("id", item.id);
  }

  // Pareia transferências entre contas próprias do mesmo usuário (ex.: Pix Inter -> PicPay/99Pay)
  try {
    const { data: recentRows } = await supabase
      .from("transactions")
      .select("id, user_id, account_id, scope, type, amount, description, occurred_at, source, split_ratio_owner, user_edited")
      .eq("user_id", userId)
      .gte("occurred_at", fromDate)
      .order("occurred_at", { ascending: false })
      .limit(400);

    const editableRecent: Transaction[] = (recentRows ?? [])
      .filter((r) => !r.user_edited)
      .map((r) => ({
        id: r.id,
        userId: r.user_id,
        accountId: r.account_id ?? undefined,
        scope: r.scope,
        type: r.type,
        amount: Number(r.amount),
        description: r.description,
        occurredAt: r.occurred_at,
        source: r.source,
        splitRatioOwner: Number(r.split_ratio_owner ?? 0.5),
      }));

    const pairedIds = Array.from(detectInternalTransferPairs(editableRecent));
    for (let i = 0; i < pairedIds.length; i += 25) {
      const chunk = pairedIds.slice(i, i + 25);
      await supabase
        .from("transactions")
        .update({ type: "transfer", category_id: null })
        .in("id", chunk);
      reconciledCount += chunk.length;
    }
  } catch {
    // Não interrompe sync principal caso pareamento falhe
  }

  return {
    syncedItems: items.length,
    syncedAccounts,
    importedTransactions,
    reconciledCount,
    goalDepositsDetected,
    ...(syncWarning ? { syncWarning } : {}),
  };
}
