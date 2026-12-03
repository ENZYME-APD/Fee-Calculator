export interface Company {
  id?: string;
  name: string;
  logoUrl?: string;
  subscriptionStatus: 'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete' | 'lifetime';
  trialEndsAt?: number;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  currency?: string;
  areaUnit?: 'sqm' | 'sqft';
  tier?: 'basic' | 'pro';
  features?: { payments?: boolean }; // modules switched on per company by a superadmin (custom tier)
  createdAt: number;
  proposal?: ProposalDefaults;
}

/** Company-wide defaults used to fill proposal documents. */
export interface ProposalDefaults {
  legalName?: string; // e.g. Enzyme APD Pte Ltd
  refPrefix?: string; // e.g. QU → QU-25020
  validityDays?: number;
  signatoryName?: string;
  signatoryTitle?: string;
  signatoryEmail?: string;
  signatoryPhone?: string;
  bank?: { accountName?: string; accountNo?: string; bankName?: string; bankCode?: string; branch?: string; swift?: string };
  rates?: { position: string; rate: number }[]; // charge-out rate per hour, company currency
}

/** Per-project proposal details (client, reference, dates). */
export interface ProposalDetails {
  client?: string;
  attnName?: string;
  attnTitle?: string;
  clientAddress?: string;
  country?: string;
  ref?: string; // e.g. QU-25020
  revision?: string; // e.g. 03
  issueDate?: number; // timestamp
  validityDays?: number; // overrides the company default
  signatoryName?: string; // overrides the company default
  signatoryTitle?: string;
}

export interface User {
  uid: string;
  email: string;
  companyId: string;
  role: 'admin' | 'member' | 'viewer';
  displayName?: string;
}

export interface Invite {
  id?: string;
  email: string;
  companyId: string;
  role: 'admin' | 'member' | 'viewer';
  token: string;
  createdAt: number;
}

export interface TeamCategory {
  id?: string;
  companyId: string;
  name: string;
  order: number;
  color?: string;
  isFixed?: boolean;
  type?: 'internal' | 'external';
}

export interface TeamMember {
  id?: string;
  companyId: string;
  name: string;
  position: string;
  type: string; // 'Employee' | 'Consultant'
  salary: number; // Monthly base cost
  overheads: number; // Monthly overheads
  costPerHour: number;
  currency: string;
  category?: string;
  nonBillablePercentage?: number;
  nonBillableDescription?: string;
  isOverheadsManuallyOverridden?: boolean;
  avatarUrl?: string;
  role?: string;
}

export interface Project {
  id?: string;
  companyId: string;
  name: string;
  description: string;
  createdAt: number;
  profitMargin?: number;
  fixedFee?: number | null; // when set (> 0) the total fee is fixed and the margin is calculated from it
  isTemplate?: boolean;
  area?: number;
  startDate?: number;
  status?: string; // 'Draft' | 'Active' | 'Completed' | 'Lost'
  ownerId?: string;
  proposal?: ProposalDetails;
  commissionDefaults?: CommissionShare[]; // applied to this project's forecast payments
  // Contract currency (e.g. EUR) and its rate in the company currency (company units per 1 contract unit).
  // fixedFee stays in the company currency; fixedFeeContract keeps the contract value when the rate changes.
  contractCurrency?: string;
  contractRate?: number;
  fixedFeeContract?: number;
}

export interface Phase {
  id?: string;
  companyId: string;
  projectId: string;
  name: string;
  description: string;
  tasks?: string;
  inclusions?: string;
  omissions?: string;
  deliverables?: string;
  durationWeeks: number;
  order: number;
}

export interface Allocation {
  id?: string;
  companyId: string;
  projectId: string;
  phaseId: string;
  memberId: string;
  allocationType: 'hours' | 'percentage' | 'weeks';
  allocationValue: number;
  hours: number;
  // The member's costPerHour at the time this allocation was created/last
  // reassigned, so fee calculations stay correct if the member's salary
  // changes later. Older allocations predating this field fall back to the
  // member's current costPerHour (see getAllocationRate in
  // src/lib/utils/allocationCost.ts). An admin can re-pull current rates
  // for a whole project with the "Refresh Rates" action.
  costPerHourSnapshot?: number;
}

export interface ProjectCost {
  id?: string;
  companyId: string;
  projectId: string;
  phaseId: string;
  type: 'rendering' | 'trip' | 'consultant' | 'other';
  name: string;
  quantity: number;
  unitCost: number;
  memberId?: string; // consultant: the external team member it pays, if listed in Team resources
}

