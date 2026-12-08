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

  const currentDay = today.getDate();
  const pendingBills = recurringBills
    .filter((b) => b.active && b.dueDay >= currentDay)
    .reduce((sum, b) => sum + b.amount, 0);

  const monthPrefix = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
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

  for (const tx of transactions) {
    if (tx.type !== "expense" || !tx.installmentTotal || tx.installmentTotal <= 1) continue;
    const currentInst = tx.installmentNumber ?? 1;
    const txDate = new Date(tx.occurredAt);
    const remaining = tx.installmentTotal - currentInst;

    for (let step = 0; step <= remaining; step++) {
      const targetDate = new Date(txDate.getFullYear(), txDate.getMonth() + step, 1);
      const key = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, "0")}`;
      const bucket = buckets.find((b) => b.monthKey === key);
      if (bucket) {
        bucket.total = Math.round((bucket.total + tx.amount) * 100) / 100;
      }
    }
  }

  return buckets;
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
