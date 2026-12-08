"use client";
import { isSuperadminEmail } from '@/lib/auth/superadmin';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft, ChevronRight, ChevronDown, CheckCircle2, Circle, Plus, Trash2, ArrowRightCircle, Wallet, Settings2, RefreshCw, Lock, X, Split, Landmark, Eye, EyeOff,
} from 'lucide-react';
import { useAuth, useAppSettings } from '@/lib/auth/AuthContext';
import {
  getCategories, getForecastProfile, getOverheadsProfile, getTeamMembers, savePaymentsMonth, savePaymentsSetup,
  subscribeForecastProfile, subscribeRemoteChanges, updateForecastLines,
} from '@/lib/firebase/db';
import {
  ForecastProfile, OverheadsProfile, PaymentLineState, PaymentMonth, PaymentSplit, PaymentsSetup, RecurringPayment, TeamCategory, TeamMember,
} from '@/lib/firebase/schema';
import {
  FIXED, OTHER, PaymentLine, SALARIES, buildChecklist, paymentsLineFor, countsInCash, monthCollections, monthLabel, nextMonth, rateFor, splitsFor,
} from '@/lib/payments/checklist';
import { PrimaryButton, SecondaryButton, fieldClass } from '@/components/ui/Button';
import { PayersModal } from './PayersModal';

