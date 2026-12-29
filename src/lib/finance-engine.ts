import type {
  Account,
  Category,
  FreeToSpendSummary,
  GoalContribution,
  GoalProjection,
  Institution,
  RecurringBill,
  SharedGoal,
  Transaction,
} from "@/types/finance";

export function formatBRL(value: number, hidden = false): string {
  if (hidden) return "R$ •••••";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export function getDaysUntilPayday(paydayDay: number, today = new Date()): number {
  const currentDay = today.getDate();
  if (currentDay < paydayDay) {
    return Math.max(1, paydayDay - currentDay);
  }
  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, paydayDay);
  const diffMs = nextMonth.getTime() - new Date(today.getFullYear(), today.getMonth(), currentDay).getTime();
  return Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));
}

/**
 * Estima rendimento mensal líquido aproximado de um cofrinho/CDB baseado no % do CDI.
 * Considera taxa CDI anual padrão de referência (14,25% a.a.) e desconto médio de IR (17,5%).
 */
export function estimateMonthlyCdiYield(
  balance: number,
  cdiPercent: number,
  annualCdiRate = 14.25
): number {
  if (balance <= 0 || cdiPercent <= 0) return 0;
  const effectiveAnnual = (annualCdiRate / 100) * (cdiPercent / 100);
  const monthlyGrossFactor = Math.pow(1 + effectiveAnnual, 1 / 12) - 1;
  const netFactor = monthlyGrossFactor * 0.825;
  return Math.round(balance * netFactor * 100) / 100;
}

/**
 * Calcula o saldo "Livre para gastar no mês" e o Teto Diário.
 * REGRA CRÍTICA: contas com `isProtected === true` (ex.: Reserva de Emergência)
 * são RIGOROSAMENTE excluídas do saldo livre para evitar ilusão de liquidez.
 */
export function calculateFreeToSpend(
  accounts: Account[],
  transactions: Transaction[],
  recurringBills: RecurringBill[],
  paydayDay: number,
  today = new Date()
): FreeToSpendSummary {
  const liquidFree = accounts
    .filter((a) => !a.isProtected && (a.type === "checking" || a.type === "cash"))
    .reduce((sum, a) => sum + a.balance, 0);

  const protectedTotal = accounts
    .filter((a) => a.isProtected)
    .reduce((sum, a) => sum + a.balance, 0);

  const openCardTotal = accounts
    .filter((a) => a.type === "credit_card")
    .reduce((sum, a) => sum + Math.abs(Math.min(0, a.balance)), 0);

  const monthPrefix = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const currentDay = today.getDate();
  const creditCardIds = new Set(
    accounts.filter((a) => a.type === "credit_card").map((a) => a.id)
  );
  const pendingBills = recurringBills
    .filter(
      (b) =>
        b.active &&
        b.dueDay >= currentDay &&
        b.lastPaidMonth !== monthPrefix &&
        !(b.accountId && creditCardIds.has(b.accountId))
    )
    .reduce((sum, b) => sum + b.amount, 0);

  const monthTxs = transactions.filter((t) => t.occurredAt.startsWith(monthPrefix));

  const monthlyIncome = monthTxs
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);

  const monthlyExpense = monthTxs
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount * (t.scope === "shared" ? t.splitRatioOwner : 1), 0);

  const monthlySaved = monthTxs
    .filter((t) => t.type === "goal_deposit")
    .reduce((sum, t) => sum + t.amount, 0);

  const estimatedMonthlyYield = accounts
    .filter((a) => a.type === "savings_pot" || a.cdiPercent > 0)
    .reduce((sum, a) => sum + estimateMonthlyCdiYield(Math.max(0, a.balance), a.cdiPercent), 0);

  const freeToSpend = Math.max(0, Math.round((liquidFree - pendingBills) * 100) / 100);
  const daysUntilPayday = getDaysUntilPayday(paydayDay, today);
  const dailyCap = Math.round((freeToSpend / daysUntilPayday) * 100) / 100;

  return {
    freeToSpend,
    daysUntilPayday,
    dailyCap,
    protectedTotal: Math.round(protectedTotal * 100) / 100,
    openCardTotal: Math.round(openCardTotal * 100) / 100,
    monthlyIncome: Math.round(monthlyIncome * 100) / 100,
    monthlyExpense: Math.round(monthlyExpense * 100) / 100,
    monthlySaved: Math.round(monthlySaved * 100) / 100,
    estimatedMonthlyYield: Math.round(estimatedMonthlyYield * 100) / 100,
  };
}

