"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft, ChevronRight, CheckCircle2, Circle, Plus, Trash2, ArrowRightCircle, Wallet, Settings2, RefreshCw, Lock, X,
} from 'lucide-react';
import { useAuth, useAppSettings } from '@/lib/auth/AuthContext';
import {
  getCategories, getForecastProfile, getOverheadsProfile, getTeamMembers, savePaymentsMonth, savePaymentsSetup,
  subscribeForecastProfile, subscribeRemoteChanges, updateForecastLines,
} from '@/lib/firebase/db';
import {
  ForecastProfile, OverheadsProfile, PaymentLineState, PaymentMonth, PaymentsSetup, TeamCategory, TeamMember,
} from '@/lib/firebase/schema';
import {
  FIXED, OTHER, PaymentLine, SALARIES, buildChecklist, countsInCash, monthCollections, monthLabel, nextMonth,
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
  const { formatCurrency } = useAppSettings();
  const isAdmin = dbUser?.role === 'admin' || !!user?.email?.toLowerCase().endsWith('@weareenzyme.com');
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
  const lines = sections.flatMap(s => s.lines);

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
  const writeForecast = (change: (p: Pick<ForecastProfile, 'rows' | 'outflows'>) => Pick<ForecastProfile, 'rows' | 'outflows'>) => {
    setForecast(f => (f ? { ...f, ...change({ rows: f.rows || [], outflows: f.outflows || [] }) } : f));
    return updateForecastLines(change).catch(fail);
  };

  // Forecast edits, as pure functions so several can run in one save
  type Lines = Pick<ForecastProfile, 'rows' | 'outflows'>;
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
    } else {
      setStates({ [l.key]: { amount: value === l.calculated ? undefined : value } });
    }
  };

  const setPayer = (l: PaymentLine, payerId: string) => {
    if (l.kind === 'manual') {
      writeMonth(month, p => ({ ...p, manual: (p.manual || []).map(i => (i.id === l.manualId ? { ...i, payerId } : i)) }));
    } else if (l.paid) {
      setStates({ [l.key]: { payerId } });
    } else if (l.sourceKey) {
      writeSetup({ ...setup, payerOf: { ...(setup.payerOf || {}), [l.sourceKey]: payerId } });
    }
  };

  // What's left unpaid goes to next month: forecast expenses move there (the paid part stays,
  // marked paid); everything else is added to next month by hand, marked as moved.
  const moveToNext = (list: PaymentLine[]) => {
    const to = nextMonth(month);
    const forecastEdits: ((p: Lines) => Lines)[] = [];
    const statePatches: Record<string, Partial<PaymentLineState>> = {};
    const carried: NonNullable<PaymentMonth['manual']> = [];
    list.filter(l => l.remaining > 0).forEach(l => {
      if (l.kind === 'expense') {
        forecastEdits.push(l.paidAmount > 0
          ? chain(setPillPaid(l.outflowId!, month, l.pillId!, true, l.paidAmount), addPill(l.outflowId!, to, { id: newId('opill'), amount: l.remaining, description: l.detail }))
          : chain(removePill(l.outflowId!, month, l.pillId!), addPill(l.outflowId!, to, { id: l.pillId!, amount: l.amount, description: l.detail })));
        if (l.paidAmount > 0) statePatches[l.key] = { paidAmount: undefined, paidOn: Date.now(), payerId: l.payerId };
        return;
      }
      carried.push({ id: newId('pay'), section: l.section, name: l.name, amount: l.remaining, payerId: l.payerId, note: [l.detail, `moved from ${monthLabel(month)}`].filter(Boolean).join(' · '), carriedFrom: month });
      statePatches[l.key] = { movedTo: to };
    });
    if (forecastEdits.length) writeForecast(chain(...forecastEdits));
    if (Object.keys(statePatches).length) setStates(statePatches);
    if (carried.length) writeMonth(to, p => ({ ...p, manual: [...(p.manual || []), ...carried] }));
  };

  const undoMove = (l: PaymentLine) => {
    const to = l.movedTo!;
    writeMonth(to, p => ({ ...p, manual: (p.manual || []).filter(i => !(i.carriedFrom === month && i.name === l.name && Math.abs(i.amount - (l.amount - l.paidAmount)) < 0.01)) }));
    setStates({ [l.key]: { movedTo: undefined } });
  };

  const deleteManual = (l: PaymentLine) => {
    writeMonth(month, p => {
      const states = { ...(p.states || {}) };
      delete states[l.key];
      return { ...p, states, manual: (p.manual || []).filter(i => i.id !== l.manualId) };
    });
  };

  // ---------- totals ----------
  const collections = monthCollections(forecast, month);
  const openingCash = month === forecast?.openingMonthKey ? forecast?.startingBankBalance : undefined;
  const bankCash = pm.bankCash ?? openingCash;
  const inCash = (l: PaymentLine) => countsInCash(payers, l.payerId);
  const sum = (list: PaymentLine[], f: (l: PaymentLine) => number) => r2(list.reduce((s, l) => s + f(l), 0));
  const paidCash = sum(lines.filter(inCash), l => l.paidAmount);
  const pendingCash = sum(lines.filter(inCash), l => l.remaining);
  const paidAll = sum(lines, l => l.paidAmount);
  const pendingAll = sum(lines, l => l.remaining);
  const cashNow = bankCash !== undefined ? r2(bankCash + collections.received - paidCash) : undefined;
  const cashEnd = cashNow !== undefined ? r2(cashNow + collections.expected - pendingCash) : undefined;
  const unpaidCount = lines.filter(l => l.remaining > 0).length;
  const byPayer = payers.map(p => ({ payer: p, paid: sum(lines.filter(l => l.payerId === p.id), l => l.paidAmount), pending: sum(lines.filter(l => l.payerId === p.id), l => l.remaining) }))
    .filter(x => x.paid || x.pending);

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
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink-900 dark:text-ink-100 tracking-tight">Payments</h1>
            <p className="text-sm text-ink-500 dark:text-ink-400 mt-1">What has to be paid this month (salaries, fixed costs, suppliers and consultants, commissions) against the cash you have.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-ink-200 dark:border-ink-800 bg-white dark:bg-ink-900">
              <button onClick={() => setMonth(nextMonth(month, -1))} className="p-2 text-ink-500 hover:text-ink-800 dark:hover:text-ink-200" aria-label="Previous month"><ChevronLeft size={16} /></button>
              <span className="px-2 text-sm font-semibold text-ink-800 dark:text-ink-200 min-w-[90px] text-center">{monthLabel(month)}</span>
              <button onClick={() => setMonth(nextMonth(month))} className="p-2 text-ink-500 hover:text-ink-800 dark:hover:text-ink-200" aria-label="Next month"><ChevronRight size={16} /></button>
            </div>
            {month !== thisMonth() && <button onClick={() => setMonth(thisMonth())} className="text-xs font-semibold text-accent-700 dark:text-accent-400 hover:underline">This month</button>}
            <SecondaryButton onClick={() => setPayersOpen(true)} className="flex items-center gap-1.5"><Settings2 size={14} /> Payers</SecondaryButton>
          </div>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-negative-50 dark:bg-negative-950/30 border border-negative-200 dark:border-negative-900 text-sm text-negative-700 dark:text-negative-300">
            {error}<button onClick={() => setError('')} aria-label="Dismiss"><X size={14} /></button>
          </div>
        )}
        {!payers.length && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-info-50 dark:bg-info-950/30 border border-info-200 dark:border-info-900 text-sm text-info-800 dark:text-info-200">
            Add who pays (e.g. each company&apos;s bank, or a partner&apos;s own company) to split salaries and see what each one still owes.
            <button onClick={() => setPayersOpen(true)} className="font-semibold hover:underline">Set up payers</button>
          </div>
        )}

        {/* Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-white dark:bg-ink-900 border border-ink-200 dark:border-ink-800">
            <label className="text-xs font-medium text-ink-500 dark:text-ink-400" htmlFor="bank-cash">Bank cash at the start of {monthLabel(month)}</label>
            <input
              id="bank-cash"
              key={`${month}_${pm.bankCash ?? ''}`}
              defaultValue={pm.bankCash ?? ''}
              placeholder={openingCash !== undefined ? String(openingCash) : 'Enter amount'}
              inputMode="decimal"
              onBlur={e => { const v = e.currentTarget.value.trim() === '' ? undefined : parseAmount(e.currentTarget.value); if (v === undefined || Number.isFinite(v)) writeMonth(month, p => ({ ...p, bankCash: v })); }}
              className="mt-1 w-full bg-transparent text-xl font-bold text-ink-900 dark:text-ink-100 tabular-nums outline-none border-b border-dashed border-ink-300 dark:border-ink-700 focus:border-accent-500"
            />
            <p className="text-[11px] text-ink-500 dark:text-ink-400 mt-1">{pm.bankCash === undefined && openingCash !== undefined ? 'From the forecast’s opening bank cash' : 'Accounts that count as company cash'}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-ink-900 border border-ink-200 dark:border-ink-800">
            <p className="text-xs font-medium text-ink-500 dark:text-ink-400">Cash now</p>
            <p className="text-xl font-bold text-ink-900 dark:text-ink-100 tabular-nums mt-1">{cashNow !== undefined ? money(cashNow) : '–'}</p>
            <p className="text-[11px] text-ink-500 dark:text-ink-400 mt-1">+{money(collections.received)} received · −{money(paidCash)} paid</p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-ink-900 border border-ink-200 dark:border-ink-800">
            <p className="text-xs font-medium text-ink-500 dark:text-ink-400">Still to pay</p>
            <p className="text-xl font-bold text-negative-600 dark:text-negative-400 tabular-nums mt-1">{money(pendingAll)}</p>
            <p className="text-[11px] text-ink-500 dark:text-ink-400 mt-1">{unpaidCount} payment{unpaidCount === 1 ? '' : 's'} · {money(paidAll)} paid of {money(r2(paidAll + pendingAll))}</p>
          </div>
          <div className={`p-4 rounded-2xl border ${cashEnd !== undefined && cashEnd < 0 ? 'bg-negative-50 dark:bg-negative-950/30 border-negative-200 dark:border-negative-900' : 'bg-white dark:bg-ink-900 border-ink-200 dark:border-ink-800'}`}>
            <p className="text-xs font-medium text-ink-500 dark:text-ink-400">Cash at the end of the month</p>
            <p className={`text-xl font-bold tabular-nums mt-1 ${cashEnd !== undefined && cashEnd < 0 ? 'text-negative-700 dark:text-negative-300' : 'text-positive-700 dark:text-positive-400'}`}>{cashEnd !== undefined ? money(cashEnd) : '–'}</p>
            <p className="text-[11px] text-ink-500 dark:text-ink-400 mt-1">
              {cashEnd !== undefined && cashEnd < 0 ? `Short by ${money(-cashEnd)}. ` : ''}+{money(collections.expected)} expected · −{money(pendingCash)} to pay
            </p>
          </div>
        </div>

        {byPayer.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {byPayer.map(({ payer, paid, pending }) => (
              <div key={payer.id} className="px-3 py-1.5 rounded-xl bg-white dark:bg-ink-900 border border-ink-200 dark:border-ink-800 text-xs">
                <span className="font-semibold text-ink-800 dark:text-ink-200">{payer.name}</span>
                {!payer.inCash && <span className="ml-1 text-ink-500 dark:text-ink-400">(outside company cash)</span>}
                <span className="ml-2 text-ink-500 dark:text-ink-400">paid {money(paid)}</span>
                <span className="ml-2 font-semibold text-negative-600 dark:text-negative-400">to pay {money(pending)}</span>
              </div>
            ))}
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
            onAdd={item => { writeMonth(month, p => ({ ...p, manual: [...(p.manual || []), { id: newId('pay'), ...item }] })); setAdding(false); }}
          />
        )}

        {!sections.length && (
          <p className="text-sm text-ink-500 dark:text-ink-400 py-10 text-center">Nothing to pay in {monthLabel(month)}.</p>
        )}

        {sections.map(section => {
          const paid = section.lines.filter(l => l.paid).length;
          const pending = sum(section.lines, l => l.remaining);
          return (
            <div key={section.title} className="rounded-2xl bg-white dark:bg-ink-900 border border-ink-200 dark:border-ink-800 overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-ink-50 dark:bg-ink-950/50 border-b border-ink-200 dark:border-ink-800">
                <h3 className="text-sm font-bold text-ink-800 dark:text-ink-200">{section.title}</h3>
                <p className="text-xs text-ink-500 dark:text-ink-400">
                  {paid}/{section.lines.length} paid{pending > 0 && <> · <span className="font-semibold text-negative-600 dark:text-negative-400">{money(pending)} to pay</span></>}
                </p>
              </div>
              <div className="divide-y divide-ink-100 dark:divide-ink-800">
                {section.lines.map(l => (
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
                    nextLabel={monthLabel(nextMonth(month))}
                  />
                ))}
              </div>
            </div>
          );
        })}

        <p className="text-xs text-ink-500 dark:text-ink-400 pb-6">
          Salaries come from Team resources, fixed costs from Overheads (a twelfth of each yearly cost), the rest from the outflows and commissions of the <Link href="/forecast" className="font-semibold text-accent-700 dark:text-accent-400 hover:underline">Financial forecast</Link>. Ticking a forecast expense or commission here marks it paid there too. Change a salary or fixed cost for this month by clicking its amount.
        </p>
      </div>

      <PayersModal
        isOpen={payersOpen}
        setup={setup}
        members={members.filter(m => { const ext = new Set(categories.filter(c => c.type === 'external').map(c => c.id)); return (!m.category || !ext.has(m.category)) && (m.salary || 0) > 0; })}
        money={money}
        onClose={() => setPayersOpen(false)}
        onSave={next => { writeSetup(next); setPayersOpen(false); }}
      />
    </div>
  );
}

function PaymentRow({ line: l, payers, money, onToggle, onPartial, onAmount, onPayer, onMove, onUndoMove, onDelete, nextLabel }: {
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
  nextLabel: string;
}) {
  const [editingAmount, setEditingAmount] = useState(false);
  const fromForecast = l.kind === 'expense' || l.kind === 'repeating' || l.kind === 'commission';
  const canEditAmount = l.kind === 'salary' || l.kind === 'overhead' || l.kind === 'manual';
  const moved = !!l.movedTo;
  return (
    <div className={`grid grid-cols-[28px_minmax(0,1fr)_150px_120px_120px_72px] items-center gap-3 px-4 py-2.5 group ${l.paid || moved ? 'bg-ink-50/40 dark:bg-ink-950/20' : ''}`}>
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
        <p className="text-xs text-ink-500 dark:text-ink-400 truncate">
          {[l.detail, l.carriedFrom && !l.detail?.includes('moved from') ? `moved from ${monthLabel(l.carriedFrom)}` : null, fromForecast ? 'Forecast' : null, l.paid && l.state.paidOn ? `paid ${new Date(l.state.paidOn).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : null].filter(Boolean).join(' · ')}
        </p>
      </div>

      {payers.length ? (
        <select
          value={l.payerId || ''}
          onChange={e => onPayer(e.target.value)}
          disabled={l.payerFixed}
          title={l.payerFixed ? 'Part of a salary split: change it in Payers' : l.kind === 'manual' || l.paid ? 'Who paid' : 'Who pays (kept for the coming months)'}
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
            title={canEditAmount ? (l.amount !== l.calculated ? `Changed for this month (calculated ${money(l.calculated)}). Click to edit.` : 'Click to change for this month') : 'Change it in the Financial forecast'}
          >
            {money(l.amount)}{l.amount !== l.calculated && l.kind !== 'manual' ? '*' : ''}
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
        {!l.paid && !moved && (
          <button onClick={onMove} title={`Move what is unpaid to ${nextLabel}`} aria-label={`Move to ${nextLabel}`} className="p-1 rounded-md text-ink-400 hover:text-accent-700 dark:hover:text-accent-400 hover:bg-ink-100 dark:hover:bg-ink-800 opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
            <ArrowRightCircle size={15} />
          </button>
        )}
        {l.kind === 'manual' && (
          <button onClick={onDelete} title="Delete" aria-label="Delete" className="p-1 rounded-md text-ink-400 hover:text-negative-600 hover:bg-ink-100 dark:hover:bg-ink-800 opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

function AddPaymentForm({ sections, payers, defaultPayerId, onAdd, onCancel }: {
  sections: string[];
  payers: PaymentsSetup['payers'];
  defaultPayerId?: string;
  onAdd: (item: { section: string; name: string; amount: number; payerId?: string; note?: string }) => void;
  onCancel: () => void;
}) {
  const [section, setSection] = useState(OTHER);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [payerId, setPayerId] = useState(defaultPayerId || payers[0]?.id || '');
  const value = parseAmount(amount);
  return (
    <form
      onSubmit={e => { e.preventDefault(); if (!name.trim() || !(value > 0)) return; onAdd({ section, name: name.trim(), amount: value, payerId: payerId || undefined, note: note.trim() || undefined }); }}
      className="grid grid-cols-1 md:grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)_150px_120px_auto] gap-2 items-end p-4 rounded-2xl bg-white dark:bg-ink-900 border border-accent-200 dark:border-accent-900"
    >
      <label className="text-xs font-medium text-ink-500 dark:text-ink-400">Section
        <select value={section} onChange={e => setSection(e.target.value)} className={`${fieldClass} mt-1 w-full py-1.5 text-sm`}>
          {[...new Set([...sections, 'Suppliers'])].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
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
      <div className="flex gap-2">
        <SecondaryButton type="button" onClick={onCancel}>Cancel</SecondaryButton>
        <PrimaryButton type="submit" disabled={!name.trim() || !(value > 0)}><Wallet size={14} className="inline mr-1" />Add</PrimaryButton>
      </div>
    </form>
  );
}