export interface Payment {
  id?: string;
  companyId: string;
  projectId: string;
  phaseId?: string;
  name: string;
  percentage: number;
  amount?: number | null; // fixed amount; when set, the percentage is calculated from the fee
  amountContract?: number | null; // the same fixed amount in the project's contract currency
  order: number;
}

export interface DocumentBlock {
  id?: string;
  companyId: string;
  projectId?: string; // If null, it belongs to the company defaults
  type: 'rich_text' | 'phase_scope' | 'financial_summary' | 'payment_schedule' | 'team_breakdown';
  title: string;
  content: string; // HTML string for rich_text
  order: number;
}

export interface ProjectTask {
  id?: string;
  companyId: string;
  projectId: string;
  phaseId: string;
  memberId?: string; // If unassigned, it's null
  name: string;
  description: string;
  startDate: number; // timestamp
  durationHours: number;
  includeWeekends: boolean;
}


export interface SavedBlock {
  id?: string;
  companyId: string;
  templateName: string;
  type: DocumentBlock['type'];
  title: string;
  content: string;
}

export interface OverheadItem {
  id: string;
  name: string;
  yearlyCost: number;
  isActive: boolean;
  // When the money goes out (the yearly cost still counts in full for rates and overheads):
  // monthly (default), quarterly or yearly from payMonth, or a budget spent through card or claims
  schedule?: 'monthly' | 'quarterly' | 'yearly' | 'budget';
  payMonth?: number; // 1–12: the yearly payment's month, or the first quarterly one
  paidVia?: 'bank' | 'card' | 'claims'; // default bank (budgets: card)
}

export interface OverheadCategory {
  id: string;
  name: string;
  items: OverheadItem[];
}

export interface OverheadsProfile {
  id?: string;
  companyId: string;
  yearlyIncomeTarget: number;
  workingHoursPerYear: number;
  categories: OverheadCategory[];
  calculatedOverheadPerPerson?: number;
  updatedAt: number;
}

export type ForecastStage = 'possible' | 'invoicing' | 'collections';

/** A person's commission on a payment, in % of the amount collected. */
export interface CommissionShare { name: string; percent: number }

export interface ForecastPill {
  id: string;
  amount: number;
  label: string;
  invoiceNumber?: string;
  notes?: string;
  referralName?: string; // legacy single commission; see referrals
  referralPercent?: number;
  referrals?: CommissionShare[]; // commission shares of this payment (outflow cut per person)
  // Possible / Collections entries copied from an invoice keep its id (one per invoice)
  invoiceId?: string;
  // Collections only: payment received
  paid?: boolean;
  commissionPaid?: string[]; // people whose commission on this collection has been paid out
}

// Custom group (e.g. "India", "Spain") that collapses rows together in the forecast
export type ForecastGroupColor =
  | 'accent' | 'info' | 'positive' | 'warning' | 'clay' | 'negative' | 'ink'
  | 'sky' | 'navy' | 'cyan' | 'forest' | 'olive' | 'brown' | 'rose' | 'sand';
export interface ForecastGroup {
  id: string;
  name: string;
  color: ForecastGroupColor;
}

export interface ForecastRow {
  id: string;
  name: string;
  type: 'project' | 'external' | 'retainer';
  projectId?: string;
  groupId?: string;
  colorTag?: 'default' | 'accent' | 'negative' | 'warning' | 'positive'; // legacy, replaced by groups
  notes?: string;
  // monthKey format YYYY-MM -> stage -> pills array
  cells: Record<string, Partial<Record<ForecastStage, ForecastPill[]>>>;
}

// One expense in an outflow line for a month (several can share a month; they add up)
export interface ForecastOutflowPill {
  id: string;
  amount: number;
  description?: string;
  // Project expenses lines: which cost or allocation it comes from, and the month it was placed in,
  // so the line follows the fee proposal while keeping expenses you moved
  sourceKey?: string;
  autoMonth?: string;
  paid?: boolean; // already paid out (the opening month's bank cash then already reflects it)
  locked?: boolean; // a project expense whose amount or text was changed by hand: the proposal no longer overwrites it
}