export function calculateGoalProjection(
  goal: SharedGoal,
  contributions: GoalContribution[],
  currentUserId: string,
  today = new Date()
): GoalProjection {
  const goalItems = contributions.filter((c) => c.goalId === goal.id);
  const confirmed = goalItems.filter((c) => c.status === "confirmed");
  const pendingReviewCount = goalItems.filter((c) => c.status === "pending_review").length;

  const totalSaved = confirmed.reduce((sum, c) => sum + c.amount, 0);
  const ownerAmount = confirmed
    .filter((c) => c.userId === currentUserId)
    .reduce((sum, c) => sum + c.amount, 0);
  const partnerAmount = Math.max(0, totalSaved - ownerAmount);
  const progressPercent = Math.min(100, Math.round((totalSaved / goal.targetAmount) * 1000) / 10);

  const ninetyDaysAgo = new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000);
  const recentTotal = confirmed
    .filter((c) => new Date(c.contributedAt) >= ninetyDaysAgo)
    .reduce((sum, c) => sum + c.amount, 0);
  const monthlyPace = Math.round((recentTotal / 3) * 100) / 100;

  let estimatedCompletionLabel = "Defina um ritmo mensal";
  const remaining = Math.max(0, goal.targetAmount - totalSaved);
  if (remaining === 0) {
    estimatedCompletionLabel = "Meta atingida!";
  } else if (monthlyPace > 0) {
    const monthsNeeded = Math.ceil(remaining / monthlyPace);
    const estDate = new Date(today.getFullYear(), today.getMonth() + monthsNeeded, 1);
    estimatedCompletionLabel = estDate.toLocaleDateString("pt-BR", {
      month: "short",
      year: "numeric",
    });
  }

  return {
    totalSaved: Math.round(totalSaved * 100) / 100,
    progressPercent,
    ownerAmount: Math.round(ownerAmount * 100) / 100,
    partnerAmount: Math.round(partnerAmount * 100) / 100,
    monthlyPace,
    estimatedCompletionLabel,
    pendingReviewCount,
  };
}

export interface InstallmentMonthBucket {
  monthKey: string;
  label: string;
  total: number;
}

