export type Institution = "inter" | "santander" | "picpay" | "99pay" | "nubank" | "other";

export type AccountType = "checking" | "savings_pot" | "credit_card" | "cash";

export type TransactionScope = "personal" | "shared";
export type TransactionType = "expense" | "income" | "transfer" | "goal_deposit";
export type TransactionSource = "manual" | "telegram" | "pluggy" | "ofx";

export interface Profile {
  id: string;
  fullName: string;
  avatarEmoji?: string;
  avatarUrl?: string;
  coupleId?: string;
  monthlyIncomeNet: number;
  paydayDay: number;
  telegramChatId?: string;
  telegramLinkCode: string;
}

export interface Couple {
  id: string;
  name: string;
  inviteCode: string;
  partnerName: string;
  telegramGroupId?: string;
}

export interface Account {
  id: string;
  userId: string;
  name: string;
  institution: Institution;
  type: AccountType;
  balance: number;
  cdiPercent: number;
  isProtected: boolean;
  linkedGoalId?: string;
  pluggyAccountId?: string;
  creditLimit?: number;
  closingDay?: number;
  dueDay?: number;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  monthlyLimit?: number;
  type: "expense" | "income";
}

export interface CategoryRule {
  id: string;
  matchText: string;
  categoryId?: string;
  forceType?: TransactionType;
}

export interface Transaction {
  id: string;
  userId: string;
  coupleId?: string;
  accountId?: string;
  categoryId?: string;
  scope: TransactionScope;
  type: TransactionType;
  amount: number;
  description: string;
  merchant?: string;
  occurredAt: string;
  installmentNumber?: number;
  installmentTotal?: number;
  installmentGroupId?: string;
  paymentMethod?: string;
  source: TransactionSource;
  externalId?: string;
  reconciledWithId?: string;
  splitRatioOwner: number;
  userEdited?: boolean;
  providerCategory?: string;
}

export interface InvestmentAsset {
  id: string;
  userId: string;
  pluggyItemId: string;
  pluggyInvestmentId: string;
  name: string;
  code?: string;
  type: string;
  subtype?: string;
  balance: number;
  amountInvested?: number;
  rate?: number;
  rateType?: string;
  institution: Institution;
  status?: string;
  updatedAt: string;
}

export interface SharedGoal {
  id: string;
  coupleId: string;
  title: string;
  emoji: string;
  coverGradient: string;
  targetAmount: number;
  targetDate?: string;
  createdBy: string;
}

export interface GoalContribution {
  id: string;
  goalId: string;
  userId: string;
  userName: string;
  accountId?: string;
  bankLabel: string;
  amount: number;
  note?: string;
  status: "confirmed" | "pending_review";
  source: "manual" | "telegram" | "pluggy";
  externalId?: string;
  reactions: Record<string, string[]>;
  contributedAt: string;
}

export interface RecurringBill {
  id: string;
  userId: string;
  scope: TransactionScope;
  title: string;
  amount: number;
  dueDay: number;
  categoryId?: string;
  accountId?: string;
  active: boolean;
  lastPaidMonth?: string;
}

export interface FreeToSpendSummary {
  freeToSpend: number;
  daysUntilPayday: number;
  dailyCap: number;
  protectedTotal: number;
  openCardTotal: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlySaved: number;
  estimatedMonthlyYield: number;
}

export interface GoalProjection {
  totalSaved: number;
  progressPercent: number;
  ownerAmount: number;
  partnerAmount: number;
  monthlyPace: number;
  estimatedCompletionLabel: string;
  pendingReviewCount: number;
}
