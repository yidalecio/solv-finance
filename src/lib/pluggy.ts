import type { AccountType, Institution, TransactionType } from "@/types/finance";

const PLUGGY_API_BASE = "https://api.pluggy.ai";

export interface PluggyItemResponse {
  id: string;
  connector?: {
    id: number;
    name: string;
  };
  status: string;
  lastUpdatedAt?: string | null;
}

export interface PluggyAccountResponse {
  id: string;
  itemId: string;
  type: "BANK" | "CREDIT" | string;
  subtype?: string;
  name: string;
  balance: number;
  creditData?: {
    creditLimit?: number | null;
    balanceCloseDate?: string | null;
    balanceDueDate?: string | null;
  } | null;
}

export interface PluggyInvestmentResponse {
  id: string;
  itemId: string;
  name: string;
  code?: string | null;
  type: "COE" | "EQUITY" | "ETF" | "FIXED_INCOME" | "MUTUAL_FUND" | "SECURITY" | "OTHER" | string;
  subtype?: string | null;
  balance: number;
  amount?: number | null;
  rate?: number | null;
  rateType?: string | null;
  status?: string | null;
  institution?: {
    name?: string | null;
  } | null;
}

export interface PluggyTransactionResponse {
  id: string;
  accountId: string;
  description: string;
  descriptionRaw?: string | null;
  amount: number;
  date: string;
  type: "DEBIT" | "CREDIT" | string;
  category?: string | null;
  paymentData?: {
    paymentMethod?: string | null;
  } | null;
}

export function isPluggyConfigured(): boolean {
  const clientId = process.env.PLUGGY_CLIENT_ID;
  const clientSecret = process.env.PLUGGY_CLIENT_SECRET;
  return Boolean(clientId && clientSecret && !clientId.includes("seu-"));
}

