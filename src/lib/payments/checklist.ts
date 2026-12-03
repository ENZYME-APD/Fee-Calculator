import {
  ForecastProfile, OverheadsProfile, PaymentLineState, PaymentMonth, PaymentPayer, PaymentSplit, TeamCategory, TeamMember,
} from '@/lib/firebase/schema';
import { pillShares } from '@/lib/forecast/collections';
import { CARD_KEY, overheadDue, recurringDue, scheduleOf, viaOf } from './schedule';

// The month's payments checklist, built from the sources each time: salaries (Team resources),
// fixed costs (Overheads, yearly cost / 12), expenses and repeating amounts of the forecast's
// outflow lines, commissions on the month's collections, and lines added by hand.
// The forecast's running-costs line is not listed: salaries and fixed costs replace it here.

export type PaymentKind = 'salary' | 'overhead' | 'card' | 'recurring' | 'expense' | 'repeating' | 'commission' | 'manual';

export interface PaymentLine {
  key: string; // state key in the month
  sourceKey?: string; // key of the payer default (salary:<id>, overhead:<id>, line:<id>, commission:<name>)
  kind: PaymentKind;
  section: string;
  group?: string; // team (salaries) or overhead category (fixed costs)
  name: string;
  detail?: string;
  calculated: number; // amount from the source
  amount: number; // this month's amount (calculated, or changed by hand)
  payerId?: string;
  payerFixed?: boolean; // a part of a split: its payer is set in the split
  splittable?: boolean; // salary or fixed cost: can be split between payers this month
  paid: boolean;
  paidAmount: number; // paid so far (all of it when paid)
  remaining: number; // still to pay this month (0 when paid or moved)
  movedTo?: string;
  state: PaymentLineState;
  // Where it lives in the forecast
  outflowId?: string;
  pillId?: string;
  rowId?: string;
  person?: string;
  manualId?: string;
  carriedFrom?: string;
  recurringId?: string;
  addedHere?: boolean; // a forecast expense added from the Payments page: it can be edited and deleted here
  breakdown?: { name: string; amount: number }[]; // what the card bill is made of (estimate)
}

export interface PaymentSection { title: string; lines: PaymentLine[] }

export const SALARIES = 'Salaries';
export const FIXED = 'Fixed costs';
export const COMMISSIONS = 'Commissions';
export const OTHER = 'Other payments';

const r2 = (n: number) => Math.round(n * 100) / 100;

export function nextMonth(m: string, delta = 1) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(m: string) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** The latest value at or before this month (months are YYYY-MM, so they sort as text). */
export function lookback<T>(forecast: ForecastProfile | null, month: string, pick: (m: PaymentMonth) => T | undefined): T | undefined {
  const months = Object.keys(forecast?.payments || {}).filter(m => m <= month).sort().reverse();
  for (const m of months) { const v = pick(forecast!.payments![m]); if (v !== undefined) return v; }
  return undefined;
}

/** Who pays: chosen when paid, else this month's choice, else the last choice, else the default. */
export function resolvePayer(forecast: ForecastProfile | null, month: string, sourceKey?: string, chosen?: string): string | undefined {
  const setup = forecast?.paymentsSetup;
  const payers = setup?.payers || [];
  const exists = (id?: string) => !!id && payers.some(p => p.id === id);
  if (exists(chosen)) return chosen;
  if (sourceKey) {
    const fromMonths = lookback(forecast, month, m => (exists(m.payerOf?.[sourceKey]) ? m.payerOf![sourceKey] : undefined));
    if (fromMonths) return fromMonths;
    if (exists(setup?.payerOf?.[sourceKey])) return setup!.payerOf![sourceKey];
  }
  return exists(setup?.defaultPayerId) ? setup!.defaultPayerId : payers[0]?.id;
}