export function buildInstallmentProjection(
  transactions: Transaction[],
  monthsAhead = 6,
  today = new Date()
): InstallmentMonthBucket[] {
  const buckets: InstallmentMonthBucket[] = [];
  for (let i = 0; i < monthsAhead; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
    buckets.push({ monthKey, label, total: 0 });
  }

  const todayIso = today.toISOString().slice(0, 10);

  for (const tx of transactions) {
    if (tx.type !== "expense") continue;
    const txDate = new Date(tx.occurredAt);
    const txIso = tx.occurredAt.slice(0, 10);

    if (tx.installmentTotal && tx.installmentTotal > 1) {
      const currentInst = tx.installmentNumber ?? 1;
      const remaining = tx.installmentTotal - currentInst;

      for (let step = 0; step <= remaining; step++) {
        const targetDate = new Date(txDate.getFullYear(), txDate.getMonth() + step, 1);
        const key = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, "0")}`;
        const bucket = buckets.find((b) => b.monthKey === key);
        if (bucket) {
          bucket.total = Math.round((bucket.total + tx.amount) * 100) / 100;
        }
      }
      continue;
    }

    // Open Finance envia parcelas futuras do cartão como lançamentos com data futura sem installmentTotal
    if (tx.source === "pluggy" && txIso > todayIso) {
      const key = `${txDate.getFullYear()}-${String(txDate.getMonth() + 1).padStart(2, "0")}`;
      const bucket = buckets.find((b) => b.monthKey === key);
      if (bucket) {
        bucket.total = Math.round((bucket.total + tx.amount) * 100) / 100;
      }
    }
  }

  return buckets;
}

export interface SubscriptionCandidate {
  key: string;
  title: string;
  amount: number;
  dueDay: number;
  occurrences: number;
  accountId?: string;
}

/** Normalize a merchant/transaction description into a stable grouping key. */
export function normalizeMerchantKey(description: string): string {
  const stripped = description
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(
      /^(compra no d[eé]bito|pix (?:enviado|recebido)|pagamento efetuado|compra no cr[eé]dito)\s*-\s*/i,
      ""
    )
    .replace(/\d{4,}/g, " ")
    .replace(/(?:\s+[a-z]{2,3})+$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!stripped) return "";
  return stripped.split(" ").slice(0, 3).join(" ");
}

function cleanMerchantTitle(description: string): string {
  return description
    .replace(
      /^(compra no d[eé]bito|pix (?:enviado|recebido)|pagamento efetuado|compra no cr[eé]dito)\s*-\s*/i,
      ""
    )
    .trim();
}

/** Detect recurring subscription candidates across >= 2 distinct months within ±10% of median amount. */
export function detectSubscriptionCandidates(
  transactions: Transaction[],
  recurringBills: RecurringBill[]
): SubscriptionCandidate[] {
  const existingKeys = new Set(
    recurringBills
      .map((b) => normalizeMerchantKey(b.title))
      .filter((k) => k.length > 0)
  );

  const groups = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    if (tx.type !== "expense" || tx.amount <= 0) continue;
    const key = normalizeMerchantKey(tx.description);
    if (!key || existingKeys.has(key)) continue;
    const list = groups.get(key) ?? [];
    list.push(tx);
    groups.set(key, list);
  }

  const candidates: SubscriptionCandidate[] = [];

  for (const [key, list] of groups.entries()) {
    const distinctMonths = new Set(list.map((t) => t.occurredAt.slice(0, 7)));
    if (distinctMonths.size < 2) continue;

    const sortedAmounts = list.map((t) => t.amount).sort((a, b) => a - b);
    const mid = Math.floor(sortedAmounts.length / 2);
    const median =
      sortedAmounts.length % 2 === 1
        ? sortedAmounts[mid]
        : (sortedAmounts[mid - 1] + sortedAmounts[mid]) / 2;
    if (median <= 0) continue;

    const consistent = sortedAmounts.every((a) => Math.abs(a - median) <= median * 0.1);
    if (!consistent) continue;

    const sortedByDate = [...list].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    const title = cleanMerchantTitle(sortedByDate[0].description) || sortedByDate[0].description;

    const dayFreq = new Map<number, number>();
    const accFreq = new Map<string, number>();
    for (const tx of list) {
      const day = Math.min(31, Math.max(1, Number(tx.occurredAt.slice(8, 10)) || 1));
      dayFreq.set(day, (dayFreq.get(day) ?? 0) + 1);
      if (tx.accountId) {
        accFreq.set(tx.accountId, (accFreq.get(tx.accountId) ?? 0) + 1);
      }
    }

    const dueDay =
      Array.from(dayFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1;
    const accountId = Array.from(accFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];

    candidates.push({
      key,
      title,
      amount: Math.round(median * 100) / 100,
      dueDay,
      occurrences: distinctMonths.size,
      accountId,
    });
  }

  return candidates.sort((a, b) => b.amount - a.amount);
}

export function calculateCoupleSettlement(
  transactions: Transaction[],
  currentUserId: string
): { netBalanceForOwner: number; sharedTotal: number } {
  const shared = transactions.filter((t) => t.scope === "shared" && t.type === "expense");
  let netBalanceForOwner = 0;
  let sharedTotal = 0;

  for (const tx of shared) {
    sharedTotal += tx.amount;
    const ownerShare = tx.amount * tx.splitRatioOwner;
    const partnerShare = tx.amount - ownerShare;
    if (tx.userId === currentUserId) {
      netBalanceForOwner += partnerShare;
    } else {
      netBalanceForOwner -= ownerShare;
    }
  }

  return {
    netBalanceForOwner: Math.round(netBalanceForOwner * 100) / 100,
    sharedTotal: Math.round(sharedTotal * 100) / 100,
  };
}

/**
 * Motor anti-duplicidade para Open Finance (Pluggy) e importação OFX/CSV.
 * Casa janela de 48h + mesmo valor (±R$ 0,05) + mesma conta, evitando duplicar
 * lançamentos feitos antes via Telegram ou manualmente.
 */
export function reconcileIncomingTransactions(
  existing: Transaction[],
  incoming: Transaction[]
): { toInsert: Transaction[]; mergedExternalIds: Array<{ targetId: string; externalId: string }> } {
  const toInsert: Transaction[] = [];
  const mergedExternalIds: Array<{ targetId: string; externalId: string }> = [];
  const WINDOW_MS = 48 * 60 * 60 * 1000;

  for (const inc of incoming) {
    if (inc.externalId && existing.some((e) => e.externalId === inc.externalId)) {
      continue;
    }

    const incTime = new Date(inc.occurredAt).getTime();
    const match = existing.find((ex) => {
      if (ex.reconciledWithId || ex.externalId) return false;
      if (ex.accountId && inc.accountId && ex.accountId !== inc.accountId) return false;
      const sameAmount = Math.abs(ex.amount - inc.amount) <= 0.05;
      const withinWindow = Math.abs(new Date(ex.occurredAt).getTime() - incTime) <= WINDOW_MS;
      return sameAmount && withinWindow && ex.type === inc.type;
    });

    if (match && inc.externalId) {
      mergedExternalIds.push({ targetId: match.id, externalId: inc.externalId });
    } else {
      toInsert.push(inc);
    }
  }

  return { toInsert, mergedExternalIds };
}

export interface ParsedQuickEntry {
  type: "expense" | "income" | "goal_deposit";
  amount: number | null;
  description: string;
  accountId?: string;
  categoryId?: string;
  goalId?: string;
  installments: number;
  scope: "personal" | "shared";
}

const INSTITUTION_KEYWORDS: Array<{ keyword: RegExp; institution: Institution }> = [
  { keyword: /\binter\b/i, institution: "inter" },
  { keyword: /\bsantander\b/i, institution: "santander" },
  { keyword: /\bpicpay\b/i, institution: "picpay" },
  { keyword: /\b99\s?pay\b|\b99\b/i, institution: "99pay" },
  { keyword: /\bnubank\b|\bnu\b/i, institution: "nubank" },
];

const CATEGORY_KEYWORDS: Array<{ pattern: RegExp; categoryName: string }> = [
  { pattern: /coxinha|lanche|almo[cç]o|jantar|caf[eé]|padaria|ifood|pizza|mercado|a[cç]ougue|comida|restaurante/i, categoryName: "Alimentação" },
  { pattern: /uber|99|gasolina|ônibus|onibus|combust[ií]vel|estacionamento|ped[aá]gio/i, categoryName: "Transporte" },
  { pattern: /aluguel|energia|luz|internet|água|agua|condom[ií]nio|g[aá]s/i, categoryName: "Moradia & Contas" },
  { pattern: /cinema|show|bar|netflix|spotify|jogo|steam|viagem|passeio/i, categoryName: "Lazer" },
  { pattern: /farm[aá]cia|rem[eé]dio|m[eé]dico|consulta|exame|academia/i, categoryName: "Saúde" },
  { pattern: /sal[aá]rio|freela|b[oô]nus|pix recebido|reembolso/i, categoryName: "Salário & Renda" },
];

/**
 * Parser local em PT-BR para o campo mágico do botão `+`.
 * Ex.: "comprei 2 coxinhas por 6 reais no inter"
 * Ex.: "depositei 200 no casamento no 99pay"
 */
export function parseQuickEntryLocal(
  rawInput: string,
  accounts: Account[],
  categories: Category[],
  goals: SharedGoal[]
): ParsedQuickEntry {
  const text = rawInput.trim();
  const isGoalDeposit = /depositei|guardei|aport|meta|casamento|viagem/i.test(text);
  const isIncome = /recebi|sal[aá]rio|caiu|entrou|freela|reembolso/i.test(text) && !isGoalDeposit;
  const isShared = /n[oó]s|casal|divid|juntos/i.test(text);

  const installmentsMatch = text.match(/(\d{1,2})\s*x\b/i);
  const installments = installmentsMatch ? Math.min(24, Math.max(1, parseInt(installmentsMatch[1], 10))) : 1;

  const cleanedForAmount = text.replace(/\b\d{1,2}\s*x\b/gi, "").replace(/\b99\s?pay\b/gi, "noventapay");
  const amountMatches = [...cleanedForAmount.matchAll(/(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/gi)];
  let amount: number | null = null;
  if (amountMatches.length > 0) {
    const candidate = amountMatches[amountMatches.length - 1][1].replace(",", ".");
    const parsed = parseFloat(candidate);
    if (!Number.isNaN(parsed) && parsed > 0) {
      amount = parsed;
    }
  }

  let matchedAccount: Account | undefined;
  for (const item of INSTITUTION_KEYWORDS) {
    if (item.keyword.test(text)) {
      matchedAccount = accounts.find((a) => a.institution === item.institution);
      if (matchedAccount) break;
    }
  }

  let matchedGoal: SharedGoal | undefined;
  if (isGoalDeposit) {
    matchedGoal = goals.find((g) => text.toLowerCase().includes(g.title.toLowerCase())) ?? goals[0];
  }

  let matchedCategory: Category | undefined;
  for (const ck of CATEGORY_KEYWORDS) {
    if (ck.pattern.test(text)) {
      matchedCategory = categories.find((c) => c.name.toLowerCase() === ck.categoryName.toLowerCase());
      if (matchedCategory) break;
    }
  }

  const description = text
    .replace(/\b(comprei|gastei|paguei|depositei|guardei|recebi)\b/gi, "")
    .replace(/\b(por|no|na|em)\s+(inter|santander|picpay|99pay|nubank)\b/gi, "")
    .replace(/(?:r\$\s*)?\d+(?:[.,]\d{1,2})?\s*(reais|real)?/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  return {
    type: matchedGoal ? "goal_deposit" : isIncome ? "income" : "expense",
    amount,
    description: description ? description.charAt(0).toUpperCase() + description.slice(1) : text,
    accountId: matchedAccount?.id,
    categoryId: matchedCategory?.id,
    goalId: matchedGoal?.id,
    installments,
    scope: isShared ? "shared" : "personal",
  };
}

/**
 * Parser leve para extratos OFX ou CSV (Inter, Santander, PicPay) direto no navegador.
 */
export function parseOfxOrCsv(
  content: string,
  accountId: string,
  userId: string
): Transaction[] {
  const trimmed = content.trim();
  if (!trimmed) return [];

  if (trimmed.includes("<OFX>") || trimmed.includes("<STMTTRN>")) {
    const blocks = trimmed.split("<STMTTRN>").slice(1);
    return blocks
      .map((block, idx): Transaction | null => {
        const amtMatch = block.match(/<TRNAMT>([-+]?\d+(?:[.,]\d+)?)/);
        const dateMatch = block.match(/<DTPOSTED>(\d{8})/);
        const memoMatch = block.match(/<MEMO>([^\n<]+)/) || block.match(/<NAME>([^\n<]+)/);
        const fitIdMatch = block.match(/<FITID>([^\n<]+)/);
        if (!amtMatch) return null;

        const rawAmt = parseFloat(amtMatch[1].replace(",", "."));
        const d = dateMatch ? dateMatch[1] : "";
        const isoDate =
          d.length === 8
            ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T12:00:00.000Z`
            : new Date().toISOString();

        return {
          id: `ofx-${Date.now()}-${idx}`,
          userId,
          accountId,
          scope: "personal",
          type: rawAmt >= 0 ? "income" : "expense",
          amount: Math.abs(rawAmt),
          description: (memoMatch?.[1] ?? "Lançamento OFX").trim(),
          occurredAt: isoDate,
          source: "ofx",
          externalId: fitIdMatch?.[1]?.trim() ?? `ofx-${isoDate}-${rawAmt}-${idx}`,
          splitRatioOwner: 0.5,
        };
      })
      .filter((t): t is Transaction => t !== null);
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const sep = lines[0].includes(";") ? ";" : ",";
  return lines
    .slice(1)
    .map((line, idx): Transaction | null => {
      const cols = line.split(sep).map((c) => c.replace(/^"|"$/g, "").trim());
      if (cols.length < 3) return null;

      const [rawDate, rawDesc, rawVal] = cols;
      const numeric = parseFloat(rawVal.replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, ""));
      if (Number.isNaN(numeric) || numeric === 0) return null;

      let isoDate = new Date().toISOString();
      const brDate = rawDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (brDate) {
        isoDate = `${brDate[3]}-${brDate[2]}-${brDate[1]}T12:00:00.000Z`;
      } else if (/^\d{4}-\d{2}-\d{2}/.test(rawDate)) {
        isoDate = `${rawDate.slice(0, 10)}T12:00:00.000Z`;
      }

      return {
        id: `csv-${Date.now()}-${idx}`,
        userId,
        accountId,
        scope: "personal",
        type: numeric >= 0 ? "income" : "expense",
        amount: Math.abs(numeric),
        description: rawDesc || "Lançamento CSV",
        occurredAt: isoDate,
        source: "ofx",
        externalId: `csv-${isoDate}-${numeric}-${rawDesc.slice(0, 16)}`,
        splitRatioOwner: 0.5,
      };
    })
    .filter((t): t is Transaction => t !== null);
}

