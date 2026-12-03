"use client";
import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { PaymentPayer, PaymentsSetup, TeamCategory } from '@/lib/firebase/schema';
import { CURRENCIES } from '@/lib/currency/list';
import { PrimaryButton, SecondaryButton, fieldClass } from '@/components/ui/Button';

const newId = () => `payer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/**
 * Who pays: the company's bank accounts (each in its currency) and other companies that pay part of
 * a salary (e.g. a partner's own company). Who pays what is chosen month by month in the checklist.
 */
export function PayersModal({ isOpen, setup, baseCurrency, teams, onSave, onClose }: {
  isOpen: boolean;
  setup: PaymentsSetup;
  baseCurrency: string;
  teams: TeamCategory[]; // internal team categories
  onSave: (setup: PaymentsSetup) => void;
  onClose: () => void;
}) {
  const [payers, setPayers] = useState<PaymentPayer[]>([]);
  const [defaultPayerId, setDefaultPayerId] = useState<string | undefined>();
  const [cardOn, setCardOn] = useState(false);
  const [cardName, setCardName] = useState('');
  const [partners, setPartners] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setPayers(setup.payers || []);
    setDefaultPayerId(setup.defaultPayerId);
    setCardOn(!!setup.card?.enabled);
    setCardName(setup.card?.name || '');
    setPartners(setup.partnerTeams ?? teams.filter(t => /partner/i.test(t.name)).map(t => t.id!));
  }, [isOpen, setup, teams]);

  if (!isOpen) return null;

  const valid = payers.filter(p => p.name.trim());
  const ids = new Set(valid.map(p => p.id));
  const save = () => onSave({
    ...setup,
    payers: valid.map(p => ({ ...p, name: p.name.trim(), currency: p.currency || baseCurrency })),
    defaultPayerId: defaultPayerId && ids.has(defaultPayerId) ? defaultPayerId : valid[0]?.id,
    card: { enabled: cardOn, ...(cardName.trim() ? { name: cardName.trim() } : {}) },
    partnerTeams: partners,
  });
  const set = (i: number, patch: Partial<PaymentPayer>) => setPayers(prev => prev.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/50 backdrop-blur-sm p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-white dark:bg-ink-900 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex justify-between items-center px-6 py-4 border-b border-ink-100 dark:border-ink-800 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-ink-900 dark:text-ink-100">Accounts and payers</h2>
            <p className="text-xs text-ink-500 dark:text-ink-400 mt-0.5">Each bank account in its currency, and other companies that pay part of a salary. Untick &quot;Company cash&quot; for those outside the company (e.g. a partner&apos;s own company): they are listed but don&apos;t reduce the company&apos;s cash.</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-ink-500 dark:text-ink-400 hover:bg-ink-100 dark:hover:bg-ink-800 rounded-full shrink-0" aria-label="Close"><X size={18} /></button>
        </div>

        <div className="p-6 space-y-3 overflow-y-auto">
          {payers.map((p, i) => (
            <div key={p.id} className="flex flex-wrap items-center gap-3">
              <input value={p.name} onChange={e => set(i, { name: e.target.value })} placeholder="e.g. UOB SGD" className={`${fieldClass} flex-1 min-w-[180px] text-sm`} />
              <select value={p.currency || baseCurrency} onChange={e => set(i, { currency: e.target.value })} className={`${fieldClass} w-28 text-sm`} aria-label="Currency">
                {[...new Set([baseCurrency, ...CURRENCIES.map(c => c.code)])].map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <label className="flex items-center gap-1.5 text-xs text-ink-600 dark:text-ink-300 whitespace-nowrap">
                <input type="checkbox" checked={p.inCash} onChange={e => set(i, { inCash: e.target.checked })} />
                Company cash
              </label>
              <label className="flex items-center gap-1.5 text-xs text-ink-600 dark:text-ink-300 whitespace-nowrap">
                <input type="radio" name="default-payer" checked={(defaultPayerId || payers[0]?.id) === p.id} onChange={() => setDefaultPayerId(p.id)} />
                Default
              </label>
              <button onClick={() => setPayers(prev => prev.filter((_, j) => j !== i))} className="p-1.5 text-ink-400 hover:text-negative-600 rounded-lg" aria-label="Remove"><Trash2 size={14} /></button>
            </div>
          ))}
          <button onClick={() => setPayers(prev => [...prev, { id: newId(), name: '', inCash: true, currency: baseCurrency }])} className="flex items-center gap-1.5 text-sm font-semibold text-accent-700 dark:text-accent-400 hover:underline">
            <Plus size={14} /> Add account or payer
          </button>
          <div className="pt-5 mt-2 border-t border-ink-100 dark:border-ink-800 space-y-2">
            <h3 className="text-sm font-bold text-ink-800 dark:text-ink-200">Company card</h3>
            <label className="flex items-center gap-2 text-sm text-ink-700 dark:text-ink-300">
              <input type="checkbox" checked={cardOn} onChange={e => setCardOn(e.target.checked)} />
              We pay a company credit card bill every month
            </label>
            {cardOn && (
              <input value={cardName} onChange={e => setCardName(e.target.value)} placeholder="Card name, e.g. HSBC HK credit card" className={`${fieldClass} w-full text-sm`} />
            )}
            <p className="text-xs text-ink-500 dark:text-ink-400">Its line sits under Fixed costs: enter each month&apos;s statement there and choose the account that pays it. Overheads set to &quot;by company card&quot; (in the Overheads calculator) make up its estimate.</p>
          </div>

          {teams.length > 0 && (
            <div className="pt-5 mt-2 border-t border-ink-100 dark:border-ink-800 space-y-2">
              <h3 className="text-sm font-bold text-ink-800 dark:text-ink-200">Partners</h3>
              <p className="text-xs text-ink-500 dark:text-ink-400">Teams whose salaries count as partners&apos; in the summary (the rest count as the team&apos;s).</p>
              <div className="flex flex-wrap gap-3">
                {teams.map(t => (
                  <label key={t.id} className="flex items-center gap-1.5 text-sm text-ink-700 dark:text-ink-300">
                    <input type="checkbox" checked={partners.includes(t.id!)} onChange={e => setPartners(prev => e.target.checked ? [...prev, t.id!] : prev.filter(x => x !== t.id))} />
                    {t.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          <p className="text-xs text-ink-500 dark:text-ink-400 pt-3">Who pays each line, and how a salary is split between payers, is chosen month by month in the checklist; each month starts from the previous month&apos;s choices.</p>
        </div>

        <div className="px-6 py-4 border-t border-ink-100 dark:border-ink-800 flex justify-end gap-3 shrink-0">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton onClick={save}>Save</PrimaryButton>
        </div>
      </div>
    </div>
  );
}
