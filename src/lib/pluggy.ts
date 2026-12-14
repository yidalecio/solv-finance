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

export async function fetchPluggyTransactions(
  apiKey: string,
  accountId: string,
  fromIso: string
): Promise<PluggyTransactionResponse[]> {
  const params = new URLSearchParams({
    accountId,
    from: fromIso,
    pageSize: "100",
  });
  const data = await pluggyFetch<{ results?: PluggyTransactionResponse[] }>(
    `/transactions?${params.toString()}`,
    { headers: { "X-API-KEY": apiKey } }
  );
  return data.results ?? [];
}

export function mapPluggyInstitution(connectorName: string): Institution {
  const lower = connectorName.toLowerCase();
  if (lower.includes("inter")) return "inter";
  if (lower.includes("santander")) return "santander";
  if (lower.includes("picpay")) return "picpay";
  if (lower.includes("99")) return "99pay";
  if (lower.includes("nubank") || lower.includes("nu ")) return "nubank";
  return "other";
}

export function mapPluggyAccountType(type: string, subtype?: string): AccountType {
  if (type === "CREDIT" || subtype === "CREDIT_CARD") return "credit_card";
  if (subtype === "SAVINGS_ACCOUNT" || subtype === "SAVINGS") return "savings_pot";
  return "checking";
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
} {
  // Pluggy sends DEBIT for outflows and CREDIT for inflows (except credit card refunds/payments)
  const isOutflow =
    localAccountType === "credit_card"
      ? tx.type === "DEBIT" || tx.amount > 0
      : tx.type === "DEBIT" || tx.amount < 0;

  return {
    accountId: localAccountId,
    type: isOutflow ? "expense" : "income",
    amount: Math.round(Math.abs(tx.amount) * 100) / 100,
    description: (tx.description || tx.descriptionRaw || "Lançamento Open Finance").trim(),
    occurredAt: tx.date,
    paymentMethod: (tx.paymentData?.paymentMethod || "open_finance").toLowerCase(),
    source: "pluggy",
    externalId: tx.id,
  };
}
