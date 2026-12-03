import { ForecastProfile, OverheadItem, OverheadsProfile, RecurringPayment } from '@/lib/firebase/schema';

// When running costs are actually paid, month by month. Shared by the Payments page, the
// forecast's running-costs line and the AI connector, so all three show the same cash.

export const CARD_KEY = 'card';
const r2 = (n: number) => Math.round(n * 100) / 100;
const monthNum = (m: string) => Number(m.slice(5, 7));
const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + monthNum(b) - monthNum(a);

export const scheduleOf = (i: OverheadItem) => i.schedule || 'monthly';
export const viaOf = (i: OverheadItem) => i.paidVia || (scheduleOf(i) === 'budget' ? 'card' : 'bank');

/** What an overhead item costs in cash in a month (budgets: a twelfth, as an estimate). */
export function overheadDue(i: OverheadItem, month: string): number {
  if (i.isActive === false || !(i.yearlyCost > 0)) return 0;
  const s = scheduleOf(i);
  const m = monthNum(month);
  const start = i.payMonth && i.payMonth >= 1 && i.payMonth <= 12 ? i.payMonth : 1;
  if (s === 'yearly') return m === start ? r2(i.yearlyCost) : 0;
  if (s === 'quarterly') return ((m - start) % 3 + 3) % 3 === 0 ? r2(i.yearlyCost / 4) : 0;
  return r2(i.yearlyCost / 12);
}

export const recurringDue = (r: RecurringPayment, month: string) =>
  month >= r.startMonth && (!r.endMonth || month <= r.endMonth) && monthsBetween(r.startMonth, month) % (r.every || 1) === 0;

export interface RunningCash {
  salaries: number;
  bank: number; // overheads paid by transfer, in their months
  card: number; // the card bill: the amount entered for the month, else the estimate
  cardEstimate: number;
  cardActual?: number;
  claimsBudget: number; // budgets spent through claims: an estimate for future months only
  recurring: number;
  total: number;
  cardItems: { name: string; amount: number }[];
}

/**
 * Cash for running costs in a month: salaries, overheads by when they are paid, the company card's
 * bill, a claims budget for future months (until then the actual claims in Outflows carry it) and
 * repeating payments from the Payments page.
 */
export function runningCash(args: {
  month: string;
  currentMonth: string;
  salaries: number;
  overheads: OverheadsProfile | null;
  forecast: Pick<ForecastProfile, 'payments' | 'paymentsSetup'> | null;
}): RunningCash {
  const { month, currentMonth, salaries, overheads, forecast } = args;
  let bank = 0, cardEstimate = 0, claimsBudget = 0;
  const cardItems: { name: string; amount: number }[] = [];
  (overheads?.categories || []).forEach(c => (c.items || []).forEach(i => {
    const due = overheadDue(i, month);
    if (!due) return;
    const via = viaOf(i);
    if (via === 'card') { cardEstimate += due; cardItems.push({ name: i.name, amount: due }); }
    else if (via === 'claims') { if (month > currentMonth) claimsBudget += due; }
    else bank += due;
  }));
  const cardActual = forecast?.payments?.[month]?.states?.[CARD_KEY]?.amount;
  const card = cardActual ?? cardEstimate;
  const states = forecast?.payments?.[month]?.states || {};
  const recurring = (forecast?.paymentsSetup?.recurring || []).filter(r => recurringDue(r, month))
    .reduce((t, r) => t + (states[`recurring:${r.id}`]?.amount ?? r.amount), 0);
  return {
    salaries: r2(salaries), bank: r2(bank), card: r2(card), cardEstimate: r2(cardEstimate), cardActual,
    claimsBudget: r2(claimsBudget), recurring: r2(recurring), total: r2(salaries + bank + card + claimsBudget + recurring), cardItems,
  };
}