export interface MonthlyFlowBucket {
  monthKey: string;
  name: string;
  entradas: number;
  gastos: number;
  guardado: number;
}

export function buildMonthlyFlowSeries(
  transactions: Transaction[],
  monthsBack = 6,
  referenceDate = new Date()
): MonthlyFlowBucket[] {
  const buckets: MonthlyFlowBucket[] = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const name = d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
    buckets.push({
      monthKey,
      name: name.charAt(0).toUpperCase() + name.slice(1),
      entradas: 0,
      gastos: 0,
      guardado: 0,
    });
  }

  for (const tx of transactions) {
    const key = tx.occurredAt.slice(0, 7);
    const bucket = buckets.find((b) => b.monthKey === key);
    if (!bucket) continue;

    if (tx.type === "income") {
      bucket.entradas = Math.round((bucket.entradas + tx.amount) * 100) / 100;
    } else if (tx.type === "expense") {
      const share = tx.scope === "shared" ? tx.splitRatioOwner : 1;
      bucket.gastos = Math.round((bucket.gastos + tx.amount * share) * 100) / 100;
    } else if (tx.type === "goal_deposit") {
      bucket.guardado = Math.round((bucket.guardado + tx.amount) * 100) / 100;
    }
  }

  return buckets;
}

export interface EquityBucket {
  monthKey: string;
  name: string;
  patrimonio: number;
}

