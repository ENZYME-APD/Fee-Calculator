
'use client';
import { isSuperadminEmail } from '@/lib/auth/superadmin';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Building, Plus, Trash2, Info, RefreshCw, CheckCircle2, ChevronDown, ChevronRight, Upload, Download } from 'lucide-react';
import { getTeamMembers, getOverheadsProfile, updateOverheadsProfile, updateTeamMember, getCategories, OverheadsConflictError } from '@/lib/firebase/db';
import { TeamMember, OverheadsProfile, OverheadCategory, OverheadItem, TeamCategory } from '@/lib/firebase/schema';
import { useAuth } from '@/lib/auth/AuthContext';
import { useRouter } from 'next/navigation';
import { v4 as uuidv4 } from 'uuid';
import { Tooltip } from '@/components/ui/Tooltip';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend } from 'recharts';
import { SecondaryButton, PrimaryButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

import { tc, CHART_COLORS } from '@/lib/theme';
// Starter list for a company that hasn't saved Overheads yet. Generic on purpose: this ships to
// every new customer, so never put a real company's suppliers or people here.
const DEFAULT_CATEGORIES: OverheadCategory[] = [
  { id: 'cat-1', name: 'Consultants & corporate', items: [
    { id: 'item-1-1', name: 'Accounting', yearlyCost: 0, isActive: true },
    { id: 'item-1-2', name: 'Audit', yearlyCost: 0, isActive: true },
    { id: 'item-1-3', name: 'Legal', yearlyCost: 0, isActive: true },
    { id: 'item-1-4', name: 'Company secretary', yearlyCost: 0, isActive: true },
    { id: 'item-1-5', name: 'Bank fees', yearlyCost: 0, isActive: true }
  ]},
  { id: 'cat-2', name: 'Marketing & business development', items: [
    { id: 'item-2-1', name: 'Business travel', yearlyCost: 0, isActive: true },
    { id: 'item-2-2', name: 'Conferences & events', yearlyCost: 0, isActive: true },
    { id: 'item-2-3', name: 'Website & marketing', yearlyCost: 0, isActive: true }
  ]},
  { id: 'cat-3', name: 'IT & software', items: [
    { id: 'item-3-1', name: 'CAD / BIM licences', yearlyCost: 0, isActive: true },
    { id: 'item-3-2', name: '3D & rendering software', yearlyCost: 0, isActive: true },
    { id: 'item-3-3', name: 'Office suite & email', yearlyCost: 0, isActive: true },
    { id: 'item-3-4', name: 'Cloud storage', yearlyCost: 0, isActive: true },
    { id: 'item-3-5', name: 'Accounting software', yearlyCost: 0, isActive: true },
    { id: 'item-3-6', name: 'Collaboration tools', yearlyCost: 0, isActive: true },
    { id: 'item-3-7', name: 'Website hosting', yearlyCost: 0, isActive: true },
    { id: 'item-3-8', name: 'Hardware depreciation', yearlyCost: 0, isActive: true }
  ]},
  { id: 'cat-4', name: 'Office & others', items: [
    { id: 'item-4-1', name: 'Office rent & utilities', yearlyCost: 0, isActive: true },
    { id: 'item-4-2', name: 'Professional memberships', yearlyCost: 0, isActive: true },
    { id: 'item-4-3', name: 'Health insurance', yearlyCost: 0, isActive: true },
    { id: 'item-4-4', name: 'Professional indemnity insurance', yearlyCost: 0, isActive: true }
  ]}
];

const COLORS = CHART_COLORS;

export default function OverheadsPage() {
  const { user, dbUser, loading: authLoading } = useAuth();
  const router = useRouter();
  const isSuperadmin = isSuperadminEmail(user?.email);
  const isAdmin = dbUser?.role === 'admin' || isSuperadmin;
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [profile, setProfile] = useState<OverheadsProfile | null>(null);
  
  const [yearlyIncomeTarget, setYearlyIncomeTarget] = useState(1000000);
  const [workingHoursPerYear, setWorkingHoursPerYear] = useState(1832);
  const [categories, setCategories] = useState<OverheadCategory[]>(DEFAULT_CATEGORIES);
  const [teamCategories, setTeamCategories] = useState<TeamCategory[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  // Saving refuses if the overheads changed elsewhere (another admin or an AI assistant) since loading
  const [conflict, setConflict] = useState(false);

  const [isNonBillableCollapsed, setIsNonBillableCollapsed] = useState(false);
  const [showConsultants, setShowConsultants] = useState(false);
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [confirmConfig, setConfirmConfig] = useState<{isOpen: boolean, title: string, message: string, action: () => void}>({ isOpen: false, title: '', message: '', action: () => {} });

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!isAdmin) {
      router.replace('/overview');
      return;
    }

    const loadData = async () => {
      setLoading(true);
      try {
        const [mems, tCats, prof] = await Promise.all([
          getTeamMembers(),
          getCategories(),
          getOverheadsProfile()
        ]);
        setMembers(mems);
        setTeamCategories(tCats);
        if (prof) {
          setProfile(prof);
          setYearlyIncomeTarget(prof.yearlyIncomeTarget || 1000000);
          setWorkingHoursPerYear(prof.workingHoursPerYear || 1832);
          if (prof.categories && prof.categories.length > 0) {
            setCategories(prof.categories);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [authLoading, isAdmin]);

  const computedStats = useMemo(() => {
    let nonBillableSalaries = 0;
    let billableHoursTotal = 0;
    let totalTeam = members.length;
    let totalMonthlyBase = 0;

    members.forEach(m => {
      const cat = m.category || 'UNCATEGORIZED';
      const categoryObj = teamCategories.find(c => c.id === cat);
      const isExternal = categoryObj?.type === 'external';
      if (!showConsultants && isExternal) {
        return; // skip external team members from non-billable overheads if hidden
      }

      const pct = (m.nonBillablePercentage || 0) / 100;
      const yearlySalary = (m.salary * 12);
      nonBillableSalaries += yearlySalary * pct;
      billableHoursTotal += workingHoursPerYear * (1 - pct);
      totalMonthlyBase += m.salary;
    });

    let otherExpenses = 0;
    
    const chartData = [
      { name: 'Non-Billable Time', value: nonBillableSalaries }
    ];

    categories.forEach(c => {
      let catTotal = 0;
      c.items.forEach(i => {
        if (i.isActive) {
          otherExpenses += i.yearlyCost;
          catTotal += i.yearlyCost;
        }
      });
      if (catTotal > 0) {
        chartData.push({ name: c.name, value: catTotal });
      }
    });

    const totalOverheadsYearly = nonBillableSalaries + otherExpenses;
    const overheadPercentVsIncome = yearlyIncomeTarget > 0 ? totalOverheadsYearly / yearlyIncomeTarget : 0;
    
    const totalYearlyBaseSalaries = totalMonthlyBase * 12;
    const multiplier = totalYearlyBaseSalaries > 0 ? (totalYearlyBaseSalaries + totalOverheadsYearly) / totalYearlyBaseSalaries : 1;

    const coreTeamCount = members.filter(m => teamCategories.find(c => c.id === m.category)?.type !== 'external').length;
    const monthlyOverheadPerPerson = coreTeamCount > 0 ? (totalOverheadsYearly / 12) / coreTeamCount : 0;

    return {
      nonBillableSalaries,
      otherExpenses,
      totalOverheadsYearly,
      overheadPercentVsIncome,
      multiplier,
      billableHoursTotal,
      chartData: chartData.filter(d => d.value > 0),
      coreTeamCount,
      monthlyOverheadPerPerson
    };
  }, [members, categories, workingHoursPerYear, yearlyIncomeTarget, showConsultants, teamCategories]);

    const handleExpandAll = () => {
    setIsNonBillableCollapsed(false);
    const newCols: Record<string, boolean> = {};
    categories.forEach(c => newCols[c.id] = false);
    setCollapsedCategories(newCols);
  };
  
  const handleCollapseAll = () => {
    setIsNonBillableCollapsed(true);
    const newCols: Record<string, boolean> = {};
    categories.forEach(c => newCols[c.id] = true);
    setCollapsedCategories(newCols);
  };

  const initialLoadRef = useRef(true);
  
  useEffect(() => {
    if (loading) return;
    if (initialLoadRef.current) {
      initialLoadRef.current = false;
      return;
    }
    
    const timer = setTimeout(() => {
      handleSave();
    }, 1000);
    
    return () => clearTimeout(timer);
  }, [yearlyIncomeTarget, workingHoursPerYear, categories]);

  const handleSave = async () => {
    if (conflict) return;
    setSaving(true);
    try {
      const totalYearlyOverhead = computedStats.totalOverheadsYearly;
      const monthlyOverheadTotal = totalYearlyOverhead / 12;
      const overheadPerPerson = members.length > 0 ? monthlyOverheadTotal / members.length : 0;

      await updateOverheadsProfile({
        yearlyIncomeTarget,
        workingHoursPerYear,
        categories,
        calculatedOverheadPerPerson: overheadPerPerson
      }, profile?.updatedAt ?? null);
      const prof = await getOverheadsProfile();
      setProfile(prof);
    } catch(e) {
      if (e instanceof OverheadsConflictError) { setConflict(true); return; }
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const performSync = async () => {
    setSyncing(true);
    try {
      const totalYearlyOverhead = computedStats.totalOverheadsYearly;
      const monthlyOverheadTotal = totalYearlyOverhead / 12;
      
      const coreMembers = members.filter(m => {
        const categoryObj = teamCategories.find(c => c.id === m.category);
        return categoryObj?.type !== 'external';
      });

      const activeMembers = coreMembers.filter(m => !m.isOverheadsManuallyOverridden);
      
      if (activeMembers.length > 0) {
        const overheadPerPerson = monthlyOverheadTotal / coreMembers.length;
        
        await Promise.all(activeMembers.map(m => {
          const baseCost = (m.salary + Math.round(overheadPerPerson)) / 160;
          return updateTeamMember(m.id!, { overheads: Math.round(overheadPerPerson), costPerHour: baseCost });
        }));
        const mems = await getTeamMembers();
        setMembers(mems);
        window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: 'Successfully synced overheads to team' } }));
      }
    } catch(e) {
      console.error(e);
      window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: 'Error syncing overheads' } }));
    } finally {
      setSyncing(false);
    }
  };

  const handleSyncToTeam = () => {
    setConfirmConfig({
      isOpen: true,
      title: 'Sync Overheads',
      message: 'This will update the overheads for all team members who are not manually overridden. Proceed?',
      action: performSync
    });
  };

  const handleMemberChange = async (id: string, nonBillablePercentage: number, nonBillableDescription?: string) => {
    const update: any = { nonBillablePercentage };
    if (nonBillableDescription !== undefined) update.nonBillableDescription = nonBillableDescription;
    setMembers(prev => prev.map(m => m.id === id ? { ...m, ...update } : m));
    await updateTeamMember(id, update);
  };

  const addCategoryItem = (catId: string) => {
    setCategories(prev => prev.map(c => {
      if (c.id === catId) {
        return {
          ...c,
          items: [...c.items, { id: uuidv4(), name: 'New Expense', yearlyCost: 0, isActive: true }]
        };
      }
      return c;
    }));
    // Auto-expand
    setCollapsedCategories(prev => ({ ...prev, [catId]: false }));
  };

  const updateItem = (catId: string, itemId: string, updates: Partial<OverheadItem>) => {
    setCategories(prev => prev.map(c => {
      if (c.id === catId) {
        return {
          ...c,
          items: c.items.map(i => i.id === itemId ? { ...i, ...updates } : i)
        };
      }
      return c;
    }));
  };

  const removeItem = (catId: string, itemId: string) => {
    setCategories(prev => prev.map(c => {
      if (c.id === catId) {
        return {
          ...c,
          items: c.items.filter(i => i.id !== itemId)
        };
      }
      return c;
    }));
  };

  

  const handleExportCSV = () => {
    let csv = "Category,Expense Name,Yearly Cost,Is Active\n";
    categories.forEach(cat => {
      cat.items.forEach(item => {
        csv += `"${cat.name.replace(/"/g, '""')}","${item.name.replace(/"/g, '""')}",${item.yearlyCost},${item.isActive}\n`;
      });
    });
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'overheads_expenses.csv';
    link.click();
  };

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const lines = text.split('\n');
      
      const newCats = [...categories];
      
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        
        // Simple CSV parse handling quotes
        const match = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);
        if (!match || match.length < 4) continue;
        
        const catName = match[0].replace(/^"|"$/g, '').replace(/""/g, '"');
        const itemName = match[1].replace(/^"|"$/g, '').replace(/""/g, '"');
        const cost = parseFloat(match[2]) || 0;
        const isActive = match[3].toLowerCase() === 'true';

        let targetCat = newCats.find(c => c.name === catName);
        if (!targetCat) {
          targetCat = { id: uuidv4(), name: catName, items: [] };
          newCats.push(targetCat);
        }

        targetCat.items.push({
          id: uuidv4(),
          name: itemName,
          yearlyCost: cost,
          isActive
        });
      }
      
      setCategories(newCats);
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  if (authLoading || !isAdmin) return <div className="p-8 text-white">Loading...</div>;
  if (loading) return <div className="p-8 text-white">Loading...</div>;

  return (
    <div className="flex flex-col h-full w-full p-8 text-ink-900 dark:text-ink-50">
      <div className="max-w-7xl mx-auto w-full flex flex-col h-full min-h-0">
        {conflict && (
          <div className="mb-4 px-4 py-2.5 rounded-lg border border-negative-200 dark:border-negative-800/60 bg-negative-50 dark:bg-negative-950/40 text-sm text-negative-800 dark:text-negative-200 flex items-center justify-between gap-4 shrink-0">
            <span>
              <span className="font-semibold">The overheads were changed elsewhere</span>, by another admin or an AI assistant. Your latest edit wasn&apos;t saved, so nothing of theirs is overwritten. Reload to see the current version, then redo your edit.
            </span>
            <button onClick={() => window.location.reload()} className="shrink-0 font-semibold hover:underline">Reload</button>
          </div>
        )}
        <div className="flex items-center justify-between mb-6 shrink-0">
          <div>
            <h1 className="text-[22px] font-bold text-ink-900 dark:text-ink-50 tracking-tight">Overheads calculator</h1>
            <p className="text-[13px] text-ink-500 dark:text-ink-400 mt-0.5">Set target income and overhead costs to derive team hourly rates.</p>
          </div>
          <div className="flex items-center gap-2">
            <SecondaryButton onClick={() => fileInputRef.current?.click()}>
              <Upload size={14} />
              Import CSV
            </SecondaryButton>
            <input type="file" accept=".csv" ref={fileInputRef} onChange={handleImportCSV} className="hidden" />
            <SecondaryButton onClick={handleExportCSV}>
              <Download size={14} />
              Export
            </SecondaryButton>
            <PrimaryButton onClick={handleSyncToTeam} disabled={syncing} className="bg-positive-600 hover:bg-positive-700">
              <RefreshCw size={14} className={syncing ? "animate-spin" : ""} />
              {syncing ? 'Syncing...' : 'Sync to Team'}
            </PrimaryButton>

            {saving && <span className="text-xs font-semibold text-ink-500 flex items-center gap-1.5"><RefreshCw size={12} className="animate-spin" /> Saving...</span>}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 flex-1 min-h-0">
          {/* LEFT: Stats */}
          <div className="lg:col-span-1 h-full overflow-y-auto pr-2 pb-8 custom-scrollbar">
            <div className="space-y-4 lg:mt-[52px]">
            <Card className="p-4">
              <h3 className="text-xs font-medium text-ink-500 mb-4">Global metrics</h3>
              <div className="space-y-3 mb-6">
                <div className="flex justify-between items-center bg-ink-50 dark:bg-ink-950 px-3 py-2 rounded-lg border border-ink-100 dark:border-ink-800">
                  <label className="text-xs font-medium text-ink-500">Target income</label>
                  <input 
                    type="text" 
                    value={yearlyIncomeTarget ? yearlyIncomeTarget.toLocaleString() : ''}
                    onChange={e => {
                      const val = e.target.value.replace(/[^0-9]/g, '');
                      setYearlyIncomeTarget(val ? parseInt(val) : 0);
                    }}
                    className="w-24 bg-transparent text-right outline-none font-bold text-sm"
                  />
                </div>
                <div className="flex justify-between items-center bg-ink-50 dark:bg-ink-950 px-3 py-2 rounded-lg border border-ink-100 dark:border-ink-800">
                  <label className="text-xs font-medium text-ink-500">Work hrs/yr</label>
                  <input 
                    type="text" 
                    value={workingHoursPerYear ? workingHoursPerYear.toLocaleString() : ''}
                    onChange={e => {
                      const val = e.target.value.replace(/[^0-9]/g, '');
                      setWorkingHoursPerYear(val ? parseInt(val) : 0);
                    }}
                    className="w-24 bg-transparent text-right outline-none font-bold text-sm"
                  />
                </div>
              </div>

              <h3 className="text-xs font-medium text-ink-500 mb-4">Summary</h3>
              
              <div className="grid grid-cols-2 gap-4 mb-2">
                <div>
                  <div className="text-xs font-medium text-ink-500 mb-1">Total/yr</div>
                  <div className="text-xl font-bold text-negative-500">${computedStats.totalOverheadsYearly.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-ink-500 mb-1">Monthly burn</div>
                  <div className="text-xl font-bold">${(computedStats.totalOverheadsYearly / 12).toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-ink-500 mb-1">Multiplier</div>
                  <div className="text-xl font-bold text-accent-500">{computedStats.multiplier.toFixed(2)}x</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-ink-500 mb-1">% of income</div>
                  <div className="text-xl font-bold">{(computedStats.overheadPercentVsIncome * 100).toFixed(1)}%</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-ink-500 mb-1">Core staff</div>
                  <div className="text-xl font-bold">{computedStats.coreTeamCount}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-ink-500 mb-1">Mthly / staff</div>
                  <div className="text-xl font-bold text-positive-500">${computedStats.monthlyOverheadPerPerson.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <h3 className="text-sm font-semibold text-ink-500 mb-4">Breakdown</h3>
              <div className="h-32 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={computedStats.chartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={60}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {computedStats.chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip 
                      formatter={(value: any) => `$${value.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
                      contentStyle={{ backgroundColor: tc('ink', 900), border: 'none', borderRadius: '8px', color: tc('ink', 50) }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 mt-2">
                {computedStats.chartData.map((d, i) => (
                  <div key={d.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                      <span className="text-ink-600 dark:text-ink-400 truncate max-w-[100px]">{d.name}</span>
                    </div>
                    <span className="font-bold">${d.value.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                  </div>
                ))}
              </div>
            </Card>


          </div>

          {/* RIGHT: Data Entry */}
          </div>
          <div className="lg:col-span-3 flex flex-col h-full min-h-0">
            <div className="flex justify-between items-center bg-transparent shrink-0 mb-6">
              <h2 className="text-xl font-bold">Expense categories</h2>
              <div className="flex items-center gap-2">
                <SecondaryButton onClick={handleExpandAll}>Expand all</SecondaryButton>
                <SecondaryButton onClick={handleCollapseAll}>Collapse all</SecondaryButton>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto pr-4 pb-24 space-y-6 custom-scrollbar">
            {/* Non Billable Roster */}
            <Card>
              <button 
                onClick={() => setIsNonBillableCollapsed(!isNonBillableCollapsed)}
                className={`w-full p-4 flex justify-between items-center hover:bg-ink-50 dark:hover:bg-ink-800/50 transition-colors text-left focus-visible:outline-offset-[-2px] ${!isNonBillableCollapsed ? 'border-b border-ink-100 dark:border-ink-800' : ''}`}
              >
                <div className="flex items-center gap-2">
                  {isNonBillableCollapsed ? <ChevronRight size={18} className="text-ink-500" /> : <ChevronDown size={18} className="text-ink-500" />}
                  <h2 className="font-bold text-base">1. Non-billable time (salaries)</h2>
                </div>
                <div className="text-sm font-bold text-ink-500">
                  ${computedStats.nonBillableSalaries.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
              </button>
              
              {!isNonBillableCollapsed && (
                <div className="p-0">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-ink-50 dark:bg-ink-950 text-xs font-medium text-ink-500">
                        <th className="px-4 py-2 border-b border-ink-100 dark:border-ink-800">Team member</th>
                        <th className="px-4 py-2 border-b border-ink-100 dark:border-ink-800">Yearly salary</th>
                        <th className="px-4 py-2 border-b border-ink-100 dark:border-ink-800">Task description</th>
                        <th className="px-4 py-2 border-b border-ink-100 dark:border-ink-800">% Non-billable</th>
                        <th className="px-4 py-2 border-b border-ink-100 dark:border-ink-800 text-right">Burden ($/yr)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(
                        members.reduce((groups, m) => {
                          const cat = m.category || 'UNCATEGORIZED';
                          if (!groups[cat]) groups[cat] = [];
                          groups[cat].push(m);
                          return groups;
                        }, {} as Record<string, TeamMember[]>)
                      )
                      .sort(([catA], [catB]) => {
                        const orderA = teamCategories.find(c => c.id === catA)?.order ?? 99;
                        const orderB = teamCategories.find(c => c.id === catB)?.order ?? 99;
                        return orderA - orderB;
                      })
                      .map(([categoryId, catMembers]) => {
                        const categoryObj = teamCategories.find(c => c.id === categoryId);
                        const categoryName = categoryObj?.name || 'Uncategorized';
                        const isExternal = categoryObj?.type === 'external';
                        if (!showConsultants && isExternal) {
                          return null;
                        }
                        return (
                          <React.Fragment key={categoryId}>
                            <tr className="bg-ink-100/50 dark:bg-ink-800/50">
                              <td colSpan={5} className="px-4 py-1.5 font-medium text-xs text-ink-500 dark:text-ink-400">
                                {categoryName}
                              </td>
                            </tr>
                            {catMembers.map(m => {
                              const yearly = m.salary * 12;
                              const pct = m.nonBillablePercentage || 0;
                              const burden = yearly * (pct / 100);
                              return (
                                <tr key={m.id} className="border-b border-ink-50 dark:border-ink-800/50 last:border-0 hover:bg-ink-50 dark:hover:bg-ink-800/20">
                                  <td className="px-4 py-2 text-sm font-medium pl-8">{m.name}</td>
                                  <td className="px-4 py-2 text-sm text-ink-500">${yearly.toLocaleString()}</td>
                                  <td className="px-4 py-2 text-sm">
                                    <input 
                                      type="text"
                                      value={m.nonBillableDescription || ''}
                                      onChange={e => handleMemberChange(m.id!, m.nonBillablePercentage || 0, e.target.value)}
                                      placeholder="e.g. Admin, BD..."
                                      className="w-full bg-transparent border-b border-transparent hover:border-ink-200 dark:hover:border-ink-700 focus:border-accent-500 px-1 py-1 text-sm outline-none transition-colors"
                                    />
                                  </td>
                                  <td className="px-4 py-2 text-sm">
                                    <div className="flex items-center gap-2">
                                      <input 
                                        type="number" 
                                        min="0" max="100" 
                                        value={pct}
                                        onChange={e => handleMemberChange(m.id!, Number(e.target.value), m.nonBillableDescription)}
                                        className="w-16 bg-white dark:bg-ink-950 border border-ink-200 dark:border-ink-700 focus:border-accent-500 px-2 py-1 text-sm rounded outline-none"
                                      />
                                      <span className="text-sm font-bold text-ink-500">%</span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-2 text-sm text-right font-bold text-negative-500/80">${burden.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                                </tr>
                              );
                            })}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            {/* Other Categories */}
            <div className="flex flex-col space-y-6">
              {categories.map((cat, catIdx) => {
                const catTotal = cat.items.filter(i => i.isActive).reduce((sum, i) => sum + i.yearlyCost, 0);
                const isCollapsed = collapsedCategories[cat.id];
                
                return (
                  <Card key={cat.id}>
                    <button 
                      onClick={() => setCollapsedCategories(prev => ({ ...prev, [cat.id]: !isCollapsed }))}
                      className={`w-full p-4 flex justify-between items-center hover:bg-ink-50 dark:hover:bg-ink-800/50 transition-colors text-left focus-visible:outline-offset-[-2px] ${!isCollapsed ? 'border-b border-ink-100 dark:border-ink-800' : ''}`}
                    >
                      <div className="flex items-center gap-2">
                        {isCollapsed ? <ChevronRight size={18} className="text-ink-500" /> : <ChevronDown size={18} className="text-ink-500" />}
                        <h2 className="font-bold text-base">{catIdx + 2}. {cat.name}</h2>
                      </div>
                      <div className="text-sm font-bold text-ink-500">
                        ${catTotal.toLocaleString()}
                      </div>
                    </button>
                    
                    {!isCollapsed && (
                      <div className="p-4 flex-1">
                        {cat.items.length === 0 ? (
                          <div className="text-sm text-ink-500 italic mb-4">No items yet.</div>
                        ) : (
                          <div className="space-y-3 mb-4">
                            
                          <div className="flex items-center gap-3 px-1 mb-2 text-xs font-medium text-ink-500">
                            <div className="w-3"></div>
                            <div className="flex-1 min-w-0 pl-1">Expense</div>
                            <div className="w-20 text-right">Monthly</div>
                            <div className="w-24 text-right pr-6">Yearly total</div>
                          </div>
                          {cat.items.map(item => (
                              <React.Fragment key={item.id}>
                              <div className={`flex items-center gap-3 ${!item.isActive ? 'opacity-50' : ''}`}>
                                <input 
                                  type="checkbox" 
                                  checked={item.isActive}
                                  onChange={e => updateItem(cat.id, item.id, { isActive: e.target.checked })}
                                  className="rounded border-ink-300"
                                />
                                <input 
                                  type="text"
                                  value={item.name}
                                  onChange={e => updateItem(cat.id, item.id, { name: e.target.value })}
                                  placeholder="Expense name"
                                  className="flex-1 min-w-0 bg-transparent border-b border-ink-200 dark:border-ink-700 focus:border-accent-500 px-1 py-1 text-sm outline-none"
                                />
                                <div className="flex items-center gap-1 shrink-0">
                                  <span className="text-ink-500 text-sm">$</span>
                                  <input 
                                    type="number"
                                    value={Math.round((item.yearlyCost || 0) / 12) || ''}
                                    onChange={e => updateItem(cat.id, item.id, { yearlyCost: Number(e.target.value) * 12 })}
                                    className="w-16 bg-transparent border-b border-ink-200 dark:border-ink-700 focus:border-accent-500 px-1 py-1 text-sm outline-none text-right"
                                    placeholder="0"
                                  />
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span className="text-ink-500 text-sm">$</span>
                                  <input 
                                    type="number"
                                    value={item.yearlyCost || ''}
                                    onChange={e => updateItem(cat.id, item.id, { yearlyCost: Number(e.target.value) })}
                                    className="w-20 bg-transparent border-b border-ink-200 dark:border-ink-700 focus:border-accent-500 px-1 py-1 text-sm font-bold outline-none text-right text-ink-700 dark:text-ink-200"
                                    placeholder="0"
                                  />
                                </div>
                                <button onClick={() => removeItem(cat.id, item.id)} className="text-ink-500 hover:text-negative-500 shrink-0 ml-2">
                                  <Trash2 size={14} />
                                </button>
                              </div>
                              <PaymentTiming item={item} onChange={u => updateItem(cat.id, item.id, u)} />
                              </React.Fragment>
                            ))}
                          </div>
                        )}
                        
                        <button 
                          onClick={() => addCategoryItem(cat.id)}
                          className="flex items-center gap-1 text-sm font-bold text-accent-600 hover:text-accent-700"
                        >
                          <Plus size={14} /> Add Item
                        </button>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
            </div>

          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmConfig.isOpen}
        title={confirmConfig.title}
        message={confirmConfig.message}
        onConfirm={() => {
          confirmConfig.action();
          setConfirmConfig(prev => ({ ...prev, isOpen: false }));
        }}
        onCancel={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}


const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** When an overhead is actually paid, for the Payments page and the forecast (rates still use the yearly cost). */
function PaymentTiming({ item, onChange }: { item: OverheadItem; onChange: (u: Partial<OverheadItem>) => void }) {
  const schedule = item.schedule || 'monthly';
  const via = item.paidVia || (schedule === 'budget' ? 'card' : 'bank');
  const sel = 'bg-transparent text-[11px] text-ink-500 dark:text-ink-400 hover:text-ink-800 dark:hover:text-ink-200 rounded cursor-pointer focus:outline-none';
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-7 -mt-1 mb-1 ${!item.isActive ? 'opacity-50' : ''}`}>
      <span className="text-[11px] text-ink-400">Paid</span>
      <select
        value={schedule}
        onChange={e => {
          const v = e.target.value as NonNullable<OverheadItem['schedule']>;
          onChange({ schedule: v === 'monthly' ? undefined : v, ...(v === 'budget' && via === 'bank' ? { paidVia: 'card' } : {}), ...(v !== 'budget' && via === 'claims' ? { paidVia: undefined } : {}) });
        }}
        className={sel}
        aria-label="How often it is paid"
      >
        <option value="monthly">monthly</option>
        <option value="quarterly">quarterly</option>
        <option value="yearly">yearly</option>
        <option value="budget">as a budget</option>
      </select>
      {(schedule === 'yearly' || schedule === 'quarterly') && (
        <>
          <span className="text-[11px] text-ink-400">{schedule === 'yearly' ? 'in' : 'from'}</span>
          <select value={item.payMonth || 1} onChange={e => onChange({ payMonth: Number(e.target.value) })} className={sel} aria-label="Payment month">
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </>
      )}
      <span className="text-[11px] text-ink-400">by</span>
      <select
        value={via}
        onChange={e => onChange({ paidVia: e.target.value === 'bank' && schedule !== 'budget' ? undefined : e.target.value as OverheadItem['paidVia'] })}
        className={sel}
        aria-label="How it is paid"
        title="Card: part of the company card's monthly bill. Claims: paid back to people through claims."
      >
        {schedule !== 'budget' && <option value="bank">bank transfer</option>}
        <option value="card">company card</option>
        <option value="claims">claims</option>
      </select>
    </div>
  );
}