/** Parts of a salary or fixed cost paid by other payers this month (else as in the last month that had them). */
export function splitsFor(forecast: ForecastProfile | null, month: string, sourceKey: string): PaymentSplit[] {
  const setup = forecast?.paymentsSetup;
  const ids = new Set((setup?.payers || []).map(p => p.id));
  const list = lookback(forecast, month, m => m.splits?.[sourceKey])
    ?? (sourceKey.startsWith('salary:') ? setup?.salarySplits?.[sourceKey.slice(7)] : undefined) ?? [];
  return list.filter(s => s.amount > 0 && ids.has(s.payerId));
}

/** Company currency per 1 unit: this month's rate, else the last one used. */
export function rateFor(forecast: ForecastProfile | null, month: string, currency: string, base: string): number | undefined {
  if (!currency || currency === base) return 1;
  return lookback(forecast, month, m => m.rates?.[currency]) ?? forecast?.paymentsSetup?.rates?.[currency];
}

/** Does this payer pay from the company's own bank? (No payers set up: everything does.) */
export const countsInCash = (payers: PaymentPayer[], id?: string) => !id || payers.find(p => p.id === id)?.inCash !== false;

export function buildChecklist(args: {
  month: string;
  members: TeamMember[];
  categories: TeamCategory[];
  overheads: OverheadsProfile | null;
  forecast: ForecastProfile | null;
}): PaymentSection[] {
  const { month, members, categories, overheads, forecast } = args;
  const pm: PaymentMonth = forecast?.payments?.[month] || {};
  const states = pm.states || {};
  const sections = new Map<string, PaymentLine[]>();
  const add = (l: Omit<PaymentLine, 'amount' | 'paid' | 'paidAmount' | 'remaining' | 'state' | 'movedTo'> & { paidFlag?: boolean; keep?: boolean }) => {
    const state = states[l.key] || {};
    const amount = r2(state.amount ?? l.calculated);
    const paid = l.paidFlag ?? !!state.paid;
    const paidAmount = paid ? amount : r2(Math.min(state.paidAmount || 0, amount));
    const movedTo = !paid ? state.movedTo : undefined;
    const remaining = paid || movedTo ? 0 : r2(amount - paidAmount);
    const { paidFlag: _ignored, keep, ...rest } = l;
    void _ignored;
    const line: PaymentLine = { ...rest, amount, paid, paidAmount, remaining, movedTo, state, payerId: l.payerFixed ? l.payerId : l.manualId || l.recurringId ? resolvePayer(forecast, month, undefined, l.payerId) : resolvePayer(forecast, month, l.sourceKey, paid ? state.payerId : undefined) };
    if (!amount && !paid && !l.manualId && !keep) return; // nothing to pay this month
    if (!sections.has(l.section)) sections.set(l.section, []);
    sections.get(l.section)!.push(line);
  };

  // A salary or fixed cost: parts paid by other payers this month, the rest by its own payer.
  // A changed amount this month (state.amount on the main line) is the total before the parts.
  const addSplit = (sk: string, kind: PaymentKind, section: string, group: string, name: string, detail: string | undefined, total: number) => {
    const parts = splitsFor(forecast, month, sk);
    parts.forEach(s => add({ key: `${sk}:${s.payerId}`, kind, section, group, name, detail, calculated: s.amount, payerId: s.payerId, payerFixed: true, sourceKey: sk }));
    const rest = r2(total - parts.reduce((t, x) => t + x.amount, 0));
    if (rest > 0 || !parts.length) add({ key: sk, sourceKey: sk, kind, section, group, name, detail, calculated: Math.max(0, rest), splittable: true });
  };

  // Salaries: internal team
  const external = new Set(categories.filter(c => c.type === 'external').map(c => c.id));
  members
    .filter(m => (!m.category || !external.has(m.category)) && (m.salary || 0) > 0)
    .map(m => ({ m, cat: categories.find(c => c.id === m.category) }))
    .sort((a, b) => (a.cat?.order ?? 999) - (b.cat?.order ?? 999) || (a.cat?.name || '').localeCompare(b.cat?.name || '') || a.m.name.localeCompare(b.m.name))
    .forEach(({ m, cat }) => addSplit(`salary:${m.id}`, 'salary', SALARIES, cat?.name || 'No team', m.name, m.position, m.salary || 0));

  // Fixed costs paid by transfer, in the months they are due. Items on the company card make up
  // its bill (one line); budgets spent through claims are left to the claims themselves.
  const cardItems: { name: string; amount: number }[] = [];
  (overheads?.categories || []).forEach(c => (c.items || []).forEach(i => {
    const due = overheadDue(i, month);
    if (!due) return;
    const via = viaOf(i);
    if (via === 'card') { cardItems.push({ name: i.name, amount: due }); return; }
    if (via === 'claims') return;
    const s = scheduleOf(i);
    addSplit(`overhead:${i.id}`, 'overhead', FIXED, c.name, i.name, s === 'yearly' ? 'Yearly' : s === 'quarterly' ? 'Quarterly' : s === 'budget' ? 'Budget' : undefined, due);
  }));
  const card = forecast?.paymentsSetup?.card;
  const cardEstimate = r2(cardItems.reduce((t, x) => t + x.amount, 0));
  if (card?.enabled || cardEstimate > 0 || states[CARD_KEY]?.amount !== undefined) {
    add({
      key: CARD_KEY, sourceKey: CARD_KEY, kind: 'card', section: FIXED, group: 'Company card', name: card?.name || 'Company card',
      detail: states[CARD_KEY]?.amount !== undefined ? `Statement · estimate ${cardEstimate.toLocaleString('en-US')}` : `Estimate from ${cardItems.length} item${cardItems.length === 1 ? '' : 's'}: enter the statement`,
      calculated: cardEstimate, breakdown: cardItems, keep: true,
    });
  }

  // Repeating payments added on this page
  (forecast?.paymentsSetup?.recurring || []).filter(r => recurringDue(r, month)).forEach(r => add({
    key: `recurring:${r.id}`, kind: 'recurring', section: r.section || OTHER,
    group: r.section === SALARIES || r.section === FIXED ? 'Repeating' : undefined,
    name: r.name, detail: [r.note, r.every === 3 ? 'Every 3 months' : 'Every month'].filter(Boolean).join(' · '),
    calculated: r.amount, recurringId: r.id, ...(r.payerId ? { payerId: r.payerId } : {}),
  }));

  // Forecast outflow lines (not the running-costs line): expenses, else the repeating amount
  const groupName = new Map((forecast?.groups || []).map(g => [g.id, g.name]));
  (forecast?.outflows || []).forEach(o => {
    if (o.type === 'burn' || (o.linkedToOverheads ?? o.id === 'burn_base')) return;
    const pills = o.monthlyPills?.[month] || [];
    if (o.paymentsSection) {
      // Payments added on this page live in the forecast as expenses of a line per section
      const sec = (o.groupId && groupName.get(o.groupId)) || o.paymentsSection;
      pills.forEach(p => add({
        key: `expense:${o.id}:${p.id}`, sourceKey: `pill:${p.id}`, kind: 'expense', section: sec,
        group: sec === SALARIES || sec === FIXED ? (/moved from/i.test(p.description || '') ? 'Moved from earlier months' : 'Added by hand') : undefined,
        name: p.description || o.name, calculated: p.amount || 0, paidFlag: !!p.paid, outflowId: o.id, pillId: p.id, addedHere: true,
      }));
      return;
    }
    const section = (o.groupId && groupName.get(o.groupId)) || OTHER;
    if (pills.length) {
      pills.forEach(p => add({
        key: `expense:${o.id}:${p.id}`, sourceKey: `line:${o.id}`, kind: 'expense', section, name: o.name, detail: p.description,
        calculated: p.amount || 0, paidFlag: !!p.paid, outflowId: o.id, pillId: p.id,
      }));
    } else {
      const repeating = o.monthlyAmounts?.[month] ?? o.defaultMonthlyAmount ?? 0;
      if (repeating > 0) add({ key: `repeating:${o.id}`, sourceKey: `line:${o.id}`, kind: 'repeating', section, name: o.name, detail: 'Every month', calculated: repeating, outflowId: o.id });
    }
  });

  // Commissions on this month's collections
  (forecast?.rows || []).forEach(row => (row.cells?.[month]?.collections || []).forEach(p => pillShares(p).forEach(sh => {
    const cut = Math.round(p.amount * (sh.percent / 100));
    if (!cut) return;
    add({
      key: `commission:${row.id}:${p.id}:${sh.name}`, sourceKey: `commission:${sh.name}`, kind: 'commission', section: COMMISSIONS,
      name: sh.name, detail: `${row.name} · ${sh.percent}%`, calculated: cut, paidFlag: !!p.commissionPaid?.includes(sh.name),
      rowId: row.id, pillId: p.id, person: sh.name,
    });
  })));

  // Added by hand (one-offs and what was moved from an earlier month)
  (pm.manual || []).forEach(i => add({
    key: `manual:${i.id}`, kind: 'manual', section: i.section || OTHER, group: i.section === SALARIES || i.section === FIXED ? (i.carriedFrom ? 'Moved from earlier months' : 'Added by hand') : undefined, name: i.name, detail: i.note,
    calculated: i.amount, manualId: i.id, carriedFrom: i.carriedFrom, sourceKey: undefined,
    ...(i.payerId ? { payerId: i.payerId } : {}),
  }));

  // Salaries and fixed costs first, commissions and other payments last
  const order = (t: string) => (t === SALARIES ? 0 : t === FIXED ? 1 : t === COMMISSIONS ? 8 : t === OTHER ? 9 : 5);
  return [...sections.entries()]
    .sort((a, b) => order(a[0]) - order(b[0]))
    .map(([title, lines]) => ({ title, lines }));
}