export function buildEquitySeries(
  accounts: Account[],
  transactions: Transaction[],
  contributions: GoalContribution[],
  monthsBack = 6,
  referenceDate = new Date()
): EquityBucket[] {
  const currentTotal = accounts
    .filter((a) => a.type === "savings_pot" || a.type === "checking")
    .reduce((sum, a) => sum + Math.max(0, a.balance), 0);

  const monthKeys: Array<{ monthKey: string; name: string }> = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const rawName = d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
    monthKeys.push({
      monthKey,
      name: rawName.charAt(0).toUpperCase() + rawName.slice(1),
    });
  }

  const netChangeByMonth = new Map<string, number>();
  for (const tx of transactions) {
    const key = tx.occurredAt.slice(0, 7);
    const prev = netChangeByMonth.get(key) ?? 0;
    if (tx.type === "goal_deposit" || tx.type === "income") {
      netChangeByMonth.set(key, prev + tx.amount);
    } else if (tx.type === "expense") {
      netChangeByMonth.set(key, prev - tx.amount);
    }
  }
  for (const c of contributions) {
    if (c.status !== "confirmed") continue;
    const key = c.contributedAt.slice(0, 7);
    if (!transactions.some((t) => t.type === "goal_deposit" && t.occurredAt.slice(0, 7) === key)) {
      netChangeByMonth.set(key, (netChangeByMonth.get(key) ?? 0) + c.amount);
    }
  }

  const result: EquityBucket[] = new Array(monthKeys.length);
  let running = currentTotal;
  for (let i = monthKeys.length - 1; i >= 0; i--) {
    const { monthKey, name } = monthKeys[i];
    result[i] = {
      monthKey,
      name,
      patrimonio: Math.max(0, Math.round(running * 100) / 100),
    };
    running -= netChangeByMonth.get(monthKey) ?? 0;
  }

  return result;
}