const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const newId = (p: string) => `${p}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
const r2 = (n: number) => Math.round(n * 100) / 100;
const parseAmount = (v: string) => { const n = parseFloat(v.replace(/,/g, '').replace(/[^0-9.-]/g, '')); return Number.isFinite(n) ? r2(n) : NaN; };
/** Merges a patch into a line's state; undefined removes a field. */
const mergeState = (old: PaymentLineState | undefined, patch: Partial<PaymentLineState>): PaymentLineState =>
  Object.fromEntries(Object.entries({ ...(old || {}), ...patch }).filter(([, v]) => v !== undefined)) as PaymentLineState;

/** Monthly checklist of what the company has to pay, against the cash it has (custom tier). */
export function PaymentsView() {
  const { user, dbUser, dbCompany, loading: authLoading } = useAuth();
  const { formatCurrency, baseCurrencyCode } = useAppSettings();
  const base = baseCurrencyCode || dbCompany?.currency || 'USD';
  const isAdmin = dbUser?.role === 'admin' || isSuperadminEmail(user?.email);
  const enabled = !!dbCompany?.features?.payments;

  const [month, setMonth] = useState(thisMonth());
  const [forecast, setForecast] = useState<ForecastProfile | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [categories, setCategories] = useState<TeamCategory[]>([]);
  const [overheads, setOverheads] = useState<OverheadsProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payersOpen, setPayersOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [splitting, setSplitting] = useState<PaymentLine | null>(null);
  const [fetchingRates, setFetchingRates] = useState(false);
  // Collapsed sections and teams, remembered in this browser
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('payments.collapsed') || '[]')); } catch { return new Set(); }
  });
  const toggleCollapsed = (key: string) => setCollapsed(prev => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    try { localStorage.setItem('payments.collapsed', JSON.stringify([...next])); } catch { /* not available */ }
    return next;
  });

  const loadSources = useRef(async () => {});
  loadSources.current = async () => {
    const [m, c, o] = await Promise.all([getTeamMembers(), getCategories(), getOverheadsProfile()]);
    setMembers(m); setCategories(c); setOverheads(o);
  };

  useEffect(() => {
    if (authLoading || !isAdmin || !enabled || !dbUser?.companyId) return;
    let alive = true;
    (async () => {
      try {
        const [f] = await Promise.all([getForecastProfile(), loadSources.current()]);
        if (alive) setForecast(f);
      } catch (e) { console.error(e); setError('Could not load the payments.'); }
      if (alive) setLoading(false);
    })();
    const stopForecast = subscribeForecastProfile(f => setForecast(f));
    const stopSources = subscribeRemoteChanges(['teamMembers', 'categories', 'overheadsProfile'], () => { loadSources.current().catch(console.error); }, 1500);
    return () => { alive = false; stopForecast(); stopSources(); };
  }, [authLoading, isAdmin, enabled, dbUser?.companyId]);

  const setup: PaymentsSetup = forecast?.paymentsSetup || { payers: [] };
  const payers = setup.payers || [];
  const pm: PaymentMonth = forecast?.payments?.[month] || {};
  const sections = useMemo(() => buildChecklist({ month, members, categories, overheads, forecast }), [month, members, categories, overheads, forecast]);
  // Groups switched off still show, but aren't counted in the totals or account balances
  const excluded = new Set(setup.excluded || []);
  const isCounted = (l: PaymentLine) => !excluded.has(l.section) && !excluded.has(`${l.section}/${l.group || ''}`);
  const allLines = sections.flatMap(s => s.lines);
  const lines = allLines.filter(isCounted);
  const toggleExcluded = (key: string) => {
    const next = new Set(excluded);
    if (next.has(key)) next.delete(key); else next.add(key);
    writeSetup({ ...setup, excluded: [...next] });
  };

  // ---------- writes (shown at once, then saved) ----------
  const fail = (e: unknown) => { console.error(e); setError('Could not save. Check your connection and try again.'); };
  const writeMonth = (m: string, change: (p: PaymentMonth) => PaymentMonth) => {
    const next = change(forecast?.payments?.[m] || {});
    setForecast(f => (f ? { ...f, payments: { ...(f.payments || {}), [m]: next } } : f));
    return savePaymentsMonth(m, next).catch(fail);
  };
  const setStates = (patches: Record<string, Partial<PaymentLineState>>, m = month) =>
    writeMonth(m, p => {
      const states = { ...(p.states || {}) };
      Object.entries(patches).forEach(([k, patch]) => {
        const st = mergeState(states[k], patch);
        if (Object.keys(st).length) states[k] = st; else delete states[k];
      });
      return { ...p, states };
    });
  const writeSetup = (next: PaymentsSetup) => {
    setForecast(f => (f ? { ...f, paymentsSetup: next } : f));
    return savePaymentsSetup(next).catch(fail);
  };
  type Lines = Pick<ForecastProfile, 'rows' | 'outflows' | 'groups'>;
  const writeForecast = (change: (p: Lines) => Lines) => {
    setForecast(f => (f ? { ...f, ...change({ rows: f.rows || [], outflows: f.outflows || [], groups: f.groups || [] }) } : f));
    return updateForecastLines(change).catch(fail);
  };

  // Forecast edits, as pure functions so several can run in one save
  // The forecast line that holds payments added here for a section (created when needed)
  const ensurePaymentsLine = (section: string, groupId?: string) => (p: Lines): Lines => {
    const def = paymentsLineFor(section, groupId);
    if (p.outflows.some(o => o.id === def.id)) return p;
    return { ...p, outflows: [...p.outflows, { id: def.id, name: def.name, type: 'custom', monthlyAmounts: {}, monthlyPills: {}, paymentsSection: section, ...(groupId ? { groupId } : {}) }] };
  };
  const groupIdOf = (section: string) => (forecast?.groups || []).find(g => g.name === section)?.id;
  const setPillAmount = (outflowId: string, m: string, pillId: string, amount: number) => (p: Lines): Lines => ({
    ...p,
    outflows: p.outflows.map(o => (o.id !== outflowId ? o : { ...o, monthlyPills: { ...(o.monthlyPills || {}), [m]: (o.monthlyPills?.[m] || []).map(x => (x.id === pillId ? { ...x, amount, ...(x.sourceKey ? { locked: true } : {}) } : x)) } })),
  });
  const setPillPaid = (outflowId: string, m: string, pillId: string, paid: boolean, amount?: number) => (p: Lines): Lines => ({
    ...p,
    outflows: p.outflows.map(o => (o.id !== outflowId ? o : {
      ...o,
      monthlyPills: { ...(o.monthlyPills || {}), [m]: (o.monthlyPills?.[m] || []).map(x => (x.id === pillId ? { ...x, paid: paid || undefined, ...(amount !== undefined ? { amount } : {}) } : x)) },
    })),
  });
  const addPill = (outflowId: string, m: string, pill: { id: string; amount: number; paid?: boolean; description?: string }) => (p: Lines): Lines => ({
    ...p,
    outflows: p.outflows.map(o => (o.id !== outflowId ? o : { ...o, monthlyPills: { ...(o.monthlyPills || {}), [m]: [...(o.monthlyPills?.[m] || []), pill] } })),
  });
  const removePill = (outflowId: string, m: string, pillId: string) => (p: Lines): Lines => ({
    ...p,
    outflows: p.outflows.map(o => {
      if (o.id !== outflowId) return o;
      const monthlyPills = { ...(o.monthlyPills || {}) };
      const left = (monthlyPills[m] || []).filter(x => x.id !== pillId);
      if (left.length) monthlyPills[m] = left; else delete monthlyPills[m];
      return { ...o, monthlyPills };
    }),
  });
  const setCommissionPaid = (rowId: string, m: string, pillId: string, person: string, paid: boolean) => (p: Lines): Lines => ({
    ...p,
    rows: p.rows.map(r => {
      if (r.id !== rowId || !r.cells?.[m]) return r;
      return {
        ...r,
        cells: {
          ...r.cells,
          [m]: {
            ...r.cells[m],
            collections: (r.cells[m].collections || []).map(x => {
              if (x.id !== pillId) return x;
              const set = new Set(x.commissionPaid || []);
              if (paid) set.add(person); else set.delete(person);
              return { ...x, commissionPaid: set.size ? [...set] : undefined };
            }),
          },
        },
      };
    }),
  });
  const chain = (...fns: ((p: Lines) => Lines)[]) => (p: Lines) => fns.reduce((acc, fn) => fn(acc), p);

  const togglePaid = (l: PaymentLine) => {
    const paid = !l.paid;
    const stamp: Partial<PaymentLineState> = paid
      ? { paidOn: Date.now(), payerId: l.payerId, paidAmount: undefined, movedTo: undefined }
      : { paidOn: undefined, payerId: undefined, paidAmount: undefined };
    if (l.kind === 'expense') {
      writeForecast(setPillPaid(l.outflowId!, month, l.pillId!, paid));
      setStates({ [l.key]: stamp });
    } else if (l.kind === 'repeating') {
      // The month's repeating amount becomes a paid expense of that month in the forecast
      const id = newId('opill');
      writeForecast(addPill(l.outflowId!, month, { id, amount: l.amount, paid: true }));
      setStates({ [`expense:${l.outflowId}:${id}`]: stamp });
    } else if (l.kind === 'commission') {
      writeForecast(setCommissionPaid(l.rowId!, month, l.pillId!, l.person!, paid));
      setStates({ [l.key]: stamp });
    } else {
      setStates({ [l.key]: { ...stamp, paid: paid || undefined } });
    }
  };

  const setPartial = (l: PaymentLine, value: number) => {
    if (!Number.isFinite(value) || value <= 0) { setStates({ [l.key]: { paidAmount: undefined } }); return; }
    if (value >= l.amount) { togglePaid(l); return; }
    setStates({ [l.key]: { paidAmount: value } });
  };

  const setAmount = (l: PaymentLine, value: number) => {
    if (!Number.isFinite(value) || value < 0) return;
    if (l.kind === 'manual') {
      writeMonth(month, p => ({ ...p, manual: (p.manual || []).map(i => (i.id === l.manualId ? { ...i, amount: value } : i)) }));
    } else if (l.kind === 'expense') {
      writeForecast(setPillAmount(l.outflowId!, month, l.pillId!, value));
    } else if (l.kind === 'card') {
      setStates({ [l.key]: { amount: value } }); // the statement, even when it equals the estimate
    } else {
      setStates({ [l.key]: { amount: value === l.calculated ? undefined : value } });
    }
  };

  const setRecurring = (id: string, change: (r: RecurringPayment) => RecurringPayment | null) =>
    writeSetup({ ...setup, recurring: (setup.recurring || []).map(r => (r.id === id ? change(r) : r)).filter(Boolean) as RecurringPayment[] });

  const setPayer = (l: PaymentLine, payerId: string) => {
    if (l.kind === 'recurring' && !l.paid) {
      setRecurring(l.recurringId!, r => ({ ...r, payerId }));
    } else if (l.kind === 'manual') {
      writeMonth(month, p => ({ ...p, manual: (p.manual || []).map(i => (i.id === l.manualId ? { ...i, payerId } : i)) }));
    } else if (l.paid) {
      setStates({ [l.key]: { payerId } });
    } else if (l.sourceKey) {
      // This month's choice; later months start from it too
      writeMonth(month, p => ({ ...p, payerOf: { ...(p.payerOf || {}), [l.sourceKey!]: payerId } }));
      writeSetup({ ...setup, payerOf: { ...(setup.payerOf || {}), [l.sourceKey]: payerId } });
    }
  };

  const saveSplit = (sourceKey: string, parts: PaymentSplit[]) =>
    writeMonth(month, p => ({ ...p, splits: { ...(p.splits || {}), [sourceKey]: parts } }));

  // Account balances (in their own currency) and exchange rates
  const rateOf = (currency?: string) => rateFor(forecast, month, currency || base, base);
  const setBalance = (payerId: string, value: number | undefined) =>
    writeMonth(month, p => {
      const balances = { ...(p.balances || {}) };
      if (value === undefined) delete balances[payerId]; else balances[payerId] = value;
      return { ...p, balances };
    });
  const setRate = (currency: string, value: number) => {
    if (!(value > 0)) return;
    writeMonth(month, p => ({ ...p, rates: { ...(p.rates || {}), [currency]: value } }));
    writeSetup({ ...setup, rates: { ...(setup.rates || {}), [currency]: value } });
  };
  const fetchRates = async () => {
    const wanted = [...new Set(payers.map(p => p.currency || base).filter(c => c !== base))];
    if (!wanted.length) return;
    setFetchingRates(true);
    try {
      // European Central Bank reference rates (free, no key)
      const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${base}&symbols=${wanted.join(',')}`);
      if (!res.ok) throw new Error(String(res.status));
      const json = await res.json() as { rates: Record<string, number> };
      const rates: Record<string, number> = {};
      Object.entries(json.rates || {}).forEach(([c, perBase]) => { if (perBase > 0) rates[c] = Math.round((1 / perBase) * 1e6) / 1e6; });
      writeMonth(month, p => ({ ...p, rates: { ...(p.rates || {}), ...rates } }));
      writeSetup({ ...setup, rates: { ...(setup.rates || {}), ...rates } });
      const missing = wanted.filter(c => !rates[c]);
      if (missing.length) setError(`No rate found for ${missing.join(', ')}. Type it in.`);
    } catch (e) { console.error(e); setError('Could not get the rates. Type them in.'); }
    setFetchingRates(false);
  };

  // What's left unpaid goes to next month as a forecast expense: forecast expenses move there (the
  // paid part stays, marked paid); anything else becomes an expense of next month, marked as moved.
  const moveToNext = (list: PaymentLine[]) => {
    const to = nextMonth(month);
    const forecastEdits: ((p: Lines) => Lines)[] = [];
    const statePatches: Record<string, Partial<PaymentLineState>> = {};
    const nextPayers: Record<string, string> = {};
    list.filter(l => l.remaining > 0).forEach(l => {
      const desc = l.addedHere ? l.name : l.detail;
      if (l.kind === 'expense') {
        forecastEdits.push(l.paidAmount > 0
          ? chain(setPillPaid(l.outflowId!, month, l.pillId!, true, l.paidAmount), addPill(l.outflowId!, to, { id: newId('opill'), amount: l.remaining, description: desc }))
          : chain(removePill(l.outflowId!, month, l.pillId!), addPill(l.outflowId!, to, { id: l.pillId!, amount: l.amount, description: desc })));
        if (l.paidAmount > 0) statePatches[l.key] = { paidAmount: undefined, paidOn: Date.now(), payerId: l.payerId };
        return;
      }
      const section = l.section;
      const gid = groupIdOf(section);
      const line = paymentsLineFor(section, gid);
      const id = newId('opill');
      forecastEdits.push(chain(ensurePaymentsLine(section, gid), addPill(line.id, to, { id, amount: l.remaining, description: `${l.name}${l.detail && l.kind !== 'card' ? ` · ${l.detail}` : ''} · moved from ${monthLabel(month)}` })));
      if (l.payerId) nextPayers[`pill:${id}`] = l.payerId;
      statePatches[l.key] = { movedTo: to, movedRef: `${line.id}:${id}` };
    });
    if (forecastEdits.length) writeForecast(chain(...forecastEdits));
    if (Object.keys(statePatches).length) setStates(statePatches);
    if (Object.keys(nextPayers).length) writeMonth(to, p => ({ ...p, payerOf: { ...(p.payerOf || {}), ...nextPayers } }));
  };

  const undoMove = (l: PaymentLine) => {
    const ref = l.state.movedRef;
    if (ref) {
      const [outflowId, pillId] = ref.split(':');
      writeForecast(removePill(outflowId, l.movedTo!, pillId));
    } else {
      // Moved before payments became forecast expenses
      writeMonth(l.movedTo!, p => ({ ...p, manual: (p.manual || []).filter(i => !(i.carriedFrom === month && i.name === l.name && Math.abs(i.amount - (l.amount - l.paidAmount)) < 0.01)) }));
    }
    setStates({ [l.key]: { movedTo: undefined, movedRef: undefined } });
  };

  // A payment added here: a forecast expense of this month (a new group is created in the forecast too)
  const addPayment = (item: { section: string; name: string; amount: number; payerId?: string; note?: string; newGroup?: boolean }) => {
    const id = newId('opill');
    let gid = item.newGroup ? undefined : groupIdOf(item.section);
    const edits: ((p: Lines) => Lines)[] = [];
    if (item.newGroup) {
      gid = newId('grp');
      const colors = ['accent', 'info', 'positive', 'warning', 'clay', 'sky', 'navy', 'cyan', 'forest', 'olive', 'brown', 'rose', 'sand'] as const;
      const color = colors[(forecast?.groups || []).length % colors.length];
      const newGid = gid;
      edits.push(p => ({ ...p, groups: [...(p.groups || []), { id: newGid, name: item.section, color }] }));
    }
    const line = paymentsLineFor(item.section, gid);
    edits.push(ensurePaymentsLine(item.section, gid), addPill(line.id, month, { id, amount: item.amount, description: [item.name, item.note].filter(Boolean).join(' · ') }));
    writeForecast(chain(...edits));
    if (item.payerId) writeMonth(month, p => ({ ...p, payerOf: { ...(p.payerOf || {}), [`pill:${id}`]: item.payerId! } }));
  };

  const deleteManual = (l: PaymentLine) => {
    if (l.kind === 'expense' && l.addedHere) {
      if (!confirm(`Delete "${l.name}"? It is removed from the forecast too.`)) return;
      writeForecast(removePill(l.outflowId!, month, l.pillId!));
      return;
    }
    if (l.kind === 'recurring') {
      const r = (setup.recurring || []).find(x => x.id === l.recurringId);
      if (!r) return;
      if (!confirm(`Stop "${r.name}" from ${monthLabel(month)} on? Earlier months keep it.`)) return;
      setRecurring(r.id, x => (x.startMonth >= month ? null : { ...x, endMonth: nextMonth(month, -1) }));
      return;
    }
    writeMonth(month, p => {
      const states = { ...(p.states || {}) };
      delete states[l.key];
      return { ...p, states, manual: (p.manual || []).filter(i => i.id !== l.manualId) };
    });
  };

  // ---------- totals ----------
  const collections = monthCollections(forecast, month);
  const openingCash = month === forecast?.openingMonthKey ? forecast?.startingBankBalance : undefined;
  // Accounts: balance in their currency, converted at the month's rate
  const accounts = payers.map(p => {
    const currency = p.currency || base;
    const rate = rateOf(currency);
    const toNative = (n: number) => (rate ? r2(n / rate) : undefined);
    const mine = lines.filter(l => l.payerId === p.id);
    const paid = r2(mine.reduce((t, l) => t + l.paidAmount, 0));
    const pending = r2(mine.reduce((t, l) => t + l.remaining, 0));
    const start = pm.balances?.[p.id];
    const startBase = start !== undefined && rate ? r2(start * rate) : undefined;
    const endNative = start !== undefined && rate ? r2(start - toNative(paid)! - toNative(pending)!) : undefined;
    return { payer: p, currency, rate, start, startBase, paid, pending, paidNative: toNative(paid), pendingNative: toNative(pending), endNative };
  });
  const withBalances = accounts.filter(a => a.payer.inCash && a.start !== undefined);
  const balancesTotal = withBalances.length ? r2(withBalances.reduce((t, a) => t + (a.startBase ?? 0), 0)) : undefined;
  const ACCOUNTS_KEY = '__accounts';
  const accountsOpen = !collapsed.has(ACCOUNTS_KEY);
  const accountsTotal = (() => {
    const counted = accounts.filter(a => a.payer.inCash && a.startBase !== undefined);
    if (!counted.length) return null;
    return { start: r2(counted.reduce((t, a) => t + a.startBase!, 0)), left: r2(counted.reduce((t, a) => t + a.startBase! - a.paid - a.pending, 0)) };
  })();
  const missingRates = [...new Set(accounts.filter(a => a.start !== undefined && !a.rate).map(a => a.currency))];
  const bankCash = balancesTotal ?? pm.bankCash ?? openingCash;
  const inCash = (l: PaymentLine) => countsInCash(payers, l.payerId);
  const sum = (list: PaymentLine[], f: (l: PaymentLine) => number) => r2(list.reduce((s, l) => s + f(l), 0));
  const paidCash = sum(lines.filter(inCash), l => l.paidAmount);
  const pendingCash = sum(lines.filter(inCash), l => l.remaining);
  const paidAll = sum(lines, l => l.paidAmount);
  const pendingAll = sum(lines, l => l.remaining);
  const cashNow = bankCash !== undefined ? r2(bankCash + collections.received - paidCash) : undefined;
  const cashEnd = cashNow !== undefined ? r2(cashNow + collections.expected - pendingCash) : undefined;
  const unpaidCount = lines.filter(l => l.remaining > 0).length;
  // Still to pay to partners vs the rest of the team (partner teams set in Accounts)
  const partnerIds = new Set(setup.partnerTeams ?? categories.filter(c => /partner/i.test(c.name)).map(c => c.id!));
  const partnerTeamNames = new Set(categories.filter(c => partnerIds.has(c.id!)).map(c => c.name));
  const partnerPeople = members.filter(m => m.category && partnerIds.has(m.category)).map(m => m.name.toLowerCase());
  const isPartnerLine = (l: PaymentLine) => (l.kind === 'salary' ? partnerTeamNames.has(l.group || '') : partnerPeople.some(n => l.name.toLowerCase().startsWith(n)));
  const salaryLines = lines.filter(l => l.section === SALARIES);
  const pendingPartners = sum(salaryLines.filter(isPartnerLine), l => l.remaining);
  const pendingTeam = sum(salaryLines.filter(l => !isPartnerLine(l)), l => l.remaining);
  const pendingOther = r2(pendingAll - pendingPartners - pendingTeam);

  // ---------- render ----------
  if (authLoading || (enabled && isAdmin && loading)) {
    return <div className="flex h-full items-center justify-center text-ink-500 dark:text-ink-400"><RefreshCw size={20} className="animate-spin mr-2 text-accent-500" /> Loading payments…</div>;
  }
  if (!isAdmin || !enabled) {
    return (
      <div className="max-w-xl mx-auto mt-24 p-8 rounded-3xl border border-ink-200 dark:border-ink-800 bg-white dark:bg-ink-900 text-center">
        <Lock size={28} className="mx-auto text-ink-400 mb-3" />
        <h1 className="text-lg font-bold text-ink-900 dark:text-ink-100">Payments</h1>
        <p className="text-sm text-ink-500 dark:text-ink-400 mt-2">{!isAdmin ? 'Only admins can see the payments checklist.' : 'The payments checklist is part of a custom plan. Contact us to switch it on.'}</p>
      </div>
    );
  }
  if (!forecast) {
    return (
      <div className="max-w-xl mx-auto mt-24 p-8 rounded-3xl border border-ink-200 dark:border-ink-800 bg-white dark:bg-ink-900 text-center">
        <h1 className="text-lg font-bold text-ink-900 dark:text-ink-100">Payments</h1>
        <p className="text-sm text-ink-500 dark:text-ink-400 mt-2">Open the <Link href="/forecast" className="text-accent-700 dark:text-accent-400 font-semibold hover:underline">Financial forecast</Link> once to set it up; the checklist uses its expenses and bank cash.</p>
      </div>
    );
  }

  const money = (n: number) => formatCurrency(n);
  const sectionTitles = [...new Set([SALARIES, FIXED, ...sections.map(s => s.title), OTHER])];

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-ink-900 dark:text-ink-100 tracking-tight">Payments</h1>
            <p className="text-sm text-ink-500 dark:text-ink-400 mt-1 max-w-md">What has to be paid this month (salaries, fixed costs, suppliers and consultants, commissions) against the cash you have.</p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-xl border border-ink-200 dark:border-ink-800 bg-white dark:bg-ink-900">
                <button onClick={() => setMonth(nextMonth(month, -1))} className="p-2 text-ink-500 hover:text-ink-800 dark:hover:text-ink-200" aria-label="Previous month"><ChevronLeft size={16} /></button>
                <span className="px-2 text-sm font-semibold text-ink-800 dark:text-ink-200 w-[90px] text-center">{monthLabel(month)}</span>
                <button onClick={() => setMonth(nextMonth(month))} className="p-2 text-ink-500 hover:text-ink-800 dark:hover:text-ink-200" aria-label="Next month"><ChevronRight size={16} /></button>
              </div>
              <SecondaryButton onClick={() => setPayersOpen(true)} className="flex items-center gap-1.5"><Settings2 size={14} /> Accounts</SecondaryButton>
            </div>
            {/* Always takes its line, so the header doesn't move between months */}
            <button
              onClick={() => setMonth(thisMonth())}
              className={`text-xs font-semibold text-accent-700 dark:text-accent-400 hover:underline ${month === thisMonth() ? 'invisible' : ''}`}
              tabIndex={month === thisMonth() ? -1 : 0}
            >
              Back to this month
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-negative-50 dark:bg-negative-950/30 border border-negative-200 dark:border-negative-900 text-sm text-negative-700 dark:text-negative-300">
            {error}<button onClick={() => setError('')} aria-label="Dismiss"><X size={14} /></button>
          </div>
        )}
        {!payers.length && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-info-50 dark:bg-info-950/30 border border-info-200 dark:border-info-900 text-sm text-info-800 dark:text-info-200">
            Add your bank accounts (each in its currency) and other payers, such as a partner&apos;s own company, to enter balances and choose who pays each line.
            <button onClick={() => setPayersOpen(true)} className="font-semibold hover:underline">Set up accounts</button>
          </div>
        )}

        {/* Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-white dark:bg-ink-900 border border-ink-200 dark:border-ink-800">
            <label className="text-xs font-medium text-ink-500 dark:text-ink-400" htmlFor="bank-cash">Bank cash at the start of {monthLabel(month)}</label>
            {balancesTotal !== undefined ? (
              <>
                <p className="mt-1 text-xl font-bold text-ink-900 dark:text-ink-100 tabular-nums">{money(balancesTotal)}</p>
                <p className="text-[11px] text-ink-500 dark:text-ink-400 mt-1">{missingRates.length ? `Missing a rate for ${missingRates.join(', ')}` : `Sum of ${withBalances.length} account${withBalances.length === 1 ? '' : 's'} in ${base}`}</p>
              </>
            ) : (<>
            <input
              id="bank-cash"
              key={`${month}_${pm.bankCash ?? ''}`}
              defaultValue={pm.bankCash ?? ''}
              placeholder={openingCash !== undefined ? String(openingCash) : 'Enter amount'}
              inputMode="decimal"
              onBlur={e => { const v = e.currentTarget.value.trim() === '' ? undefined : parseAmount(e.currentTarget.value); if (v === undefined || Number.isFinite(v)) writeMonth(month, p => ({ ...p, bankCash: v })); }}
              className="mt-1 w-full bg-transparent text-xl font-bold text-ink-900 dark:text-ink-100 tabular-nums outline-none border-b border-dashed border-ink-300 dark:border-ink-700 focus:border-accent-500"
            />
            <p className="text-[11px] text-ink-500 dark:text-ink-400 mt-1">{pm.bankCash === undefined && openingCash !== undefined ? 'From the forecast’s opening bank cash' : payers.length ? 'Or enter each account’s balance below' : 'Accounts that count as company cash'}</p>
            </>)}
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-ink-900 border border-ink-200 dark:border-ink-800">
            <p className="text-xs font-medium text-ink-500 dark:text-ink-400">Cash now</p>
            <p className="text-xl font-bold text-ink-900 dark:text-ink-100 tabular-nums mt-1">{cashNow !== undefined ? money(cashNow) : '–'}</p>
            <p className="text-[11px] text-ink-500 dark:text-ink-400 mt-1">+{money(collections.received)} received · −{money(paidCash)} paid</p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-ink-900 border border-ink-200 dark:border-ink-800">
            <p className="text-xs font-medium text-ink-500 dark:text-ink-400">Still to pay</p>
            <p className="text-xl font-bold text-negative-600 dark:text-negative-400 tabular-nums mt-1">{money(pendingAll)}</p>
            <div className="mt-1.5 space-y-0.5 text-[11px] text-ink-500 dark:text-ink-400 tabular-nums">
              <p className="flex justify-between gap-2"><span>Team salaries</span><span className="font-semibold text-ink-700 dark:text-ink-300">{money(pendingTeam)}</span></p>
              <p className="flex justify-between gap-2"><span>Partners</span><span className="font-semibold text-ink-700 dark:text-ink-300">{money(pendingPartners)}</span></p>
              <p className="flex justify-between gap-2"><span>Everything else</span><span className="font-semibold text-ink-700 dark:text-ink-300">{money(pendingOther)}</span></p>
              <p>{unpaidCount} payment{unpaidCount === 1 ? '' : 's'} · {money(paidAll)} paid of {money(r2(paidAll + pendingAll))}</p>
            </div>
          </div>
          <div className={`p-4 rounded-2xl border ${cashEnd !== undefined && cashEnd < 0 ? 'bg-negative-50 dark:bg-negative-950/30 border-negative-200 dark:border-negative-900' : 'bg-white dark:bg-ink-900 border-ink-200 dark:border-ink-800'}`}>
            <p className="text-xs font-medium text-ink-500 dark:text-ink-400">Cash at the end of the month</p>
            <p className={`text-xl font-bold tabular-nums mt-1 ${cashEnd !== undefined && cashEnd < 0 ? 'text-negative-700 dark:text-negative-300' : 'text-positive-700 dark:text-positive-400'}`}>{cashEnd !== undefined ? money(cashEnd) : '–'}</p>
            <p className="text-[11px] text-ink-500 dark:text-ink-400 mt-1">
              {cashEnd !== undefined && cashEnd < 0 ? `Short by ${money(-cashEnd)}. ` : ''}+{money(collections.expected)} expected · −{money(pendingCash)} to pay
            </p>
          </div>
        </div>

        {accounts.length > 0 && (
          <div className="rounded-2xl bg-white dark:bg-ink-900 border border-ink-200 dark:border-ink-800 overflow-hidden">
            <div className={`flex items-center justify-between gap-3 px-4 py-2.5 bg-ink-50 dark:bg-ink-950/50 ${accountsOpen ? 'border-b border-ink-200 dark:border-ink-800' : ''}`}>
              <button onClick={() => toggleCollapsed(ACCOUNTS_KEY)} aria-expanded={accountsOpen} className="text-sm font-bold text-ink-800 dark:text-ink-200 flex items-center gap-2 hover:text-ink-950 dark:hover:text-ink-50">
                <ChevronDown size={15} className={`text-ink-500 transition-transform ${accountsOpen ? '' : '-rotate-90'}`} />
                <Landmark size={14} /> Accounts
                {!accountsOpen && accountsTotal && (
                  <span className="ml-2 text-xs font-normal text-ink-500 dark:text-ink-400 tabular-nums">
                    {money(accountsTotal.start)} → <span className={`font-semibold ${accountsTotal.left < 0 ? 'text-negative-700 dark:text-negative-300' : 'text-ink-800 dark:text-ink-100'}`}>{money(accountsTotal.left)}</span> left
                  </span>
                )}
              </button>
              {accountsOpen && accounts.some(a => a.currency !== base) && (
                <button onClick={fetchRates} disabled={fetchingRates} className="text-xs font-semibold text-accent-700 dark:text-accent-400 hover:underline disabled:opacity-50" title="European Central Bank reference rates">
                  {fetchingRates ? 'Getting rates…' : 'Get today’s rates'}
                </button>
              )}
            </div>
            {accountsOpen && (<>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-ink-500 dark:text-ink-400 text-right">
                    <th className="text-left font-medium px-4 py-2">Account</th>
                    <th className="font-medium px-3 py-2">Rate ({base} per 1)</th>
                    <th className="font-medium px-3 py-2">Balance at start</th>
                    <th className="font-medium px-3 py-2">Paid</th>
                    <th className="font-medium px-3 py-2">To pay</th>
                    <th className="font-medium px-3 py-2">Left after paying</th>
                    <th className="font-medium px-4 py-2 bg-ink-50/60 dark:bg-ink-950/30">In {base}: start → left</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100 dark:divide-ink-800">
                  {accounts.map(a => {
                    const nat = (n?: number) => (n === undefined ? '–' : `${a.currency} ${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`);
                    return (
                      <tr key={a.payer.id} className="text-right tabular-nums">
                        <td className="text-left px-4 py-2">
                          <span className="font-semibold text-ink-800 dark:text-ink-100">{a.payer.name}</span>
                          <span className="ml-1.5 text-xs text-ink-500 dark:text-ink-400">{a.currency}{!a.payer.inCash ? ' · outside company cash' : ''}</span>
                        </td>
                        <td className="px-3 py-2">
                          {a.currency === base ? <span className="text-ink-400">–</span> : (
                            <input
                              key={`${month}_${a.currency}_${a.rate ?? ''}`}
                              defaultValue={a.rate ?? ''}
                              placeholder="Rate"
                              inputMode="decimal"
                              onBlur={e => { const v = parseFloat(e.currentTarget.value.replace(',', '.')); if (v > 0 && v !== a.rate) setRate(a.currency, v); }}
                              className={`${fieldClass} py-1 text-xs text-right w-24 ${!a.rate ? 'border-warning-400' : ''}`}
                              aria-label={`${base} per 1 ${a.currency}`}
                            />
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <input
                            key={`${month}_${a.payer.id}_${a.start ?? ''}`}
                            defaultValue={a.start ?? ''}
                            placeholder={a.currency}
                            inputMode="decimal"
                            onBlur={e => { const t = e.currentTarget.value.trim(); const v = t === '' ? undefined : parseAmount(t); if (v === undefined || Number.isFinite(v)) { if (v !== a.start) setBalance(a.payer.id, v); } }}
                            className={`${fieldClass} py-1 text-xs text-right w-32`}
                            aria-label={`${a.payer.name} balance at the start of the month`}
                          />
                        </td>
                        <td className="px-3 py-2 text-ink-600 dark:text-ink-300">{a.paid ? nat(a.paidNative) : ''}</td>
                        <td className="px-3 py-2 font-semibold text-negative-600 dark:text-negative-400">{a.pending ? nat(a.pendingNative) : ''}</td>
                        <td className={`px-4 py-2 font-bold ${a.endNative !== undefined && a.endNative < 0 ? 'text-negative-700 dark:text-negative-300' : 'text-ink-800 dark:text-ink-100'}`}>
                          {a.endNative !== undefined ? nat(a.endNative) : ''}
                        </td>
                        <td className="px-4 py-2 bg-ink-50/60 dark:bg-ink-950/30 text-xs whitespace-nowrap">
                          {a.startBase !== undefined ? (
                            <>
                              <span className="text-ink-600 dark:text-ink-300">{money(a.startBase)}</span>
                              <span className="text-ink-400 mx-1">→</span>
                              <span className={`font-semibold ${a.endNative !== undefined && a.endNative < 0 ? 'text-negative-700 dark:text-negative-300' : 'text-ink-800 dark:text-ink-100'}`}>{money(r2(a.startBase - a.paid - a.pending))}</span>
                            </>
                          ) : a.start !== undefined ? <span className="text-warning-700 dark:text-warning-400">Add the rate</span> : ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {accounts.some(a => a.startBase !== undefined) && (() => {
                  const counted = accounts.filter(a => a.payer.inCash && a.startBase !== undefined);
                  const start = r2(counted.reduce((t, a) => t + a.startBase!, 0));
                  const left = r2(counted.reduce((t, a) => t + a.startBase! - a.paid - a.pending, 0));
                  return (
                    <tfoot>
                      <tr className="border-t-2 border-ink-200 dark:border-ink-700 text-right tabular-nums">
                        <td colSpan={6} className="text-left px-4 py-2 text-xs font-semibold text-ink-700 dark:text-ink-300">Total of company-cash accounts</td>
                        <td className="px-4 py-2 bg-ink-50/60 dark:bg-ink-950/30 text-xs whitespace-nowrap">
                          <span className="text-ink-600 dark:text-ink-300">{money(start)}</span>
                          <span className="text-ink-400 mx-1">→</span>
                          <span className={`font-bold ${left < 0 ? 'text-negative-700 dark:text-negative-300' : 'text-ink-900 dark:text-ink-50'}`}>{money(left)}</span>
                        </td>
                      </tr>
                    </tfoot>
                  );
                })()}
              </table>
            </div>
            <p className="px-4 py-2 text-[11px] text-ink-500 dark:text-ink-400 border-t border-ink-100 dark:border-ink-800">Each account&apos;s payments are converted from {base} at its rate. &quot;Left after paying&quot; leaves out collections, which aren&apos;t assigned to an account; they are in the end-of-month cash above. Change who pays a line in the checklist to balance the accounts.</p>
            </>)}
          </div>
        )}

        {/* Checklist */}
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-ink-800 dark:text-ink-200">Checklist</h2>
          <div className="flex items-center gap-2">
            {unpaidCount > 0 && (
              <SecondaryButton onClick={() => { if (confirm(`Move what is still unpaid (${money(pendingAll)}) to ${monthLabel(nextMonth(month))}?`)) moveToNext(lines); }} className="flex items-center gap-1.5 text-xs">
                <ArrowRightCircle size={14} /> Move unpaid to {monthLabel(nextMonth(month))}
              </SecondaryButton>
            )}
            <PrimaryButton onClick={() => setAdding(true)} className="flex items-center gap-1.5 text-xs"><Plus size={14} /> Add payment</PrimaryButton>
          </div>
        </div>

        {adding && (
          <AddPaymentForm
            sections={sectionTitles}
            payers={payers}
            defaultPayerId={setup.defaultPayerId}
            onCancel={() => setAdding(false)}
            groups={(forecast?.groups || []).map(g => g.name)}
            onAdd={(item, repeat) => {
              if (repeat) {
                const { newGroup, ...rest } = item;
                if (newGroup) writeForecast(p => ({ ...p, groups: [...(p.groups || []), { id: newId('grp'), name: item.section, color: 'accent' }] }));
                writeSetup({ ...setup, recurring: [...(setup.recurring || []), { id: newId('rec'), ...rest, every: repeat.every, startMonth: month, ...(repeat.until ? { endMonth: repeat.until } : {}) }] });
              } else addPayment(item);
              setAdding(false);
            }}
          />
        )}

        {!sections.length && (
          <p className="text-sm text-ink-500 dark:text-ink-400 py-10 text-center">Nothing to pay in {monthLabel(month)}.</p>
        )}

        {sections.map(section => {
          const paid = section.lines.filter(l => l.paid).length;
          const sectionOff = excluded.has(section.title);
          const pending = sum(section.lines.filter(isCounted), l => l.remaining);
          const open = !collapsed.has(section.title);
          const eye = (key: string, off: boolean) => (
            <span
              role="button"
              tabIndex={0}
              onClick={e => { e.stopPropagation(); toggleExcluded(key); }}
              onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); toggleExcluded(key); } }}
              title={off ? 'Not counted in the totals · click to count it' : 'Counted in the totals · click to leave it out'}
              className={`inline-flex items-center gap-1 text-[11px] font-medium rounded px-1 ${off ? 'text-ink-400' : 'text-ink-500 dark:text-ink-400 hover:text-ink-800 dark:hover:text-ink-200'}`}
            >
              {off ? <EyeOff size={13} /> : <Eye size={13} />}{off ? 'Not counted' : ''}
            </span>
          );
          const groups = [...new Set(section.lines.map(l => l.group || ''))];
          const grouped = groups.length > 1 || !!groups[0];
          const row = (l: PaymentLine) => (
            <PaymentRow
              key={l.key}
              line={l}
              payers={payers}
              money={money}
              onToggle={() => togglePaid(l)}
              onPartial={v => setPartial(l, v)}
              onAmount={v => setAmount(l, v)}
              onPayer={id => setPayer(l, id)}
              onMove={() => moveToNext([l])}
              onUndoMove={() => undoMove(l)}
              onDelete={() => deleteManual(l)}
              onSplit={payers.length > 1 && (l.splittable || l.payerFixed) ? () => setSplitting(l) : undefined}
              nextLabel={monthLabel(nextMonth(month))}
            />
          );
          return (
            <div key={section.title} className="rounded-2xl bg-white dark:bg-ink-900 border border-ink-200 dark:border-ink-800 overflow-hidden">
              <button
                onClick={() => toggleCollapsed(section.title)}
                aria-expanded={open}
                className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 bg-ink-50 dark:bg-ink-950/50 hover:bg-ink-100/70 dark:hover:bg-ink-950 text-left ${open ? 'border-b border-ink-200 dark:border-ink-800' : ''}`}
              >
                <h3 className="text-sm font-bold text-ink-800 dark:text-ink-200 flex items-center gap-1.5">
                  <ChevronDown size={15} className={`text-ink-500 transition-transform ${open ? '' : '-rotate-90'}`} />
                  {section.title}
                </h3>
                <p className="text-xs text-ink-500 dark:text-ink-400 flex items-center gap-2">
                  <span>{paid}/{section.lines.length} paid{!sectionOff && pending > 0 && <> · <span className="font-semibold text-negative-600 dark:text-negative-400">{money(pending)} to pay</span></>}</span>
                  {eye(section.title, sectionOff)}
                </p>
              </button>
              {open && (
                <div className={`divide-y divide-ink-100 dark:divide-ink-800 ${sectionOff ? 'opacity-50' : ''}`}>
                  {!grouped ? section.lines.map(row) : groups.map(g => {
                    const list = section.lines.filter(l => (l.group || '') === g);
                    const key = `${section.title}/${g}`;
                    const gOpen = !collapsed.has(key);
                    const gOff = sectionOff || excluded.has(key);
                    const gPending = sum(list.filter(isCounted), l => l.remaining);
                    return (
                      <div key={key}>
                        <button
                          onClick={() => toggleCollapsed(key)}
                          aria-expanded={gOpen}
                          className="w-full flex items-center justify-between gap-3 pl-6 pr-4 py-1.5 bg-ink-50/50 dark:bg-ink-950/20 hover:bg-ink-100/50 dark:hover:bg-ink-950/40 text-left border-b border-ink-100 dark:border-ink-800"
                        >
                          <span className="text-xs font-semibold text-ink-700 dark:text-ink-300 flex items-center gap-1.5">
                            <ChevronDown size={13} className={`text-ink-500 transition-transform ${gOpen ? '' : '-rotate-90'}`} />
                            {g || 'Other'}
                          </span>
                          <span className="text-[11px] text-ink-500 dark:text-ink-400 flex items-center gap-2">
                            <span>{list.filter(l => l.paid).length}/{list.length} paid{!gOff && gPending > 0 && <> · <span className="font-semibold text-negative-600 dark:text-negative-400">{money(gPending)}</span></>}</span>
                            {!sectionOff && eye(key, gOff)}
                          </span>
                        </button>
                        {gOpen && <div className={`divide-y divide-ink-100 dark:divide-ink-800 ${gOff ? 'opacity-50' : ''}`}>{list.map(row)}</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        <p className="text-xs text-ink-500 dark:text-ink-400 pb-6">
          Salaries come from Team resources, fixed costs from Overheads in the months they are paid (set each item's payment in Overheads; card items make up the card bill, claims budgets are left to the claims), the rest from the outflows and commissions of the <Link href="/forecast" className="font-semibold text-accent-700 dark:text-accent-400 hover:underline">Financial forecast</Link>. Ticking a forecast expense or commission here marks it paid there too. Payments added here, and what is moved to a later month, become forecast expenses in their group; changed salaries, fixed costs, the card statement and repeating payments update the forecast's salaries and overheads line. Change a salary or fixed cost for this month by clicking its amount.
        </p>
      </div>

      {splitting && splitting.sourceKey && (
        <SplitModal
          line={splitting}
          total={(() => { const sk = splitting.sourceKey!; return r2(lines.filter(x => x.sourceKey === sk).reduce((t, x) => t + x.amount, 0)); })()}
          parts={splitsFor(forecast, month, splitting.sourceKey)}
          mainPayerId={lines.find(x => x.key === splitting.sourceKey)?.payerId}
          payers={payers}
          money={money}
          monthName={monthLabel(month)}
          onClose={() => setSplitting(null)}
          onSave={parts => { saveSplit(splitting.sourceKey!, parts); setSplitting(null); }}
        />
      )}

      <PayersModal
        isOpen={payersOpen}
        setup={setup}
        baseCurrency={base}
        teams={categories.filter(c => c.type !== 'external')}
        onClose={() => setPayersOpen(false)}
        onSave={next => { writeSetup(next); setPayersOpen(false); }}
      />
    </div>
  );
}

function PaymentRow({ line: l, payers, money, onToggle, onPartial, onAmount, onPayer, onMove, onUndoMove, onDelete, onSplit, nextLabel }: {
  line: PaymentLine;
  payers: PaymentsSetup['payers'];
  money: (n: number) => string;
  onToggle: () => void;
  onPartial: (v: number) => void;
  onAmount: (v: number) => void;
  onPayer: (id: string) => void;
  onMove: () => void;
  onUndoMove: () => void;
  onDelete: () => void;
  onSplit?: () => void;
  nextLabel: string;
}) {
  const [editingAmount, setEditingAmount] = useState(false);
  const fromForecast = (l.kind === 'expense' && !l.addedHere) || l.kind === 'repeating' || l.kind === 'commission';
  const canEditAmount = l.kind === 'salary' || l.kind === 'overhead' || l.kind === 'manual' || l.kind === 'card' || l.kind === 'recurring' || l.kind === 'expense';
  const [showBreakdown, setShowBreakdown] = useState(false);
  const moved = !!l.movedTo;
  return (
    <div className={`grid grid-cols-[28px_minmax(0,1fr)_150px_120px_120px_84px] items-center gap-3 px-4 py-2.5 group ${l.paid || moved ? 'bg-ink-50/40 dark:bg-ink-950/20' : ''}`}>
      <button
        onClick={onToggle}
        disabled={moved}
        aria-label={l.paid ? `Mark ${l.name} as not paid` : `Mark ${l.name} as paid`}
        title={l.paid ? 'Paid · click to mark as not paid' : 'Click to mark as paid'}
        className={`disabled:opacity-40 ${l.paid ? 'text-positive-600 dark:text-positive-400' : 'text-ink-400 hover:text-positive-600 dark:hover:text-positive-400'}`}
      >
        {l.paid ? <CheckCircle2 size={20} /> : <Circle size={20} />}
      </button>

      <div className="min-w-0">
        <p className={`text-sm font-semibold truncate ${l.paid || moved ? 'text-ink-500 dark:text-ink-400' : 'text-ink-800 dark:text-ink-100'}`}>{l.name}</p>
        {l.breakdown && l.breakdown.length > 0 && (
          <button onClick={() => setShowBreakdown(v => !v)} className="text-[11px] font-semibold text-accent-700 dark:text-accent-400 hover:underline">
            {showBreakdown ? 'Hide items' : `Show ${l.breakdown.length} item${l.breakdown.length === 1 ? '' : 's'}`}
          </button>
        )}
        {showBreakdown && l.breakdown && (
          <ul className="mt-1 mb-1 text-[11px] text-ink-500 dark:text-ink-400 space-y-0.5">
            {l.breakdown.map((b, i) => <li key={i} className="flex justify-between gap-3 max-w-xs"><span className="truncate">{b.name}</span><span className="tabular-nums">{money(b.amount)}</span></li>)}
          </ul>
        )}
        <p className="text-xs text-ink-500 dark:text-ink-400 truncate">
          {[l.kind === 'card' ? (l.state.amount !== undefined ? `Statement entered · estimate ${money(l.calculated)}` : 'Estimate: click the amount to enter the statement') : l.detail, l.carriedFrom && !l.detail?.includes('moved from') ? `moved from ${monthLabel(l.carriedFrom)}` : null, fromForecast ? 'Forecast' : null, l.paid && l.state.paidOn ? `paid ${new Date(l.state.paidOn).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : null].filter(Boolean).join(' · ')}
        </p>
      </div>

      {payers.length ? (
        <select
          value={l.payerId || ''}
          onChange={e => onPayer(e.target.value)}
          disabled={l.payerFixed}
          title={l.payerFixed ? 'Part of a split: change it with the split button' : l.kind === 'manual' || l.paid ? 'Who paid' : 'Who pays this month (later months start from it)'}
          className={`${fieldClass} py-1 text-xs disabled:opacity-70`}
          aria-label="Payer"
        >
          {payers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      ) : <span />}

      <div className="text-right">
        {editingAmount ? (
          <input
            autoFocus
            defaultValue={String(l.amount)}
            inputMode="decimal"
            onBlur={e => { setEditingAmount(false); onAmount(parseAmount(e.currentTarget.value)); }}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditingAmount(false); }}
            className={`${fieldClass} py-1 text-sm text-right w-full`}
            aria-label="Amount this month"
          />
        ) : (
          <button
            onClick={() => canEditAmount && setEditingAmount(true)}
            className={`text-sm font-bold tabular-nums ${l.paid || moved ? 'text-ink-500 dark:text-ink-400' : 'text-ink-900 dark:text-ink-100'} ${canEditAmount ? 'hover:underline decoration-dotted underline-offset-2' : 'cursor-default'}`}
            title={l.kind === 'expense' ? 'Click to change (in the forecast too)' : canEditAmount ? (l.amount !== l.calculated ? `Changed for this month (calculated ${money(l.calculated)}). Click to edit.` : 'Click to change for this month') : 'Change it in the Financial forecast'}
          >
            {money(l.amount)}{l.amount !== l.calculated && l.kind !== 'manual' && l.kind !== 'card' ? '*' : ''}
          </button>
        )}
      </div>

      <div className="text-right">
        {moved ? (
          <button onClick={onUndoMove} className="text-xs text-ink-500 dark:text-ink-400 hover:underline" title="Undo: keep it in this month">Moved to {monthLabel(l.movedTo!)}</button>
        ) : l.paid ? (
          <span className="text-xs font-semibold text-positive-700 dark:text-positive-400">Paid</span>
        ) : (
          <input
            key={`${l.key}_${l.paidAmount}`}
            defaultValue={l.paidAmount ? String(l.paidAmount) : ''}
            placeholder="Paid so far"
            inputMode="decimal"
            onBlur={e => { const v = e.currentTarget.value.trim(); if ((v ? parseAmount(v) : 0) !== l.paidAmount) onPartial(v ? parseAmount(v) : 0); }}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            className={`${fieldClass} py-1 text-xs text-right w-full`}
            aria-label="Paid so far"
            title={l.paidAmount ? `${money(l.remaining)} left to pay` : 'If only part was paid, enter how much'}
          />
        )}
        {!l.paid && !moved && l.paidAmount > 0 && <p className="text-[11px] text-negative-600 dark:text-negative-400 mt-0.5">{money(l.remaining)} left</p>}
      </div>

      <div className="flex items-center justify-end gap-1">
        {onSplit && !l.paid && (
          <button onClick={onSplit} title="Split between payers this month" aria-label="Split between payers" className={`p-1 rounded-md hover:text-accent-700 dark:hover:text-accent-400 hover:bg-ink-100 dark:hover:bg-ink-800 ${l.payerFixed ? 'text-accent-600 dark:text-accent-400' : 'text-ink-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`}>
            <Split size={14} />
          </button>
        )}
        {!l.paid && !moved && (
          <button onClick={onMove} title={`Move what is unpaid to ${nextLabel}`} aria-label={`Move to ${nextLabel}`} className="p-1 rounded-md text-ink-400 hover:text-accent-700 dark:hover:text-accent-400 hover:bg-ink-100 dark:hover:bg-ink-800 opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
            <ArrowRightCircle size={15} />
          </button>
        )}
        {(l.kind === 'manual' || l.kind === 'recurring' || l.addedHere) && (
          <button onClick={onDelete} title={l.kind === 'recurring' ? 'Stop repeating from this month' : 'Delete'} aria-label="Delete" className="p-1 rounded-md text-ink-400 hover:text-negative-600 hover:bg-ink-100 dark:hover:bg-ink-800 opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

function AddPaymentForm({ sections, groups, payers, defaultPayerId, onAdd, onCancel }: {
  sections: string[];
  groups: string[]; // the forecast's groups
  payers: PaymentsSetup['payers'];
  defaultPayerId?: string;
  onAdd: (item: { section: string; name: string; amount: number; payerId?: string; note?: string; newGroup?: boolean }, repeat: { every: 1 | 3; until?: string } | null) => void;
  onCancel: () => void;
}) {
  const [repeat, setRepeat] = useState<'no' | '1' | '3'>('no');
  const [until, setUntil] = useState('');
  const [section, setSection] = useState(OTHER);
  const [newGroup, setNewGroup] = useState('');
  const NEW = '__new__';
  const finalSection = section === NEW ? newGroup.trim() : section;
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [payerId, setPayerId] = useState(defaultPayerId || payers[0]?.id || '');
  const value = parseAmount(amount);
  return (
    <form
      onSubmit={e => { e.preventDefault(); if (!name.trim() || !(value > 0) || !finalSection) return; onAdd({ section: finalSection, newGroup: section === NEW && !groups.includes(finalSection) && !sections.includes(finalSection), name: name.trim(), amount: value, payerId: payerId || undefined, note: note.trim() || undefined }, repeat === 'no' ? null : { every: repeat === '3' ? 3 : 1, until: until || undefined }); }}
      className="grid grid-cols-1 md:grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)_150px_120px] gap-2 items-end p-4 rounded-2xl bg-white dark:bg-ink-900 border border-accent-200 dark:border-accent-900"
    >
      <label className="text-xs font-medium text-ink-500 dark:text-ink-400">Group
        {section === NEW ? (
          <input autoFocus value={newGroup} onChange={e => setNewGroup(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setSection(OTHER); }} placeholder="New group name" className={`${fieldClass} mt-1 w-full py-1.5 text-sm`} />
        ) : (
          <select value={section} onChange={e => setSection(e.target.value)} className={`${fieldClass} mt-1 w-full py-1.5 text-sm`}>
            <option value={SALARIES}>{SALARIES}</option>
            <option value={FIXED}>{FIXED}</option>
            {groups.length > 0 && <optgroup label="Forecast groups">{groups.map(g => <option key={g} value={g}>{g}</option>)}</optgroup>}
            {[...new Set(sections)].filter(s => s !== SALARIES && s !== FIXED && !groups.includes(s)).map(s => <option key={s} value={s}>{s}</option>)}
            <option value={NEW}>+ New group…</option>
          </select>
        )}
      </label>
      <label className="text-xs font-medium text-ink-500 dark:text-ink-400">Payment
        <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Accountant, VAT, bonus" className={`${fieldClass} mt-1 w-full py-1.5 text-sm`} />
      </label>
      <label className="text-xs font-medium text-ink-500 dark:text-ink-400">Note
        <input value={note} onChange={e => setNote(e.target.value)} placeholder="Optional" className={`${fieldClass} mt-1 w-full py-1.5 text-sm`} />
      </label>
      <label className="text-xs font-medium text-ink-500 dark:text-ink-400">Payer
        <select value={payerId} onChange={e => setPayerId(e.target.value)} disabled={!payers.length} className={`${fieldClass} mt-1 w-full py-1.5 text-sm`}>
          {!payers.length && <option value="">No payers yet</option>}
          {payers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="text-xs font-medium text-ink-500 dark:text-ink-400">Amount
        <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="0" className={`${fieldClass} mt-1 w-full py-1.5 text-sm text-right`} />
      </label>
      <label className="text-xs font-medium text-ink-500 dark:text-ink-400">Repeat
        <select value={repeat} onChange={e => setRepeat(e.target.value as 'no' | '1' | '3')} className={`${fieldClass} mt-1 w-full py-1.5 text-sm`}>
          <option value="no">Only this month</option>
          <option value="1">Every month</option>
          <option value="3">Every 3 months</option>
        </select>
      </label>
      {repeat !== 'no' ? (
        <label className="text-xs font-medium text-ink-500 dark:text-ink-400">Until (optional)
          <input type="month" value={until} onChange={e => setUntil(e.target.value)} className={`${fieldClass} mt-1 w-full py-1.5 text-sm`} />
        </label>
      ) : <span className="hidden md:block" />}
      <p className="md:col-span-2 text-[11px] text-ink-500 dark:text-ink-400 self-center">{repeat !== 'no' ? 'Repeating payments count in the forecast’s salaries and overheads line.' : 'Added to the forecast as an expense of this month.'}</p>
      <div className="flex gap-2 justify-end">
        <SecondaryButton type="button" onClick={onCancel}>Cancel</SecondaryButton>
        <PrimaryButton type="submit" disabled={!name.trim() || !(value > 0) || !finalSection}><Wallet size={14} className="inline mr-1" />Add</PrimaryButton>
      </div>
    </form>
  );
}

function SplitModal({ line, total, parts: initial, mainPayerId, payers, money, monthName, onSave, onClose }: {
  line: PaymentLine;
  total: number;
  parts: PaymentSplit[];
  mainPayerId?: string;
  payers: PaymentsSetup['payers'];
  money: (n: number) => string;
  monthName: string;
  onSave: (parts: PaymentSplit[]) => void;
  onClose: () => void;
}) {
  const [parts, setParts] = useState<PaymentSplit[]>(initial.map(p => ({ ...p })));
  const rest = r2(total - parts.reduce((t, p) => t + (p.amount || 0), 0));
  const mainName = payers.find(p => p.id === mainPayerId)?.name || 'its payer';
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/50 backdrop-blur-sm p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-white dark:bg-ink-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-ink-100 dark:border-ink-800">
          <h2 className="text-base font-bold text-ink-900 dark:text-ink-100">Split {line.name}</h2>
          <p className="text-xs text-ink-500 dark:text-ink-400">{monthName} · {money(total)} in total. Later months start from this split.</p>
        </div>
        <div className="p-5 space-y-2">
          {parts.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <select value={p.payerId} onChange={e => setParts(prev => prev.map((x, j) => (j === i ? { ...x, payerId: e.target.value } : x)))} className={`${fieldClass} flex-1 py-1.5 text-sm`}>
                {payers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
              <input
                defaultValue={p.amount || ''}
                inputMode="decimal"
                placeholder="Amount"
                onChange={e => { const v = parseAmount(e.target.value); setParts(prev => prev.map((x, j) => (j === i ? { ...x, amount: Number.isFinite(v) ? v : 0 } : x))); }}
                className={`${fieldClass} w-32 py-1.5 text-sm text-right`}
              />
              <button onClick={() => setParts(prev => prev.filter((_, j) => j !== i))} className="p-1.5 text-ink-400 hover:text-negative-600" aria-label="Remove part"><Trash2 size={14} /></button>
            </div>
          ))}
          <button
            onClick={() => setParts(prev => [...prev, { payerId: payers.find(x => x.id !== mainPayerId)?.id || payers[0].id, amount: 0 }])}
            className="flex items-center gap-1 text-sm font-semibold text-accent-700 dark:text-accent-400 hover:underline"
          >
            <Plus size={14} /> Part paid by another payer
          </button>
          <p className={`text-xs pt-2 ${rest < 0 ? 'text-negative-600 dark:text-negative-400 font-semibold' : 'text-ink-500 dark:text-ink-400'}`}>
            {rest < 0 ? `The parts exceed the total by ${money(-rest)}.` : `The rest, ${money(rest)}, is paid by ${mainName} (change it in the checklist).`}
          </p>
        </div>
        <div className="px-5 py-4 border-t border-ink-100 dark:border-ink-800 flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton disabled={rest < 0} onClick={() => onSave(parts.filter(p => p.amount > 0))}>Save</PrimaryButton>
        </div>
      </div>
    </div>
  );
}