/** Collections of the month in the forecast: received (marked paid) and still expected. */
export function monthCollections(forecast: ForecastProfile | null, month: string) {
  let received = 0, expected = 0;
  (forecast?.rows || []).forEach(r => (r.cells?.[month]?.collections || []).forEach(p => {
    if (p.paid) received += p.amount || 0; else expected += p.amount || 0;
  }));
  return { received, expected };
}

/**
 * Forecast line that holds the payments added on the Payments page: one per forecast group (shown
 * in that group), and one each for salaries, fixed costs, commissions and payments with no group.
 */
export function paymentsLineFor(section: string, groupId?: string) {
  if (groupId) return { id: `pay_g_${groupId}`, name: 'Added on the Payments page', section, groupId };
  const slug = section.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'other';
  const name = section === SALARIES ? 'Salary payments' : section === FIXED ? 'Other fixed costs' : section;
  return { id: `pay_${slug}`, name, section, groupId: undefined };
}

/**
 * The forecast's running-costs line for a month, as the Payments page has it: salaries and fixed
 * costs (with amounts changed for the month, without what was moved to a later month), the card
 * bill, repeating payments, older one-off payments, and claims budgets for future months.
 */
export function runningForMonth(args: {
  month: string;
  currentMonth: string;
  members: TeamMember[];
  categories: TeamCategory[];
  overheads: OverheadsProfile | null;
  forecast: ForecastProfile | null;
}) {
  const lines = buildChecklist(args).flatMap(s => s.lines);
  const part = (kinds: PaymentKind[]) => r2(lines.filter(l => kinds.includes(l.kind)).reduce((t, l) => t + (l.movedTo ? l.paidAmount : l.amount), 0));
  const salaries = part(['salary']);
  const fixed = part(['overhead']);
  const card = part(['card']);
  const recurring = part(['recurring']);
  const other = part(['manual']);
  let claimsBudget = 0;
  if (args.month > args.currentMonth) {
    (args.overheads?.categories || []).forEach(c => (c.items || []).forEach(i => { if (viaOf(i) === 'claims') claimsBudget += overheadDue(i, args.month); }));
  }
  const cardLine = lines.find(l => l.kind === 'card');
  return {
    salaries, fixed, card, cardIsStatement: cardLine?.state.amount !== undefined, recurring, other, claimsBudget: r2(claimsBudget),
    total: r2(salaries + fixed + card + recurring + other + claimsBudget),
  };
}