export interface CalendarEvent {
  day: number;
  kind: "bill_due" | "card_closing" | "card_due" | "expense";
  title: string;
  amount?: number;
}

export function buildMonthlyCalendarEvents(
  recurringBills: RecurringBill[],
  accounts: Account[],
  transactions: Transaction[],
  year: number,
  monthZeroIndexed: number
): Record<number, CalendarEvent[]> {
  const map: Record<number, CalendarEvent[]> = {};
  const push = (day: number, ev: CalendarEvent) => {
    if (day < 1 || day > 31) return;
    if (!map[day]) map[day] = [];
    map[day].push(ev);
  };

  for (const bill of recurringBills) {
    if (!bill.active) continue;
    push(bill.dueDay, {
      day: bill.dueDay,
      kind: "bill_due",
      title: bill.title,
      amount: bill.amount,
    });
  }

  for (const acc of accounts) {
    if (acc.type !== "credit_card") continue;
    if (acc.closingDay) {
      push(acc.closingDay, {
        day: acc.closingDay,
        kind: "card_closing",
        title: `Fecha ${acc.name}`,
      });
    }
    if (acc.dueDay) {
      push(acc.dueDay, {
        day: acc.dueDay,
        kind: "card_due",
        title: `Vence ${acc.name}`,
        amount: Math.abs(Math.min(0, acc.balance)),
      });
    }
  }

  const prefix = `${year}-${String(monthZeroIndexed + 1).padStart(2, "0")}`;
  for (const tx of transactions) {
    if (tx.type !== "expense" || !tx.occurredAt.startsWith(prefix)) continue;
    const day = Number(tx.occurredAt.slice(8, 10));
    if (!Number.isNaN(day)) {
      push(day, {
        day,
        kind: "expense",
        title: tx.description,
        amount: tx.amount,
      });
    }
  }

  return map;
}