export interface ForecastOutflowItem {
  id: string;
  name: string;
  type: 'burn' | 'partner' | 'debt' | 'custom' | 'project';
  projectId?: string; // project costs line: direct costs and external team of this project
  monthlyAmounts: Record<string, number>; // YYYY-MM -> amount (legacy; converted to monthlyPills on load)
  monthlyPills?: Record<string, ForecastOutflowPill[]>; // YYYY-MM -> expenses; override defaultMonthlyAmount for that month
  defaultMonthlyAmount?: number; // applies to every month without its own entry in monthlyAmounts
  initialBalance?: number; // for debt tracking
  linkedToOverheads?: boolean; // base amount = monthly salaries (Team resources) + active overhead items / 12 (Overheads)
  monthlyAdjustments?: Record<string, number>; // YYYY-MM -> +/- correction on top of the month's amount
  groupId?: string;
  paymentsSection?: string; // created by the Payments page for payments added there (its section there)
  dismissed?: string[]; // project expenses deleted by hand (their sourceKey): not generated again from the proposal
}

export interface ForecastProfile {
  id?: string;
  companyId: string;
  startingBankBalance: number;
  possibleConversionPercent: number; // default 50
  invoicingConversionPercent: number; // default 90
  startMonthKey: string; // YYYY-MM
  openingMonthKey?: string; // YYYY-MM: startingBankBalance is the cash at the start of this month
  visibleMonthsCount: number; // default 6
  rows: ForecastRow[];
  outflows: ForecastOutflowItem[];
  groups?: ForecastGroup[]; // shared by inflow and outflow lines
  payments?: Record<string, PaymentMonth>; // YYYY-MM -> the month's payments checklist (Payments page)
  paymentsSetup?: PaymentsSetup;
  updatedAt: number;
}

// ---------- Payments checklist (custom tier) ----------
// Lines are built each time from Team resources (salaries), Overheads (fixed costs) and the
// forecast's outflows and commissions; only what people change is stored: ticks, partial
// amounts, who paid, notes, one-off and carried-over lines.

/** Who pays: a company bank account, or another company (e.g. a partner's own company). */
export interface PaymentPayer {
  id: string;
  name: string;
  inCash: boolean; // paid from the company's own bank, so it counts against the forecast's cash
  currency?: string; // the account's currency (default: the company's)
}

export interface PaymentSplit { payerId: string; amount: number }

export interface PaymentsSetup {
  payers: PaymentPayer[];
  defaultPayerId?: string;
  salarySplits?: Record<string, PaymentSplit[]>; // team member id -> fixed parts paid by other payers; the rest goes to the member's payer
  payerOf?: Record<string, string>; // source key (salary:<memberId>, overhead:<itemId>, line:<outflowId>, commission:<name>) -> payer id (last chosen)
  rates?: Record<string, number>; // currency -> company currency per 1 unit (last used)
  card?: { name?: string; enabled?: boolean }; // the company credit card (one for now); who pays its bill is chosen in the checklist
  excluded?: string[]; // sections or section/group not counted in the totals (still listed)
  partnerTeams?: string[]; // team categories counted as partners in the summary (default: names with "partner")
  recurring?: RecurringPayment[]; // payments that repeat, added on the Payments page
}

/** A payment that repeats (loan repayment, tax instalment…), shown on the Payments page and in the forecast. */
export interface RecurringPayment {
  id: string;
  section: string;
  name: string;
  amount: number; // company currency
  every: 1 | 3; // months
  startMonth: string; // YYYY-MM
  endMonth?: string; // YYYY-MM, last month included
  payerId?: string;
  note?: string;
}

export interface PaymentLineState {
  paid?: boolean; // fully paid (for forecast expenses the forecast's own paid flag is the truth)
  paidAmount?: number; // paid so far, when only part was paid
  paidOn?: number;
  amount?: number; // this month's amount, replacing the calculated one
  payerId?: string; // payer when it was paid
  note?: string;
  movedTo?: string; // YYYY-MM: what was left unpaid was moved to that month
  movedRef?: string; // <outflowId>:<pillId> of the forecast expense it became there
}

export interface PaymentManualItem {
  id: string;
  section: string; // e.g. Salaries, Fixed costs, Suppliers, Other
  name: string;
  amount: number;
  payerId?: string;
  note?: string;
  carriedFrom?: string; // YYYY-MM it was moved from
}

export interface PaymentMonth {
  bankCash?: number; // cash at the start of the month, when no accounts are set up (company currency)
  balances?: Record<string, number>; // payer/account id -> balance at the start of the month, in the account's currency
  rates?: Record<string, number>; // currency -> company currency per 1 unit, this month
  payerOf?: Record<string, string>; // source key -> who pays it this month
  splits?: Record<string, PaymentSplit[]>; // source key -> parts paid by other payers this month ([] = no split)
  states?: Record<string, PaymentLineState>;
  manual?: PaymentManualItem[];
  updatedAt?: number;
}

