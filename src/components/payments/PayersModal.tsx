"use client";
import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { PaymentPayer, PaymentSplit, PaymentsSetup, TeamMember } from '@/lib/firebase/schema';
import { PrimaryButton, SecondaryButton, fieldClass } from '@/components/ui/Button';

const newId = () => `payer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/** Who pays: company bank accounts or other companies, and how salaries are split between them. */
export function PayersModal({ isOpen, setup, members, money, onSave, onClose }: {
  isOpen: boolean;
  setup: PaymentsSetup;
  members: TeamMember[]; // internal team with a salary
  money: (n: number) => string;
  onSave: (setup: PaymentsSetup) => void;
  onClose: () => void;
}) {
  const [payers, setPayers] = useState<PaymentPayer[]>([]);
  const [defaultPayerId, setDefaultPayerId] = useState<string | undefined>();
  const [splits, setSplits] = useState<Record<string, PaymentSplit[]>>({});
  const [payerOf, setPayerOf] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    setPayers(setup.payers?.length ? setup.payers : []);
    setDefaultPayerId(setup.defaultPayerId);
    setSplits(setup.salarySplits || {});
    setPayerOf(setup.payerOf || {});
  }, [isOpen, setup]);

  if (!isOpen) return null;

  const valid = payers.filter(p => p.name.trim());
  const ids = new Set(valid.map(p => p.id));
  const save = () => {
    const cleanSplits = Object.fromEntries(Object.entries(splits)
      .map(([k, list]) => [k, list.filter(s => ids.has(s.payerId) && s.amount > 0)])
      .filter(([, list]) => (list as PaymentSplit[]).length));
    onSave({
      payers: valid.map(p => ({ ...p, name: p.name.trim() })),
      defaultPayerId: defaultPayerId && ids.has(defaultPayerId) ? defaultPayerId : valid[0]?.id,
      salarySplits: cleanSplits,
      payerOf: Object.fromEntries(Object.entries(payerOf).filter(([, v]) => ids.has(v))),
    });
  };
  const setSplit = (memberId: string, i: number, patch: Partial<PaymentSplit>) =>
    setSplits(prev => ({ ...prev, [memberId]: (prev[memberId] || []).map((s, j) => (j === i ? { ...s, ...patch } : s)) }));

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/50 backdrop-blur-sm p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-white dark:bg-ink-900 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex justify-between items-center px-6 py-4 border-b border-ink-100 dark:border-ink-800 shrink-0">
          <h2 className="text-lg font-bold text-ink-900 dark:text-ink-100">Payers</h2>
          <button onClick={onClose} className="p-1.5 text-ink-500 dark:text-ink-400 hover:bg-ink-100 dark:hover:bg-ink-800 rounded-full" aria-label="Close"><X size={18} /></button>
        </div>

        <div className="p-6 space-y-8 overflow-y-auto">
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-bold text-ink-800 dark:text-ink-200">Who pays</h3>
              <p className="text-xs text-ink-500 dark:text-ink-400 mt-0.5">Each company bank account, and other companies that pay part of a salary (e.g. a partner&apos;s own company). Only payers paying from company cash count against the cash on the Payments page.</p>
            </div>
            {payers.map((p, i) => (
              <div key={p.id} className="flex items-center gap-3">
                <input
                  value={p.name}
                  onChange={e => setPayers(prev => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  placeholder="e.g. Company HK bank"
                  className={`${fieldClass} flex-1 text-sm`}
                />
                <label className="flex items-center gap-1.5 text-xs text-ink-600 dark:text-ink-300 whitespace-nowrap">
                  <input type="checkbox" checked={p.inCash} onChange={e => setPayers(prev => prev.map((x, j) => (j === i ? { ...x, inCash: e.target.checked } : x)))} />
                  Company cash
                </label>
                <label className="flex items-center gap-1.5 text-xs text-ink-600 dark:text-ink-300 whitespace-nowrap">
                  <input type="radio" name="default-payer" checked={(defaultPayerId || payers[0]?.id) === p.id} onChange={() => setDefaultPayerId(p.id)} />
                  Default
                </label>
                <button onClick={() => setPayers(prev => prev.filter((_, j) => j !== i))} className="p-1.5 text-ink-400 hover:text-negative-600 rounded-lg" aria-label="Remove payer"><Trash2 size={14} /></button>
              </div>
            ))}
            <button onClick={() => setPayers(prev => [...prev, { id: newId(), name: '', inCash: true }])} className="flex items-center gap-1.5 text-sm font-semibold text-accent-700 dark:text-accent-400 hover:underline">
              <Plus size={14} /> Add payer
            </button>
          </section>

          {valid.length > 0 && members.length > 0 && (
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-bold text-ink-800 dark:text-ink-200">Salaries</h3>
                <p className="text-xs text-ink-500 dark:text-ink-400 mt-0.5">Who pays each salary. When another payer covers a fixed part, add it; the rest is paid by the payer on the right. Each part gets its own line in the checklist.</p>
              </div>
              <div className="divide-y divide-ink-100 dark:divide-ink-800 border border-ink-200 dark:border-ink-800 rounded-2xl">
                {members.map(m => {
                  const parts = splits[m.id!] || [];
                  const rest = (m.salary || 0) - parts.reduce((s, x) => s + (x.amount || 0), 0);
                  return (
                    <div key={m.id} className="p-3 space-y-2">
                      <div className="flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-ink-800 dark:text-ink-100 truncate">{m.name}</p>
                          <p className="text-xs text-ink-500 dark:text-ink-400">{money(m.salary || 0)} a month</p>
                        </div>
                        <span className={`text-xs tabular-nums ${rest < 0 ? 'text-negative-600 dark:text-negative-400 font-semibold' : 'text-ink-500 dark:text-ink-400'}`}>{rest < 0 ? `Parts exceed the salary by ${money(-rest)}` : parts.length ? `Rest ${money(rest)} paid by` : 'Paid by'}</span>
                        <select
                          value={payerOf[`salary:${m.id}`] && ids.has(payerOf[`salary:${m.id}`]) ? payerOf[`salary:${m.id}`] : (defaultPayerId && ids.has(defaultPayerId) ? defaultPayerId : valid[0].id)}
                          onChange={e => setPayerOf(prev => ({ ...prev, [`salary:${m.id}`]: e.target.value }))}
                          className={`${fieldClass} py-1 text-xs w-44`}
                          aria-label={`Who pays ${m.name}`}
                        >
                          {valid.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </div>
                      {parts.map((s, i) => (
                        <div key={i} className="flex items-center gap-3 pl-4">
                          <span className="text-xs text-ink-500 dark:text-ink-400 flex-1">Part paid by</span>
                          <select value={s.payerId} onChange={e => setSplit(m.id!, i, { payerId: e.target.value })} className={`${fieldClass} py-1 text-xs w-44`}>
                            {valid.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                          </select>
                          <input
                            defaultValue={s.amount || ''}
                            inputMode="decimal"
                            placeholder="Amount"
                            onBlur={e => setSplit(m.id!, i, { amount: Math.round((parseFloat(e.currentTarget.value.replace(/,/g, '')) || 0) * 100) / 100 })}
                            className={`${fieldClass} py-1 text-xs text-right w-28`}
                          />
                          <button onClick={() => setSplits(prev => ({ ...prev, [m.id!]: parts.filter((_, j) => j !== i) }))} className="p-1 text-ink-400 hover:text-negative-600" aria-label="Remove part"><Trash2 size={13} /></button>
                        </div>
                      ))}
                      <button
                        onClick={() => setSplits(prev => ({ ...prev, [m.id!]: [...parts, { payerId: valid.find(p => p.id !== (payerOf[`salary:${m.id}`] || defaultPayerId))?.id || valid[0].id, amount: 0 }] }))}
                        className="ml-4 flex items-center gap-1 text-xs font-semibold text-accent-700 dark:text-accent-400 hover:underline"
                      >
                        <Plus size={12} /> Part paid by another payer
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <div className="px-6 py-4 border-t border-ink-100 dark:border-ink-800 flex justify-end gap-3 shrink-0">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton onClick={save}>Save</PrimaryButton>
        </div>
      </div>
    </div>
  );
}