function sanitizeCsvCell(raw: string): string {
  const trimmed = raw.replace(/"/g, '""');
  const guarded = /^[=+\-@]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${guarded}"`;
}

export function exportTransactionsToCsv(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[]
): string {
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const header = ["Data", "Tipo", "Descricao", "Valor", "Conta", "Categoria", "Escopo", "Origem"].join(";");

  const rows = transactions.map((tx) => {
    const date = tx.occurredAt.slice(0, 10);
    const signed = tx.type === "expense" ? -tx.amount : tx.amount;
    return [
      sanitizeCsvCell(date),
      sanitizeCsvCell(tx.type),
      sanitizeCsvCell(tx.description),
      sanitizeCsvCell(signed.toFixed(2).replace(".", ",")),
      sanitizeCsvCell(tx.accountId ? (accMap.get(tx.accountId) ?? "") : ""),
      sanitizeCsvCell(tx.categoryId ? (catMap.get(tx.categoryId) ?? "") : ""),
      sanitizeCsvCell(tx.scope),
      sanitizeCsvCell(tx.source),
    ].join(";");
  });

  return `\uFEFF${[header, ...rows].join("\n")}`;
}

function normalizeAsciiText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Detecta se uma descrição de Pix/transferência menciona o próprio titular (nome dinâmico de `profiles.full_name`).
 */
export function isSelfTransferByName(description: string, ownerFullName?: string | null): boolean {
  if (!description || !ownerFullName) return false;
  const normDesc = normalizeAsciiText(description);
  const normName = normalizeAsciiText(ownerFullName);
  if (!normDesc || !normName || normName.length < 4) return false;

  const looksLikeTransfer =
    normDesc.includes("pix") ||
    normDesc.includes("transf") ||
    normDesc.includes("ted") ||
    normDesc.includes("doc");

  if (!looksLikeTransfer) return false;

  if (normDesc.includes(normName)) return true;

  const parts = normName.split(" ").filter((p) => p.length >= 3);
  if (parts.length >= 2) {
    const first = parts[0];
    return normDesc.includes(first) && parts.slice(1).some((p) => normDesc.includes(p));
  }
  return false;
}

/**
 * Pareia saídas (`expense`) e entradas (`income`) de mesmo valor entre contas diferentes
 * do mesmo usuário dentro de 24h, retornando os IDs que devem virar `transfer`.
 */
export function detectInternalTransferPairs(
  transactions: Transaction[],
  windowHours = 24
): Set<string> {
  const matchedIds = new Set<string>();
  const maxDiffMs = windowHours * 60 * 60 * 1000;

  const expenses = transactions.filter(
    (t) => t.type === "expense" && Boolean(t.accountId) && t.amount > 0
  );
  const incomes = transactions.filter(
    (t) => t.type === "income" && Boolean(t.accountId) && t.amount > 0
  );

  for (const exp of expenses) {
    if (matchedIds.has(exp.id)) continue;
    const expTime = Date.parse(exp.occurredAt);
    if (Number.isNaN(expTime)) continue;

    const match = incomes.find((inc) => {
      if (matchedIds.has(inc.id)) return false;
      if (!inc.accountId || inc.accountId === exp.accountId) return false;
      if (Math.abs(inc.amount - exp.amount) >= 0.01) return false;
      const incTime = Date.parse(inc.occurredAt);
      if (Number.isNaN(incTime)) return false;
      return Math.abs(incTime - expTime) <= maxDiffMs;
    });

    if (match) {
      matchedIds.add(exp.id);
      matchedIds.add(match.id);
    }
  }

  return matchedIds;
}

export interface InvestmentProjectionPoint {
  month: number;
  label: string;
  invested: number;
  grossTotal: number;
  netTotal: number;
  netYield: number;
}

/**
 * Simula juros compostos com tabela regressiva brasileira de IR sobre o rendimento:
 * até 6m = 22,5% | 7-12m = 20% | 13-24m = 17,5% | >24m = 15%.
 */
export function projectInvestmentGrowth(params: {
  principal: number;
  monthlyContribution: number;
  annualRatePct: number;
  months: number;
  applyIr?: boolean;
}): {
  points: InvestmentProjectionPoint[];
  finalInvested: number;
  finalGross: number;
  finalNet: number;
  finalNetYield: number;
  estimatedMonthlyPassive: number;
} {
  const {
    principal,
    monthlyContribution,
    annualRatePct,
    months,
    applyIr = true,
  } = params;
  const safePrincipal = Math.max(0, principal);
  const safeMonthly = Math.max(0, monthlyContribution);
  const safeMonths = Math.max(1, Math.min(360, Math.round(months)));
  const monthlyRate = Math.pow(1 + Math.max(0, annualRatePct) / 100, 1 / 12) - 1;

  const points: InvestmentProjectionPoint[] = [];
  let balance = safePrincipal;
  let totalInvested = safePrincipal;

  for (let m = 1; m <= safeMonths; m++) {
    balance = balance * (1 + monthlyRate) + safeMonthly;
    totalInvested += safeMonthly;
    const grossYield = Math.max(0, balance - totalInvested);
    const irRate = !applyIr
      ? 0
      : m <= 6
        ? 0.225
        : m <= 12
          ? 0.2
          : m <= 24
            ? 0.175
            : 0.15;
    const netYield = grossYield * (1 - irRate);
    const netTotal = totalInvested + netYield;

    const shouldPush =
      safeMonths <= 12 || m === 1 || m % 3 === 0 || m === safeMonths;
    if (shouldPush) {
      points.push({
        month: m,
        label: m % 12 === 0 ? `${m / 12}a` : `${m}m`,
        invested: Math.round(totalInvested * 100) / 100,
        grossTotal: Math.round(balance * 100) / 100,
        netTotal: Math.round(netTotal * 100) / 100,
        netYield: Math.round(netYield * 100) / 100,
      });
    }
  }

  const last = points[points.length - 1];
  const estimatedMonthlyPassive =
    Math.round(last.netTotal * monthlyRate * 0.85 * 100) / 100;

  return {
    points,
    finalInvested: last.invested,
    finalGross: last.grossTotal,
    finalNet: last.netTotal,
    finalNetYield: last.netYield,
    estimatedMonthlyPassive,
  };
}

export interface PortfolioTip {
  id: string;
  severity: "info" | "opportunity" | "warning";
  title: string;
  description: string;
}

export function buildPortfolioTips(params: {
  accounts: Account[];
  totalInvested: number;
  topInstitutionPct: number;
  topInstitutionLabel: string;
}): PortfolioTip[] {
  const { accounts, totalInvested, topInstitutionPct, topInstitutionLabel } = params;
  const tips: PortfolioTip[] = [];

  const idleChecking = accounts
    .filter((a) => (a.type === "checking" || a.type === "cash") && a.balance > 500 && a.cdiPercent <= 0)
    .reduce((sum, a) => sum + a.balance, 0);

  if (idleChecking > 500) {
    const potentialMonthly = estimateMonthlyCdiYield(idleChecking, 100);
    tips.push({
      id: "idle-cash",
      severity: "opportunity",
      title: "Saldo parado sem rendimento",
      description: `Você tem ${formatBRL(idleChecking)} em conta rendendo 0% do CDI. Em um CDB 100% CDI com liquidez diária, renderia cerca de +${formatBRL(potentialMonthly)}/mês líquidos.`,
    });
  }

  if (totalInvested > 0 && topInstitutionPct >= 70) {
    tips.push({
      id: "concentration",
      severity: "warning",
      title: `Concentração alta em ${topInstitutionLabel}`,
      description: `${topInstitutionPct}% da sua carteira está em uma única instituição. Diversificar entre bancos/corretoras ajuda na proteção do FGC e reduz risco operacional.`,
    });
  }

  if (totalInvested > 0) {
    tips.push({
      id: "compound-habit",
      severity: "info",
      title: "Poder do aporte recorrente",
      description: "Use o simulador ao lado para testar quanto pequenos aportes mensais extras antecipam suas metas de longo prazo.",
    });
  }

  return tips;
}