async function pluggyFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${PLUGGY_API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Pluggy API ${res.status}: ${body || res.statusText}`);
  }
  return (await res.json()) as T;
}

export async function getPluggyApiKey(): Promise<string> {
  const clientId = process.env.PLUGGY_CLIENT_ID;
  const clientSecret = process.env.PLUGGY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET não configurados.");
  }

  const data = await pluggyFetch<{ apiKey: string }>("/auth", {
    method: "POST",
    body: JSON.stringify({ clientId, clientSecret }),
  });
  return data.apiKey;
}

export async function createPluggyConnectToken(clientUserId: string): Promise<string> {
  const apiKey = await getPluggyApiKey();
  const data = await pluggyFetch<{ accessToken: string }>("/connect_token", {
    method: "POST",
    headers: { "X-API-KEY": apiKey },
    body: JSON.stringify({
      options: {
        clientUserId,
      },
    }),
  });
  return data.accessToken;
}

export async function fetchPluggyItem(apiKey: string, itemId: string): Promise<PluggyItemResponse> {
  return pluggyFetch<PluggyItemResponse>(`/items/${encodeURIComponent(itemId)}`, {
    headers: { "X-API-KEY": apiKey },
  });
}

export async function fetchPluggyAccounts(
  apiKey: string,
  itemId: string
): Promise<PluggyAccountResponse[]> {
  const data = await pluggyFetch<{ results?: PluggyAccountResponse[] }>(
    `/accounts?itemId=${encodeURIComponent(itemId)}`,
    { headers: { "X-API-KEY": apiKey } }
  );
  return data.results ?? [];
}

interface PluggyPaginatedResponse<T> {
  results?: T[];
  next?: string | null;
}

/** Fetch transactions using Pluggy v2 cursor pagination (up to 30 pages per sync). */
export async function fetchPluggyTransactions(
  apiKey: string,
  accountId: string,
  fromIso: string
): Promise<PluggyTransactionResponse[]> {
  const params = new URLSearchParams({ accountId });

  const all: PluggyTransactionResponse[] = [];
  let nextPath: string | null = `/v2/transactions?${params.toString()}`;
  let pages = 0;

  while (nextPath && pages < 30) {
    const data: PluggyPaginatedResponse<PluggyTransactionResponse> = await pluggyFetch(
      nextPath,
      { headers: { "X-API-KEY": apiKey } }
    );
    if (data.results?.length) {
      all.push(...data.results);
    }
    nextPath = data.next ? `/v2/transactions${data.next}` : null;
    pages += 1;
  }

  return all.filter((tx) => tx.date.slice(0, 10) >= fromIso);
}

/** Fetch investments for an item using Pluggy v2 cursor pagination (up to 30 pages). */
export async function fetchPluggyInvestments(
  apiKey: string,
  itemId: string
): Promise<PluggyInvestmentResponse[]> {
  const params = new URLSearchParams({ itemId });

  const all: PluggyInvestmentResponse[] = [];
  let nextPath: string | null = `/v2/investments?${params.toString()}`;
  let pages = 0;

  while (nextPath && pages < 30) {
    const data: PluggyPaginatedResponse<PluggyInvestmentResponse> = await pluggyFetch(
      nextPath,
      { headers: { "X-API-KEY": apiKey } }
    );
    if (data.results?.length) {
      all.push(...data.results);
    }
    nextPath = data.next ? `/v2/investments${data.next}` : null;
    pages += 1;
  }

  return all;
}

/** Map Pluggy institution or account name to Solv's Institution enum. */
export function mapPluggyInstitution(connectorName: string): Institution {
  const lower = connectorName.toLowerCase();
  if (lower.includes("inter")) return "inter";
  if (lower.includes("santander")) return "santander";
  if (lower.includes("picpay")) return "picpay";
  if (lower.includes("99")) return "99pay";
  if (lower.includes("nubank") || lower.includes("nu ")) return "nubank";
  return "other";
}

export function formatInstitutionLabel(institution: Institution, fallback: string): string {
  switch (institution) {
    case "inter":
      return "Inter";
    case "santander":
      return "Santander";
    case "picpay":
      return "PicPay";
    case "99pay":
      return "99Pay";
    case "nubank":
      return "Nubank";
    default:
      return fallback;
  }
}

export function mapPluggyAccountType(type: string, subtype?: string): AccountType {
  if (type === "CREDIT" || subtype === "CREDIT_CARD") return "credit_card";
  if (subtype === "SAVINGS_ACCOUNT" || subtype === "SAVINGS") return "savings_pot";
  return "checking";
}

/** Normalize a merchant/transaction description into a stable grouping key. */
export function normalizeMerchantKey(description: string): string {
  const stripped = description
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/^(compra no d[eé]bito|pix (?:enviado|recebido)|pagamento efetuado|compra no cr[eé]dito)\s*-\s*/i, "")
    .replace(/\d{4,}/g, " ")
    .replace(/(?:\s+[a-z]{2,3})+$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!stripped) return "";
  return stripped.split(" ").slice(0, 3).join(" ");
}

/** Map Pluggy category strings to Solv's default PT-BR category names. */
export function mapPluggyCategoryName(pluggyCategory?: string | null): string | null {
  if (!pluggyCategory) return null;
  const c = pluggyCategory.toLowerCase();

  if (c.includes("same person transfer")) return null;
  if (c.includes("proceeds") || c.includes("interests") || c.includes("dividend")) {
    return "Rendimentos";
  }
  if (c.includes("education")) {
    return "Educação";
  }
  if (c.includes("eating out") || c.includes("groceries") || c.includes("food") || c.includes("restaurant")) {
    return "Alimentação";
  }
  if (c.includes("transport") || c.includes("taxi") || c.includes("fuel") || c.includes("parking")) {
    return "Transporte";
  }
  if (c.includes("housing") || c.includes("utilities") || c.includes("internet") || c.includes("telecom")) {
    return "Moradia & Contas";
  }
  if (c.includes("leisure") || c.includes("entertainment") || c.includes("travel") || c.includes("airport")) {
    return "Lazer";
  }
  if (c.includes("healthcare") || c.includes("health") || c.includes("pharmacy")) {
    return "Saúde";
  }
  if (c.includes("shopping") || c.includes("services")) {
    return "Compras";
  }
  if (c.includes("salary") || c.includes("income")) {
    return "Salário & Renda";
  }
  return null;
}

export function mapPluggyTransaction(
  tx: PluggyTransactionResponse,
  localAccountId: string,
  localAccountType: AccountType
): {
  accountId: string;
  type: TransactionType;
  amount: number;
  description: string;
  occurredAt: string;
  paymentMethod: string;
  source: "pluggy";
  externalId: string;
  suggestedCategoryName: string | null;
  providerCategory: string | null;
} {
  const categoryLower = (tx.category || "").toLowerCase();
  const rawDescription = (tx.description || tx.descriptionRaw || "Lançamento Open Finance").trim();
  const amount = Math.round(Math.abs(tx.amount) * 100) / 100;

  // Pluggy sends DEBIT for outflows and CREDIT for inflows (except credit card refunds/payments)
  const isOutflow =
    localAccountType === "credit_card"
      ? tx.type === "DEBIT" || tx.amount > 0
      : tx.type === "DEBIT" || tx.amount < 0;

  let type: TransactionType = isOutflow ? "expense" : "income";
  let description = rawDescription;
  let suggestedCategoryName: string | null = mapPluggyCategoryName(tx.category);

  const isCategoryInternalMove =
    categoryLower.includes("same person transfer") ||
    categoryLower.includes("credit card payment") ||
    categoryLower.includes("investments");

  if (isCategoryInternalMove) {
    type = "transfer";
    suggestedCategoryName = null;
  }

  if (/pagamento (de )?fatura|pagamento efetuado/i.test(rawDescription)) {
    type = "transfer";
    suggestedCategoryName = null;
  } else if (
    localAccountType === "credit_card" &&
    !isOutflow &&
    /pagamento recebido|pagamento de fatura/i.test(rawDescription)
  ) {
    type = "transfer";
    suggestedCategoryName = null;
  } else if (rawDescription === "Fintech_Payment_optimization_piggybank") {
    if (amount < 20) {
      type = "income";
      description = "Rendimento Cofrinho 99Pay";
      suggestedCategoryName = "Rendimentos";
    } else {
      type = "transfer";
      description = "Cofrinho 99Pay";
      suggestedCategoryName = null;
    }
  } else if (rawDescription === "Lucro") {
    type = "income";
    suggestedCategoryName = "Rendimentos";
  } else if (rawDescription === "Depósitos") {
    type = "transfer";
    suggestedCategoryName = null;
  }

  return {
    accountId: localAccountId,
    type,
    amount,
    description,
    occurredAt: tx.date,
    paymentMethod: (tx.paymentData?.paymentMethod || "open_finance").toLowerCase(),
    source: "pluggy",
    externalId: tx.id,
    suggestedCategoryName,
    providerCategory: tx.category ?? null,
  };
}
