"use client";
import { isSuperadminEmail } from '@/lib/auth/superadmin';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { paymentAmount } from '@/lib/utils/payments';
import { 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Link2,
  GripVertical,
  ArrowUp,
  ArrowDown,
  RefreshCw, 
  Download, 
  Trash2, 
  TrendingUp, 
  ArrowUpRight, 
  Check, 
  FolderSync,
  Landmark,
  RotateCcw,
  UserCheck,
  Edit2,
  Undo2,
  Eye,
  EyeOff,
  Tags,
  ChevronsDownUp,
  ChevronsUpDown,
  CheckCircle2,
  Clock,
  Circle
} from 'lucide-react';
import { 
  ForecastProfile, 
  ForecastRow, 
  ForecastPill, 
  ForecastStage, 
  ForecastOutflowItem, 
  Project, 
  Phase, 
  Payment,
  TeamMember,
  TeamCategory,
  CommissionShare,
  ProjectCost,
  Allocation,
  ForecastGroup,
  ForecastOutflowPill,
  OverheadsProfile
} from '@/lib/firebase/schema';
import { 
  getForecastProfile, 
  updateForecastProfile, ForecastConflictError, subscribeForecastProfile, 
  getProjects, 
  getPhases, 
  getPayments, 
  getTeamMembers,
  getAllocations,
  getProjectCosts,
  getOverheadsProfile,
  getCategories
} from '@/lib/firebase/db';
import { computeProjectFinancials } from '@/lib/utils/projectFinancials';
import { runningForMonth } from '@/lib/payments/checklist';
import { getAllocationRate } from '@/lib/utils/allocationCost';
import { useAppSettings } from '@/lib/auth/AuthContext';
import { Card } from '@/components/ui/Card';
import { PrimaryButton, SecondaryButton, IconButton, fieldClass } from '@/components/ui/Button';
import { LinkReviewModal } from './LinkReviewModal';
import { mergeForecast, pickMergeable, MergeableProfile } from '@/lib/forecast/merge';
import { EditPillModal } from './EditPillModal';
import { AddRowModal } from './AddRowModal';
import { EditRowModal } from './EditRowModal';
import { GROUP_COLORS, ManageGroupsModal, newGroupId, nextGroupColor } from './groups';
import { OutflowPillModal } from './OutflowPillModal';
import { collectionsSplit, entryFromInvoice, invoiceOf, linkedEntry, suggestLinks, LINKABLE, pillShares, withShares, sharesLabel } from '@/lib/forecast/collections';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { useAuth } from '@/lib/auth/AuthContext';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

// Defaults for a company that has no forecast yet. Never put real company data here:
// this file ships to every customer's browser.
const DEFAULT_SETTINGS = {
  visibleMonthsCount: 6,
  startingBankBalance: 0,
  possibleConversion: 50,
  invoicingConversion: 90,
};

// Helpers to format YYYY-MM
function addMonths(yearMonth: string, offset: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  const newY = d.getUTCFullYear();
  const newM = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${newY}-${newM}`;
}

function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Months since year 0, for comparing and counting YYYY-MM keys. */
function monthIndex(yearMonth: string): number {
  const [y, m] = yearMonth.split('-').map(Number);
  return y * 12 + (m - 1);
}

function monthKeyFromDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * An outflow's base amount for a month: the live Team resources + Overheads figure for a linked
 * line; otherwise the month's own entry, or the line's every-month amount.
 */
/**
 * The main running-costs line (burn_base) is linked to Team resources + Overheads by default;
 * it only uses typed amounts once someone unlinks it (linkedToOverheads === false).
 */
function isLinkedLine(item: ForecastOutflowItem): boolean {
  return item.linkedToOverheads ?? item.id === 'burn_base';
}

function outflowBase(item: ForecastOutflowItem, monthKey: string, linkedMonthly: number): number {
  if (isLinkedLine(item)) return linkedMonthly;
  // A month's expenses replace the repeating every-month amount (set when a line is unlinked)
  const pills = item.monthlyPills?.[monthKey];
  if (pills && pills.length) return pills.reduce((sum, p) => sum + (p.amount || 0), 0);
  return item.monthlyAmounts?.[monthKey] ?? item.defaultMonthlyAmount ?? 0;
}

/** Older lines stored one number per month; turn those into expense pills. */
function migrateOutflow(item: ForecastOutflowItem): ForecastOutflowItem {
  if (isLinkedLine(item)) return item;
  const entries = Object.entries(item.monthlyAmounts || {});
  if (entries.length === 0) return item;
  const monthlyPills = { ...(item.monthlyPills || {}) };
  entries.forEach(([m, amount], i) => {
    if (monthlyPills[m]?.length) return;
    // A 0 only matters when it overrides a repeating amount
    if (!amount && !item.defaultMonthlyAmount) return;
    monthlyPills[m] = [{ id: `opill_${m}_${i}`, amount: Math.round(amount || 0) }];
  });
  return { ...item, monthlyAmounts: {}, monthlyPills };
}

/** Base plus the month's +/- adjustment. */
function outflowAmount(item: ForecastOutflowItem, monthKey: string, linkedMonthly: number): number {
  return outflowBase(item, monthKey, linkedMonthly) + (item.monthlyAdjustments?.[monthKey] ?? 0);
}


/**
 * ± correction for one month. Keeps what you type while you type it, so "-" can be typed first:
 * -1500 lowers the month's cost, 2000 or +2000 adds to it. Empty or 0 removes it.
 */
function AdjustInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const show = (v: number) => (v ? (v > 0 ? `+${v}` : String(v)) : '');
  const [draft, setDraft] = useState(show(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setDraft(show(value)); }, [value, focused]);
  const parse = (txt: string) => {
    const t = txt.replace(/[^0-9.+-]/g, '');
    const sign = t.trim().startsWith('-') ? -1 : 1;
    const n = parseFloat(t.replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) ? sign * Math.round(n) : 0;
  };
  const shown = focused ? draft : show(value);
  return (
    <input
      type="text"
      inputMode="text"
      value={shown}
      onFocus={() => { setFocused(true); setDraft(show(value)); }}
      onBlur={() => { setFocused(false); onChange(parse(draft)); }}
      onChange={e => {
        const t = e.target.value.replace(/[^0-9.+-]/g, '');
        setDraft(t);
        onChange(parse(t));
      }}
      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      placeholder="± adjust"
      title="Correction for this month only: -1500 lowers the cost (e.g. salaries left unpaid), 2000 adds to it."
      aria-label={label}
      className={`w-20 px-2 py-1 text-right text-xs font-semibold border rounded outline-none focus:border-accent-500 bg-white dark:bg-ink-900 placeholder:text-ink-500 dark:placeholder:text-ink-400 placeholder:font-normal ${
        value > 0 ? 'border-negative-300 dark:border-negative-800 text-negative-700 dark:text-negative-400'
        : value < 0 ? 'border-positive-300 dark:border-positive-800 text-positive-700 dark:text-positive-400'
        : 'border-ink-200 dark:border-ink-700 text-ink-700 dark:text-ink-300'
      }`}
    />
  );
}

const DAY = 24 * 60 * 60 * 1000;
const PROJECT_COSTS_GROUP = 'Project expenses';

/**
 * A project's costs that aren't in the fixed operational burn, as outflow expenses by month:
 * consultants (direct costs of type consultant, and hours of people in external team categories)
 * at the end of their phase; trips, renderings and other direct costs spread over the months the
 * phase runs, in proportion to its days in each month. Phases run back to back from the start date.
 */
function buildProjectCostPills(
  proj: Project,
  phases: Phase[],
  costs: ProjectCost[],
  allocations: Allocation[],
  members: TeamMember[],
  externalCategoryIds: Set<string>,
): Record<string, ForecastOutflowPill[]> {
  const pills: Record<string, ForecastOutflowPill[]> = {};
  const add = (month: string, amount: number, description: string, sourceKey: string) => {
    const a = Math.round(amount);
    if (a <= 0) return;
    (pills[month] = pills[month] || []).push({ id: `opill_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`, amount: a, description, sourceKey, autoMonth: month });
  };
  const sorted = [...phases].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  let start = proj.startDate || Date.now();
  for (const ph of sorted) {
    const end = start + (ph.durationWeeks || 0) * 7 * DAY;
    const endMonth = monthKeyFromDate(Math.max(start, end - 1)); // a phase ending on the 1st belongs to the month before
    // Months the phase touches, with its days in each
    const spans: { month: string; days: number }[] = [];
    for (let t = start; t < end; ) {
      const d = new Date(t);
      const next = Math.min(end, new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime());
      spans.push({ month: monthKeyFromDate(t), days: next - t });
      t = next;
    }
    const totalDays = spans.reduce((sum, x) => sum + x.days, 0);

    for (const c of costs.filter(x => x.phaseId === ph.id)) {
      const total = (c.quantity || 0) * (c.unitCost || 0);
      const label = `${c.name} · ${ph.name}`;
      if (c.type === 'consultant' || spans.length <= 1 || totalDays <= 0) { add(endMonth, total, label, `cost:${c.id}`); continue; }
      // Spread, keeping the rounded parts adding up to the total
      let placed = 0;
      spans.forEach((x, i) => {
        const part = i === spans.length - 1 ? Math.round(total) - placed : Math.round(total * x.days / totalDays);
        placed += part;
        add(x.month, part, `${label} (${i + 1}/${spans.length})`, `cost:${c.id}:${i + 1}/${spans.length}`);
      });
    }

    for (const a of allocations.filter(x => x.phaseId === ph.id)) {
      const m = members.find(x => x.id === a.memberId);
      if (!m?.category || !externalCategoryIds.has(m.category)) continue;
      add(endMonth, (a.hours || 0) * getAllocationRate(a, m), `${m.name} · ${ph.name}`, `alloc:${a.id}`);
    }
    start = end;
  }
  return pills;
}

/**
 * Brings a project expenses line up to date with the fee proposal: amounts and names follow the
 * proposal, new costs are added and removed ones dropped, but an expense moved to another month stays
 * there. Expenses added by hand (no source) are kept. Older lines are matched by description.
 */
function mergeProjectPills(existing: Record<string, ForecastOutflowPill[]>, generated: Record<string, ForecastOutflowPill[]>, dismissed: string[] = []) {
  const gone = new Set(dismissed);
  const flat = (rec: Record<string, ForecastOutflowPill[]>) => Object.entries(rec || {}).flatMap(([month, list]) => (list || []).map(p => ({ month, p })));
  const old = flat(existing);
  const used = new Set<string>();
  const out: Record<string, ForecastOutflowPill[]> = {};
  const put = (m: string, p: ForecastOutflowPill) => { (out[m] = out[m] || []).push(p); };
  const legacy = old.every(o => !o.p.sourceKey);
  flat(generated).forEach(({ month, p }) => {
    if (p.sourceKey && gone.has(p.sourceKey)) return; // deleted by hand: stays deleted
    const match = old.find(o => !used.has(o.p.id) && o.p.sourceKey === p.sourceKey)
      || (legacy ? old.find(o => !used.has(o.p.id) && !o.p.sourceKey && o.p.description === p.description) : undefined);
    if (!match) { put(month, p); return; }
    used.add(match.p.id);
    // Moved by hand: it was placed somewhere other than where it was generated
    const moved = match.p.autoMonth ? match.month !== match.p.autoMonth : match.month !== month;
    // Changed by hand: keeps its amount and text; otherwise follows the proposal
    put(moved ? match.month : month, match.p.locked ? { ...match.p, sourceKey: p.sourceKey, autoMonth: month } : { ...match.p, amount: p.amount, description: p.description, sourceKey: p.sourceKey, autoMonth: month });
  });
  // Hand-added (or older, unmatched) expenses stay; generated ones whose cost is gone are dropped
  old.forEach(o => { if (!used.has(o.p.id) && !o.p.sourceKey) put(o.month, o.p); });
  return out;
}

const pillSignature = (pills: Record<string, ForecastOutflowPill[]> | undefined) => {
  const counts: Record<string, number> = {};
  Object.entries(pills || {}).forEach(([m, list]) => (list || []).forEach(p => {
    const k = `${m}|${Math.round(p.amount)}|${p.description || ''}`;
    counts[k] = (counts[k] || 0) + 1;
  }));
  return counts;
};
const signatureDiff = (a: Record<string, number>, b: Record<string, number>) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].reduce((sum, k) => sum + Math.abs((a[k] || 0) - (b[k] || 0)), 0);

function getCurrentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function FinancialForecastView() {
  const { formatCurrency, currencyCode } = useAppSettings();
  const { user, dbUser, loading: authLoading } = useAuth();
  const router = useRouter();
  // Bank balance, debts and commissions are company finances: admins only (same as Overheads).
  const isAdmin = dbUser?.role === 'admin' || isSuperadminEmail(user?.email);
  const fmt = (val: number) => formatCurrency(Math.round(val), 0, 0);
  // Expense chips show cents when the amount has them
  const fmtExact = (val: number) => (Math.round(val * 100) % 100 === 0 ? fmt(val) : formatCurrency(Math.round(val * 100) / 100, 2, 2));

  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  // Version of the saved forecast this page is working from; saving refuses if it has changed since
  const savedVersion = useRef<number | null>(null);
  const [conflict, setConflict] = useState(false);
  // Several editors: the last version agreed with the database (to merge someone else's save line by line)
  const baseRef = useRef<MergeableProfile | null>(null);
  const [saveTick, setSaveTick] = useState(0);
  // True from the first unsaved change until the write lands; used to warn before leaving
  const savePending = useRef(false);
  const [profile, setProfile] = useState<ForecastProfile | null>(null);

  // Global settings
  const [startMonthKey, setStartMonthKey] = useState<string>(getCurrentMonthKey());
  // The opening bank balance is the cash at the start of this month. It stays put when you
  // scroll the window, so closing cash for any month always runs from the same starting point.
  const [openingMonthKey, setOpeningMonthKey] = useState<string>(getCurrentMonthKey());
  const [visibleMonthsCount, setVisibleMonthsCount] = useState<number>(DEFAULT_SETTINGS.visibleMonthsCount);
  const [startingBankBalance, setStartingBankBalance] = useState<number>(DEFAULT_SETTINGS.startingBankBalance);
  const [possibleConversion, setPossibleConversion] = useState<number>(DEFAULT_SETTINGS.possibleConversion);
  const [invoicingConversion, setInvoicingConversion] = useState<number>(DEFAULT_SETTINGS.invoicingConversion);

  // Monthly running costs from the rest of the app, for the line linked to Overheads:
  // all team salaries (Team resources, monthly) + active overhead items (Overheads, yearly / 12).
  // Overheads' "non-billable time" isn't added, since full salaries are already counted.
  const [runningCosts, setRunningCosts] = useState({ salaries: 0, overheads: 0, total: 0 });
  // Running costs month by month: overheads when they are actually paid (Overheads → payment
  // timing), the company card's bill and repeating payments from the Payments page
  const [overheadsData, setOverheadsData] = useState<OverheadsProfile | null>(null);
  const [paymentsData, setPaymentsData] = useState<Pick<ForecastProfile, 'payments' | 'paymentsSetup'> | null>(null);
  const [teamData, setTeamData] = useState<{ members: TeamMember[]; categories: TeamCategory[] }>({ members: [], categories: [] });
  // As the Payments page has the month: amounts changed there, payments moved to later months,
  // the card statement and repeating payments; untouched months use the calculated figures
  const runningFor = useMemo(() => {
    const cache = new Map<string, ReturnType<typeof runningForMonth>>();
    return (m: string) => {
      if (!cache.has(m)) cache.set(m, runningForMonth({ month: m, currentMonth: getCurrentMonthKey(), members: teamData.members, categories: teamData.categories, overheads: overheadsData, forecast: paymentsData as ForecastProfile | null }));
      return cache.get(m)!;
    };
  }, [teamData, overheadsData, paymentsData]);

  // Rows and Outflows
  const [rows, setRows] = useState<ForecastRow[]>([]);
  const [outflows, setOutflows] = useState<ForecastOutflowItem[]>([]);
  // Custom groups (shared, saved with the forecast) and groups switched off for a what-if
  // (this page only, never saved, so it can't change what partners see)
  const [groups, setGroups] = useState<ForecastGroup[]>([]);
  const [disabledGroups, setDisabledGroups] = useState<Set<string>>(new Set());
  const [manageGroupsOpen, setManageGroupsOpen] = useState(false);
  const groupById = useMemo(() => Object.fromEntries(groups.map(g => [g.id, g])) as Record<string, ForecastGroup>, [groups]);
  const isOff = (groupId?: string) => !!groupId && !!groupById[groupId] && disabledGroups.has(groupId);
  const toggleGroupEnabled = (groupId: string) => setDisabledGroups(prev => {
    const next = new Set(prev);
    if (next.has(groupId)) next.delete(groupId); else next.add(groupId);
    return next;
  });
  // Lines that count in the totals
  const activeRows = useMemo(() => rows.filter(r => !isOff(r.groupId)), [rows, groupById, disabledGroups]); // eslint-disable-line react-hooks/exhaustive-deps
  const activeOutflows = useMemo(() => outflows.filter(o => o.type === 'burn' || !isOff(o.groupId)), [outflows, groupById, disabledGroups]); // eslint-disable-line react-hooks/exhaustive-deps
  // Editing the group list also drops references to deleted groups
  const handleGroupsChange = (next: ForecastGroup[]) => {
    const ids = new Set(next.map(g => g.id));
    setGroups(next);
    setRows(prev => prev.some(r => r.groupId && !ids.has(r.groupId)) ? prev.map(r => (r.groupId && !ids.has(r.groupId) ? { ...r, groupId: undefined } : r)) : prev);
    setOutflows(prev => prev.some(o => o.groupId && !ids.has(o.groupId)) ? prev.map(o => (o.groupId && !ids.has(o.groupId) ? { ...o, groupId: undefined } : o)) : prev);
    setDisabledGroups(prev => new Set([...prev].filter(id => ids.has(id))));
  };

  // Modals state
  const [pillModalOpen, setPillModalOpen] = useState(false);
  const [activeCellLocation, setActiveCellLocation] = useState<{ rowId: string; monthKey: string; stage: ForecastStage } | null>(null);
  const [editingPill, setEditingPill] = useState<ForecastPill | null>(null);
  // Deleting an invoice that has a Possible / Collections copy asks what to do with the copy
  const [deleteInvoicePlan, setDeleteInvoicePlan] = useState<{ rowId: string; month: string; pillId: string; linked: { month: string; stage: ForecastStage } } | null>(null);
  const [linkReviewOpen, setLinkReviewOpen] = useState(false);
  const [linkBannerHidden, setLinkBannerHidden] = useState(false);
  // What is being dragged, so drop targets can refuse moves that aren't allowed
  const dragRef = useRef<{ fromRowId: string; fromStage: ForecastStage } | null>(null);

  const [addRowModalOpen, setAddRowModalOpen] = useState(false);
  const [addRowGroupId, setAddRowGroupId] = useState<string | undefined>(undefined);
  const openAddRow = (groupId?: string) => { setAddRowGroupId(groupId); setAddRowModalOpen(true); };
  const [editingRow, setEditingRow] = useState<ForecastRow | null>(null);
  // Reset row: the rebuilt amounts are worked out first, and a confirmation is shown only when they differ
  const [resetPlan, setResetPlan] = useState<{ row: ForecastRow; cells: ForecastRow['cells']; changed: number; costLine?: { line: ForecastOutflowItem | null; pills: Record<string, ForecastOutflowPill[]>; changed: number } } | null>(null);
  const [resetCheckingId, setResetCheckingId] = useState<string | null>(null);
  // Current proposed fee for each project, to compare with what the linked row adds up to
  const [proposalFees, setProposalFees] = useState<Record<string, number>>({});
  // Each project's default commission split (Project settings), for new entries of its row
  const [projectShares, setProjectShares] = useState<Record<string, CommissionShare[]>>({});
  const loadProposalFees = async () => {
    try {
      const [projs, allPhases, allCosts, allocs, mems, cats] = await Promise.all([
        getProjects(), getPhases(), getProjectCosts(), getAllocations(), getTeamMembers(), getCategories(),
      ]);
      const fees: Record<string, number> = {};
      projs.forEach(p => {
        if (!p.id) return;
        const { totalFee } = computeProjectFinancials(
          p, allPhases.filter(ph => ph.projectId === p.id), allocs, allCosts, mems, // costs are matched to phases inside
        );
        fees[p.id] = Math.round(totalFee);
      });
      setProposalFees(fees);
      // Project expenses lines follow their fee proposal (costs added or changed since), keeping moved expenses
      const externalIds = new Set(cats.filter(c => c.type === 'external').map(c => c.id!));
      setOutflows(prev => {
        let changed = false;
        const next = prev.map(line => {
          if (line.type !== 'project' || !line.projectId) return line;
          const proj = projs.find(p => p.id === line.projectId);
          if (!proj) return line;
          const generated = buildProjectCostPills(proj, allPhases.filter(ph => ph.projectId === proj.id), allCosts.filter(c => c.projectId === proj.id), allocs, mems, externalIds);
          const merged = mergeProjectPills(line.monthlyPills || {}, generated, line.dismissed);
          const strip = (r: Record<string, ForecastOutflowPill[]>) => JSON.stringify(Object.keys(r).sort().map(m => [m, r[m].map(p => [p.amount, p.description, p.sourceKey]).sort()]));
          if (strip(merged) === strip(line.monthlyPills || {}) && JSON.stringify(merged) === JSON.stringify(line.monthlyPills || {})) return line;
          changed = true;
          return { ...line, monthlyPills: merged };
        });
        return changed ? next : prev;
      });
      setProjectShares(Object.fromEntries(projs.filter(p => p.id && p.commissionDefaults?.length).map(p => [p.id!, p.commissionDefaults!])));
    } catch (err) {
      console.error('Failed to load proposal fees', err);
    }
  };
  const [confirmSyncOpen, setConfirmSyncOpen] = useState(false);
  const [deleteRowTarget, setDeleteRowTarget] = useState<string | null>(null);

  // Debounced auto-save timer. skipNextSave swallows the state change caused by loading,
  // so simply opening the page never writes anything.
  const skipNextSave = useRef(true);
  const autoSaveTimeout = useRef<NodeJS.Timeout | null>(null);

  // Load the company's saved forecast (a company without one starts empty)
  useEffect(() => {
    if (authLoading) return;
    if (!isAdmin) {
      router.replace('/overview');
      return;
    }
    async function loadData() {
      setLoading(true);
      try {
        const [existingProfile, members, overheadsProfile, teamCategories] = await Promise.all([
          getForecastProfile(), getTeamMembers(), getOverheadsProfile(), getCategories(),
        ]);
        // Only the internal team is a fixed monthly cost. Members in an external category
        // (consultants, partner studios) are left out. No category counts as internal.
        const externalCategoryIds = new Set(teamCategories.filter(c => c.type === 'external').map(c => c.id));
        const internalMembers = members.filter(m => !m.category || !externalCategoryIds.has(m.category));
        const salaries = Math.round(internalMembers.reduce((sum, m) => sum + (m.salary || 0), 0));
        const overheadItems = Math.round((overheadsProfile?.categories || [])
          .flatMap(c => c.items || [])
          .filter(i => i.isActive !== false)
          .reduce((sum, i) => sum + (i.yearlyCost || 0), 0) / 12);
        setRunningCosts({ salaries, overheads: overheadItems, total: salaries + overheadItems });
        setOverheadsData(overheadsProfile);
        setTeamData({ members, categories: teamCategories });
        setPaymentsData(existingProfile ? { payments: existingProfile.payments, paymentsSetup: existingProfile.paymentsSetup } : null);
        if (existingProfile) {
          savedVersion.current = existingProfile.updatedAt ?? null;
          baseRef.current = pickMergeable(existingProfile);
          setProfile(existingProfile);
          setStartMonthKey(existingProfile.startMonthKey || getCurrentMonthKey());
          setOpeningMonthKey(existingProfile.openingMonthKey || existingProfile.startMonthKey || getCurrentMonthKey());
          setVisibleMonthsCount(existingProfile.visibleMonthsCount || DEFAULT_SETTINGS.visibleMonthsCount);
          setStartingBankBalance(Math.round(existingProfile.startingBankBalance ?? DEFAULT_SETTINGS.startingBankBalance));
          setPossibleConversion(existingProfile.possibleConversionPercent ?? DEFAULT_SETTINGS.possibleConversion);
          setInvoicingConversion(existingProfile.invoicingConversionPercent ?? DEFAULT_SETTINGS.invoicingConversion);
          setRows(existingProfile.rows || []);
          setOutflows((existingProfile.outflows || []).map(migrateOutflow));
          setGroups(existingProfile.groups || []);
        } else {
          // New forecast: start with a running-costs line linked to Team resources + Overheads.
          setOutflows([{
            id: 'burn_base',
            name: 'Running costs (salaries + overheads)',
            type: 'burn',
            linkedToOverheads: true,
            monthlyAmounts: {},
          }]);
        }
      } catch (err) {
        console.error("Error loading forecast data", err);
      } finally {
        skipNextSave.current = true;
        setLoading(false);
      }
    }

    loadData();
  }, [authLoading, isAdmin, router]);

  useEffect(() => {
    if (!loading && isAdmin) loadProposalFees();
  }, [loading, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced auto-save whenever rows, outflows, or settings change
  useEffect(() => {
    if (loading) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }

    if (autoSaveTimeout.current) clearTimeout(autoSaveTimeout.current);
    if (conflict) return; // changed elsewhere: don't overwrite it, the banner asks for a reload
    savePending.current = true;

    autoSaveTimeout.current = setTimeout(async () => {
      setIsSaving(true);
      const payload = {
        startMonthKey,
        openingMonthKey,
        visibleMonthsCount,
        startingBankBalance: Math.round(startingBankBalance),
        possibleConversionPercent: Math.round(possibleConversion),
        invoicingConversionPercent: Math.round(invoicingConversion),
        rows,
        outflows,
        groups
      };
      try {
        savedVersion.current = await updateForecastProfile(payload, savedVersion.current);
        baseRef.current = pickMergeable(payload);
        savePending.current = false;
        setSaveError(false);
      } catch (e) {
        if (e instanceof ForecastConflictError) {
          // Someone else saved meanwhile: merge their version with this one and save again
          savePending.current = false;
          try {
            const remote = await getForecastProfile();
            if (remote) absorbRemoteRef.current(remote); else setConflict(true);
          } catch { setConflict(true); }
          return;
        }
        console.error("Failed to auto-save forecast", e);
        setSaveError(true);
      } finally {
        setIsSaving(false);
      }
    }, 1000);

    return () => {
      if (autoSaveTimeout.current) clearTimeout(autoSaveTimeout.current);
    };
  }, [loading, conflict, saveTick, startMonthKey, openingMonthKey, visibleMonthsCount, startingBankBalance, possibleConversion, invoicingConversion, rows, outflows, groups]);

  // Someone else's save (another admin, or the AI connection): merged in line by line, live
  const localRef = useRef<MergeableProfile | null>(null);
  localRef.current = loading ? null : pickMergeable({
    startMonthKey, openingMonthKey, visibleMonthsCount, startingBankBalance: Math.round(startingBankBalance),
    possibleConversionPercent: Math.round(possibleConversion), invoicingConversionPercent: Math.round(invoicingConversion),
    rows, outflows, groups,
  });
  const absorbRemoteRef = useRef<(remote: ForecastProfile) => void>(() => {});
  absorbRemoteRef.current = (remote: ForecastProfile) => {
    if (!localRef.current || !baseRef.current) return;
    if ((remote.updatedAt ?? null) === savedVersion.current) return; // our own save
    const remoteM = pickMergeable({ ...remote, outflows: (remote.outflows || []).map(migrateOutflow) });
    const { merged, clashes } = mergeForecast(baseRef.current, localRef.current, remoteM);
    savedVersion.current = remote.updatedAt ?? null;
    baseRef.current = pickMergeable(remote);
    const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    const changesLocal = !eq(merged, localRef.current);
    const needsSave = !eq(merged, remoteM);
    if (changesLocal) {
      if (!needsSave) skipNextSave.current = true;
      if (merged.startMonthKey) setStartMonthKey(merged.startMonthKey);
      if (merged.openingMonthKey) setOpeningMonthKey(merged.openingMonthKey);
      if (merged.visibleMonthsCount) setVisibleMonthsCount(merged.visibleMonthsCount);
      if (merged.startingBankBalance !== undefined) setStartingBankBalance(merged.startingBankBalance);
      if (merged.possibleConversionPercent !== undefined) setPossibleConversion(merged.possibleConversionPercent);
      if (merged.invoicingConversionPercent !== undefined) setInvoicingConversion(merged.invoicingConversionPercent);
      setRows(merged.rows);
      setOutflows(merged.outflows);
      setGroups(merged.groups || []);
      setSyncMessage(clashes.length
        ? `Someone else changed ${clashes.slice(0, 3).join(', ')}${clashes.length > 3 ? '…' : ''} at the same time as you. Your version of ${clashes.length === 1 ? 'that line' : 'those lines'} was kept; their other changes are in.`
        : 'Updated with changes someone else just saved.');
    } else if (needsSave) {
      setSaveTick(t => t + 1);
    }
  };
  useEffect(() => {
    if (loading || !isAdmin) return;
    return subscribeForecastProfile(p => {
      if (!p) return;
      setPaymentsData({ payments: p.payments, paymentsSetup: p.paymentsSetup });
      absorbRemoteRef.current(p);
    });
  }, [loading, isAdmin]);

  // Warn before reloading or closing the tab while a change hasn't been saved yet
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!savePending.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  // Generate list of displayed month keys
  const monthKeys = useMemo(() => {
    const list: string[] = [];
    for (let i = 0; i < visibleMonthsCount; i++) {
      list.push(addMonths(startMonthKey, i));
    }
    return list;
  }, [startMonthKey, visibleMonthsCount]);

  // Dynamic Referral Commissions Map: { [referralName]: { [monthKey]: calculatedAmount } }
  const dynamicReferrals = useMemo(() => {
    type CommissionEntry = { rowId: string; rowName: string; pillId: string; label: string; cut: number; paid: boolean };
    const map: Record<string, { total: number; monthly: Record<string, number>; entries: Record<string, CommissionEntry[]> }> = {};

    activeRows.forEach(row => {
      Object.entries(row.cells).forEach(([mKey, monthCell]) => {
        // Referral commissions apply to collections: one expense per collection and person
        (monthCell.collections || []).forEach(pill => {
          pillShares(pill).forEach(({ name, percent }) => {
            const cut = Math.round(pill.amount * (percent / 100));
            if (!map[name]) map[name] = { total: 0, monthly: {}, entries: {} };
            map[name].monthly[mKey] = (map[name].monthly[mKey] || 0) + cut;
            map[name].total += cut;
            (map[name].entries[mKey] = map[name].entries[mKey] || []).push({
              rowId: row.id, rowName: row.name, pillId: pill.id, label: pill.label, cut, paid: !!pill.commissionPaid?.includes(name),
            });
          });
        });
      });
    });

    return map;
  }, [activeRows]);

  const referralNames = useMemo(() => Object.keys(dynamicReferrals).sort(), [dynamicReferrals]);

  // Milestones of one fee proposal as forecast cells: one pill per payment milestone, amount =
  // milestone % x the project's real total fee. Timing (from the project start date + phase durations):
  // - milestones tied to a phase are spread evenly across it: with n on one phase, the k-th lands
  //   k/n of the way through (one milestone = phase end; two = halfway and end);
  // - milestones with no phase follow the schedule order: before any phased milestone = project
  //   start (e.g. mobilisation); after the last one = project end (e.g. final approval); in between =
  //   with the phased milestone just before it.
  // Active projects go to Invoiced, Proposed ones to Possible. Returns null if the project has
  // no fee or payment schedule yet.
  const buildProjectCells = async (
    proj: Project,
    members: TeamMember[],
    allocations: Allocation[]
  ): Promise<ForecastRow['cells'] | null> => {
    const [phases, costs, payments] = await Promise.all([getPhases(proj.id!), getProjectCosts(proj.id!), getPayments(proj.id!)]);
    // Pass every allocation: computeProjectFinancials keeps those on this project's phases, exactly as the
    // fee proposal does. Filtering by allocation.projectId first dropped allocations whose projectId is
    // missing or stale (e.g. copied from a template), so forecast amounts came out lower than the proposal.
    const { totalFee } = computeProjectFinancials(proj, phases, allocations, costs, members);
    if (totalFee <= 0 || payments.length === 0) return null;

    const sortedPhases = [...phases].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const phaseStartWeeks: Record<string, number> = {};
    const phaseDurWeeks: Record<string, number> = {};
    let weeks = 0;
    sortedPhases.forEach(ph => {
      phaseStartWeeks[ph.id!] = weeks;
      phaseDurWeeks[ph.id!] = ph.durationWeeks || 0;
      weeks += ph.durationWeeks || 0;
    });
    const totalWeeks = weeks;
    const projectStart = proj.startDate || Date.now();
    const WEEK = 7 * 24 * 60 * 60 * 1000;
    // Proposals bring in their invoices only; you then copy each one to Collections or Possible
    const stage: ForecastStage = 'invoicing';

    const ordered = [...payments].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const isPhased = (p: Payment) => !!p.phaseId && phaseStartWeeks[p.phaseId] !== undefined;
    // Week offset for each milestone
    const perPhaseCount: Record<string, number> = {};
    ordered.forEach(p => { if (isPhased(p)) perPhaseCount[p.phaseId!] = (perPhaseCount[p.phaseId!] || 0) + 1; });
    const perPhaseSeen: Record<string, number> = {};
    const weekOf: number[] = ordered.map(p => {
      if (!isPhased(p)) return NaN;
      const k = (perPhaseSeen[p.phaseId!] = (perPhaseSeen[p.phaseId!] || 0) + 1);
      return phaseStartWeeks[p.phaseId!] + phaseDurWeeks[p.phaseId!] * k / perPhaseCount[p.phaseId!];
    });
    ordered.forEach((p, i) => {
      if (!Number.isNaN(weekOf[i])) return;
      const before = weekOf.slice(0, i).filter(w => !Number.isNaN(w));
      const anyAfter = ordered.slice(i + 1).some(isPhased);
      weekOf[i] = before.length === 0 ? 0 : !anyAfter ? totalWeeks : before[before.length - 1];
    });

    const cells: ForecastRow['cells'] = {};
    ordered.forEach((pmt, i) => {
      const monthKey = monthKeyFromDate(projectStart + weekOf[i] * WEEK);
      const amount = Math.round(paymentAmount(pmt, totalFee));
      if (amount <= 0) return;
      if (!cells[monthKey]) cells[monthKey] = {};
      if (!cells[monthKey][stage]) cells[monthKey][stage] = [];
      cells[monthKey][stage]!.push(withShares({
        id: `pill_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        amount,
        label: pmt.name || 'Milestone',
      }, proj.commissionDefaults || []));
    });
    return cells;
  };

  // Sync projects from Fee Proposals: adds a row for each Active/Proposed project not in the forecast yet.
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const handleSyncFromProjects = async () => {
    setLoading(true);
    try {
      const [allProjects, members, allocations, teamCategories] = await Promise.all([getProjects(), getTeamMembers(), getAllocations(), getCategories()]);
      const candidates = allProjects.filter(p => !p.isTemplate && (p.status === 'Active' || p.status === 'Proposed'));
      const externalIds = new Set(teamCategories.filter(c => c.type === 'external').map(c => c.id!));

      const newRows: ForecastRow[] = [...rows];
      let added = 0;
      const skippedNoFee: string[] = [];

      for (const proj of candidates) {
        const existing = newRows.find(r => r.projectId === proj.id || r.name.toLowerCase() === proj.name.toLowerCase());
        if (existing) continue;
        const cells = await buildProjectCells(proj, members, allocations);
        if (!cells) {
          skippedNoFee.push(proj.name);
          continue;
        }
        newRows.push({
          id: `row_proj_${proj.id}`,
          name: proj.name,
          type: 'project',
          projectId: proj.id,
          notes: proj.status || undefined,
          cells,
        });
        added++;
      }

      // Costs of Active projects that aren't in the fixed burn: one outflow line per project, in the Project costs group
      const newLines: ForecastOutflowItem[] = [];
      let group = groups.find(g => g.name.toLowerCase() === PROJECT_COSTS_GROUP.toLowerCase());
      for (const proj of candidates.filter(p => p.status === 'Active')) {
        if (outflows.some(o => o.projectId === proj.id)) continue;
        const [phases, costs] = await Promise.all([getPhases(proj.id!), getProjectCosts(proj.id!)]);
        const monthlyPills = buildProjectCostPills(proj, phases, costs, allocations, members, externalIds);
        if (!Object.keys(monthlyPills).length) continue;
        if (!group) group = { id: newGroupId(), name: PROJECT_COSTS_GROUP, color: nextGroupColor(groups) };
        newLines.push({ id: `out_proj_${proj.id}`, name: `Project expenses – ${proj.name}`, type: 'project', projectId: proj.id, monthlyAmounts: {}, monthlyPills, groupId: group.id });
      }
      if (group && !groups.some(g => g.id === group!.id)) setGroups(prev => [...prev, group!]);
      if (newLines.length) setOutflows(prev => [...prev, ...newLines]);

      setRows(newRows);
      setConfirmSyncOpen(false);
      setSyncMessage(
        `Added ${added} project${added === 1 ? '' : 's'}` + (newLines.length ? ` and ${newLines.length} project expenses line${newLines.length === 1 ? '' : 's'}` : '') + '.' +
        (skippedNoFee.length ? ` Skipped ${skippedNoFee.length} with no fee or payment schedule yet: ${skippedNoFee.join(', ')}.` : '')
      );
    } catch (e) {
      console.error(e);
      setSyncMessage('Sync failed. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  // Reset one row: a project row is rebuilt from its fee proposal; any other row has its amounts cleared.
  // Amounts are compared by month, stage, amount and label (ids ignored), counting differences both ways.
  const cellSignatures = (cells: ForecastRow['cells'], stages: ForecastStage[] = ['possible', 'invoicing', 'collections']) => {
    const counts: Record<string, number> = {};
    Object.entries(cells || {}).forEach(([m, cell]) => {
      stages.forEach(st => {
        (cell?.[st] || []).forEach(p => {
          const key = `${m}|${st}|${Math.round(p.amount)}|${p.label || ''}|${sharesLabel(pillShares(p))}|${p.invoiceNumber || ''}|${p.notes || ''}`;
          counts[key] = (counts[key] || 0) + 1;
        });
      });
    });
    return counts;
  };
  const requestResetRow = async (targetRow: ForecastRow) => {
    setResetCheckingId(targetRow.id);
    try {
      let cells: ForecastRow['cells'] = {};
      let costLine: { line: ForecastOutflowItem | null; pills: Record<string, ForecastOutflowPill[]>; changed: number } | undefined;
      if (targetRow.projectId) {
        const [allProjects, members, allocations, teamCategories] = await Promise.all([getProjects(), getTeamMembers(), getAllocations(), getCategories()]);
        const proj = allProjects.find(p => p.id === targetRow.projectId);
        cells = (proj && await buildProjectCells(proj, members, allocations)) || {};
        // The project's costs line is rebuilt with it (created if the project is Active and has costs)
        const line = outflows.find(o => o.projectId === targetRow.projectId) || null;
        if (proj && (line || proj.status === 'Active')) {
          const [phases, costs] = await Promise.all([getPhases(proj.id!), getProjectCosts(proj.id!)]);
          const externalIds = new Set(teamCategories.filter(c => c.type === 'external').map(c => c.id!));
          const pills = buildProjectCostPills(proj, phases, costs, allocations, members, externalIds);
          const diff = signatureDiff(pillSignature(line?.monthlyPills), pillSignature(pills));
          if (diff > 0) costLine = { line, pills, changed: diff };
        }
      }
      // Project rows: only invoices are rebuilt; Possible / Collections (and paid marks) stay
      const stagesCompared: ForecastStage[] = targetRow.projectId ? ['invoicing'] : ['possible', 'invoicing', 'collections'];
      const cur = cellSignatures(targetRow.cells, stagesCompared);
      const next = cellSignatures(cells, stagesCompared);
      const changed = [...new Set([...Object.keys(cur), ...Object.keys(next)])]
        .reduce((sum, k) => sum + Math.abs((cur[k] || 0) - (next[k] || 0)), 0);
      if (changed === 0 && costLine && !costLine.line) {
        // Nothing hand-edited would be lost: just add the missing costs line
        applyCostLine(targetRow, costLine.pills, null);
        setSyncMessage(`Added the project expenses line for "${targetRow.name}".`);
        return;
      }
      if (changed === 0 && !costLine) {
        setSyncMessage(targetRow.projectId
          ? `"${targetRow.name}" already matches its fee proposal. Nothing to reset.`
          : `"${targetRow.name}" has no amounts to clear.`);
        return;
      }
      setResetPlan({ row: targetRow, cells, changed, costLine });
    } catch (err) {
      console.error("Failed to prepare row reset", err);
      setSyncMessage('Could not load the fee proposal for this row. Check your connection and try again.');
    } finally {
      setResetCheckingId(null);
    }
  };
  // A rebuilt project row keeps its Possible / Collections entries. New invoices take the id of the old
  // invoice with the same label (and amount, if possible), so links survive; others lose their link.
  const keepCollections = (row: ForecastRow, rebuilt: ForecastRow['cells']): ForecastRow['cells'] => {
    const oldInvoices: { id: string; label: string; amount: number }[] = [];
    Object.values(row.cells || {}).forEach(c => (c?.invoicing || []).forEach(p => oldInvoices.push({ id: p.id, label: (p.label || '').trim().toLowerCase(), amount: p.amount })));
    const taken = new Set<string>();
    const out: ForecastRow['cells'] = {};
    Object.entries(rebuilt).forEach(([m, cell]) => {
      out[m] = { ...cell, invoicing: (cell.invoicing || []).map(p => {
        const label = (p.label || '').trim().toLowerCase();
        const match = oldInvoices.find(o => !taken.has(o.id) && o.label === label && Math.abs(o.amount - p.amount) < 1)
          || oldInvoices.find(o => !taken.has(o.id) && o.label === label);
        if (!match) return p;
        taken.add(match.id);
        return { ...p, id: match.id };
      }) };
    });
    Object.entries(row.cells || {}).forEach(([m, cell]) => {
      LINKABLE.forEach(st => {
        const list = (cell?.[st] || []).map(p => (p.invoiceId && !taken.has(p.invoiceId) ? { ...p, invoiceId: undefined } : p));
        if (list.length) out[m] = { ...(out[m] || {}), [st]: list };
      });
    });
    return out;
  };
  const applyCostLine = (row: ForecastRow, pills: Record<string, ForecastOutflowPill[]>, line: ForecastOutflowItem | null) => {
    if (line) {
      setOutflows(prev => prev.map(o => (o.id === line.id ? { ...o, monthlyPills: pills, dismissed: undefined } : o))); // a reset brings back deleted expenses too
      return;
    }
    if (!Object.keys(pills).length) return;
    let group = groups.find(g => g.name.toLowerCase() === PROJECT_COSTS_GROUP.toLowerCase());
    if (!group) { group = { id: newGroupId(), name: PROJECT_COSTS_GROUP, color: nextGroupColor(groups) }; const g = group; setGroups(prev => [...prev, g]); }
    const g = group;
    setOutflows(prev => [...prev, { id: `out_proj_${row.projectId}`, name: `Project expenses – ${row.name}`, type: 'project', projectId: row.projectId, monthlyAmounts: {}, monthlyPills: pills, groupId: g.id }]);
  };
  const applyResetPlan = () => {
    if (!resetPlan) return;
    const { row, cells, costLine } = resetPlan;
    setRows(prev => prev.map(r => (r.id === row.id ? { ...r, cells: row.projectId ? keepCollections(r, cells) : cells } : r)));
    if (costLine) applyCostLine(row, costLine.pills, costLine.line);
    setResetPlan(null);
  };

  // Add / Edit pill
  const handleSavePill = (savedPill: ForecastPill, targetStage: ForecastStage) => {
    if (!activeCellLocation) return;
    const { rowId, monthKey, stage: originStage } = activeCellLocation;
    if (targetStage !== 'collections' && savedPill.paid) savedPill = { ...savedPill, paid: undefined };

    setRows(prevRows => prevRows.map(row => {
      if (row.id !== rowId) return row;

      const cells = { ...row.cells };
      if (!cells[monthKey]) cells[monthKey] = {};

      // If updating existing pill and stage changed, remove from old stage
      if (originStage !== targetStage && cells[monthKey][originStage]) {
        cells[monthKey][originStage] = cells[monthKey][originStage]!.filter(p => p.id !== savedPill.id);
      }

      const targetList = cells[monthKey][targetStage] ? [...cells[monthKey][targetStage]!] : [];
      const existingIdx = targetList.findIndex(p => p.id === savedPill.id);
      if (existingIdx >= 0) {
        targetList[existingIdx] = savedPill;
      } else {
        targetList.push(savedPill);
      }
      cells[monthKey][targetStage] = targetList;

      return { ...row, cells };
    }));
  };

  // Delete pill
  const handleDeletePill = (pillId: string) => {
    if (!activeCellLocation) return;
    const { rowId, monthKey, stage } = activeCellLocation;
    if (stage === 'invoicing') {
      const row = rows.find(r => r.id === rowId);
      const linked = row && linkedEntry(row, pillId);
      if (linked) {
        setDeleteInvoicePlan({ rowId, month: monthKey, pillId, linked: { month: linked.month, stage: linked.stage } });
        return;
      }
    }

    setRows(prevRows => prevRows.map(row => {
      if (row.id !== rowId) return row;
      const cells = { ...row.cells };
      if (cells[monthKey] && cells[monthKey][stage]) {
        cells[monthKey][stage] = cells[monthKey][stage]!.filter(p => p.id !== pillId);
      }
      return { ...row, cells };
    }));
  };

  // Delete an invoice, and either delete its Possible / Collections copy or keep it unlinked
  const applyDeleteInvoice = (alsoCopy: boolean) => {
    if (!deleteInvoicePlan) return;
    const { rowId, month, pillId, linked } = deleteInvoicePlan;
    setRows(prev => prev.map(row => {
      if (row.id !== rowId) return row;
      const cells = { ...row.cells };
      cells[month] = { ...cells[month], invoicing: (cells[month]?.invoicing || []).filter(p => p.id !== pillId) };
      const list = cells[linked.month]?.[linked.stage] || [];
      cells[linked.month] = {
        ...cells[linked.month],
        [linked.stage]: alsoCopy ? list.filter(p => p.invoiceId !== pillId) : list.map(p => (p.invoiceId === pillId ? { ...p, invoiceId: undefined } : p)),
      };
      return { ...row, cells };
    }));
    setDeleteInvoicePlan(null);
  };

  // Which drops are allowed: invoices move between invoice months, or are copied (linked) onto
  // Possible / Collections of the same line; Possible / Collections never become invoices.
  const dropAllowed = (fromRowId: string, fromStage: ForecastStage, toRowId: string, toStage: ForecastStage) => {
    if (fromStage === 'invoicing') return toStage === 'invoicing' || toRowId === fromRowId;
    return toStage !== 'invoicing';
  };

  // Drag & drop between stages/months
  const handleMovePill = (
    fromRowId: string, 
    toRowId: string,
    fromMonth: string, 
    fromStage: ForecastStage, 
    toMonth: string, 
    toStage: ForecastStage, 
    pill: ForecastPill,
    copy = false
  ) => {
    if (!dropAllowed(fromRowId, fromStage, toRowId, toStage)) {
      setSyncMessage(fromStage === 'invoicing'
        ? 'An invoice can only be copied to Possible or Collections in its own line.'
        : 'Possible and Collections entries can\'t be moved to Invoices. Add the invoice in the Invoices column.');
      return;
    }
    const sameSpot = fromRowId === toRowId && fromMonth === toMonth && fromStage === toStage;
    const remove = (cells: ForecastRow['cells'], m: string, st: ForecastStage, id: string) => {
      if (cells[m]?.[st]) cells[m] = { ...cells[m], [st]: cells[m][st]!.filter(p => p.id !== id) };
    };
    const add = (cells: ForecastRow['cells'], m: string, st: ForecastStage, p: ForecastPill) => {
      cells[m] = { ...(cells[m] || {}), [st]: [...(cells[m]?.[st] || []), p] };
    };

    // Invoice onto Possible / Collections: a linked copy. If the invoice already has one, that one moves here.
    if (fromStage === 'invoicing' && toStage !== 'invoicing') {
      setRows(prev => prev.map(row => {
        if (row.id !== fromRowId) return row;
        const cells = { ...row.cells };
        const existing = linkedEntry(row, pill.id);
        if (existing) {
          remove(cells, existing.month, existing.stage, existing.pill.id);
          add(cells, toMonth, toStage, { ...existing.pill, paid: toStage === 'collections' ? existing.pill.paid : undefined });
        } else {
          const copyPill = entryFromInvoice(pill);
          add(cells, toMonth, toStage, pillShares(copyPill).length || !row.projectId ? copyPill : withShares(copyPill, projectShares[row.projectId] || []));
        }
        return { ...row, cells };
      }));
      return;
    }

    if (!copy && sameSpot) return;
    // Alt+drag leaves the original in place and drops a duplicate with its own id (a copy is never linked)
    let placed: ForecastPill = copy
      ? { ...pill, id: `pill_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`, invoiceId: undefined, paid: undefined }
      : pill;
    if (toStage !== 'collections' && placed.paid) placed = { ...placed, paid: undefined };
    // A linked copy moved to another line loses its link (the invoice stays in its own line)
    if (!copy && placed.invoiceId && toRowId !== fromRowId) placed = { ...placed, invoiceId: undefined };

    setRows(prevRows => prevRows.map(row => {
      if (row.id !== fromRowId && row.id !== toRowId) return row;
      const cells = { ...row.cells };
      // Invoices copied with Alt keep no links; their originals keep theirs
      if (!copy && row.id === fromRowId) remove(cells, fromMonth, fromStage, pill.id);
      if (row.id === toRowId) add(cells, toMonth, toStage, placed);
      // Moving an invoice to another line takes its linked copy along
      if (!copy && fromStage === 'invoicing' && toRowId !== fromRowId) {
        const src = prevRows.find(r => r.id === fromRowId)!;
        const linked = linkedEntry(src, pill.id);
        if (linked) {
          if (row.id === fromRowId) remove(cells, linked.month, linked.stage, linked.pill.id);
          if (row.id === toRowId) add(cells, linked.month, linked.stage, linked.pill);
        }
      }
      return { ...row, cells };
    }));
  };

  // Project commission split onto every entry of a row
  const applyRowShares = (rowId: string, shares: CommissionShare[]) => {
    setRows(prev => prev.map(row => {
      if (row.id !== rowId) return row;
      const cells: ForecastRow['cells'] = {};
      Object.entries(row.cells).forEach(([m, cell]) => {
        const next = { ...cell };
        (['invoicing', 'possible', 'collections'] as ForecastStage[]).forEach(st => { if (next[st]) next[st] = next[st]!.map(p => withShares(p, shares)); });
        cells[m] = next;
      });
      return { ...row, cells };
    }));
  };

  // Mark a collection paid / waiting straight from the table
  const togglePaid = (rowId: string, month: string, pillId: string) => {
    setRows(prev => prev.map(row => {
      if (row.id !== rowId) return row;
      const list = row.cells[month]?.collections || [];
      return { ...row, cells: { ...row.cells, [month]: { ...row.cells[month], collections: list.map(p => (p.id === pillId ? { ...p, paid: p.paid ? undefined : true } : p)) } } };
    }));
  };

  // Link entries that look like copies of their invoices (reviewed in a dialog first)
  const linkSuggestions = useMemo(() => suggestLinks(rows), [rows]);
  const applyLinks = (picked: typeof linkSuggestions) => {
    const byEntry = new Map(picked.map(l => [l.entry.pill.id, l.invoice.pill.id]));
    setRows(prev => prev.map(row => {
      if (!picked.some(l => l.rowId === row.id)) return row;
      const cells: ForecastRow['cells'] = {};
      Object.entries(row.cells).forEach(([m, cell]) => {
        const next = { ...cell };
        LINKABLE.forEach(st => { if (next[st]) next[st] = next[st]!.map(p => (byEntry.has(p.id) ? { ...p, invoiceId: byEntry.get(p.id) } : p)); });
        cells[m] = next;
      });
      return { ...row, cells };
    }));
    setLinkReviewOpen(false);
  };

  // Outflow amount change
  // Add outflow: appends a plain line straight into the table and puts its name in edit mode.
  const [editingOutflowId, setEditingOutflowId] = useState<string | null>(null);
  const addOutflowLine = (groupId?: string) => {
    const id = `outflow_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    setOutflows(prev => [...prev, { id, name: 'New outflow', type: 'custom', monthlyAmounts: {}, groupId }]);
    setEditingOutflowId(id);
  };
  const renameOutflow = (outflowId: string, name: string) => {
    const clean = name.trim();
    if (clean) setOutflows(prev => prev.map(o => (o.id === outflowId ? { ...o, name: clean } : o)));
    setEditingOutflowId(null);
  };

  // Link or unlink a line to Team resources + Overheads. Linking replaces typed month amounts
  // with the live figure; adjustments are kept.
  const handleSetLinked = (outflowId: string, linked: boolean) => {
    setOutflows(prev => prev.map(item => {
      if (item.id !== outflowId) return item;
      if (linked) {
        const next = { ...item, linkedToOverheads: true, monthlyAmounts: {} };
        delete next.defaultMonthlyAmount;
        return next;
      }
      // Unlinking keeps today's figure as the every-month amount, so totals don't jump.
      return { ...item, linkedToOverheads: false, defaultMonthlyAmount: runningFor(getCurrentMonthKey()).total || undefined };
    }));
  };

  // +/- correction for one month (0 or empty removes it)
  const handleUpdateAdjustment = (outflowId: string, monthKey: string, amount: number) => {
    setOutflows(prev => prev.map(item => {
      if (item.id !== outflowId) return item;
      const monthlyAdjustments = { ...(item.monthlyAdjustments || {}) };
      if (!amount) delete monthlyAdjustments[monthKey];
      else monthlyAdjustments[monthKey] = Math.round(amount);
      return { ...item, monthlyAdjustments };
    }));
  };

  // Amount repeated in every month that has no amount of its own (null switches repeating off)
  const handleUpdateOutflowDefault = (outflowId: string, amount: number | null) => {
    setOutflows(prev => prev.map(item => {
      if (item.id !== outflowId) return item;
      const next = { ...item };
      if (amount === null || amount <= 0) delete next.defaultMonthlyAmount;
      else next.defaultMonthlyAmount = Math.round(amount);
      return next;
    }));
  };


  // Outflow expenses (pills): add / edit / delete, and drag between months or lines (Alt copies)
  const [outflowPillEdit, setOutflowPillEdit] = useState<{ itemId: string; month: string; pill: ForecastOutflowPill | null; isNew?: boolean } | null>(null);
  const saveOutflowPill = (itemId: string, month: string, pill: ForecastOutflowPill) => {
    setOutflows(prev => prev.map(o => {
      if (o.id !== itemId) return o;
      const list = [...(o.monthlyPills?.[month] || [])];
      const i = list.findIndex(p => p.id === pill.id);
      // A project expense changed by hand keeps the change when the proposal is refreshed
      if (i >= 0 && pill.sourceKey && (list[i].amount !== pill.amount || (list[i].description || '') !== (pill.description || ''))) pill = { ...pill, locked: true };
      if (i >= 0) list[i] = pill; else list.push(pill);
      return { ...o, monthlyPills: { ...(o.monthlyPills || {}), [month]: list } };
    }));
  };
  const deleteOutflowPill = (itemId: string, month: string, pillId: string) => {
    setOutflows(prev => prev.map(o => {
      if (o.id !== itemId) return o;
      const gone = (o.monthlyPills?.[month] || []).find(p => p.id === pillId);
      const list = (o.monthlyPills?.[month] || []).filter(p => p.id !== pillId);
      const monthlyPills = { ...(o.monthlyPills || {}) };
      if (list.length) monthlyPills[month] = list; else delete monthlyPills[month];
      // A project expense deleted by hand isn't generated again from the proposal
      const dismissed = gone?.sourceKey ? [...new Set([...(o.dismissed || []), gone.sourceKey])] : o.dismissed;
      return { ...o, monthlyPills, ...(dismissed ? { dismissed } : {}) };
    }));
  };
  // Paid / pending: expenses, repeating amounts (made into an expense of that month) and commissions
  const toggleOutflowPaid = (itemId: string, month: string, pillId: string) => {
    setOutflows(prev => prev.map(o => {
      if (o.id !== itemId) return o;
      const list = (o.monthlyPills?.[month] || []).map(p => (p.id === pillId ? { ...p, paid: p.paid ? undefined : true } : p));
      return { ...o, monthlyPills: { ...(o.monthlyPills || {}), [month]: list } };
    }));
  };
  const payRepeating = (itemId: string, month: string, amount: number) =>
    saveOutflowPill(itemId, month, { id: `opill_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`, amount, paid: true });
  const toggleCommissionPaid = (rowId: string, month: string, pillId: string, person: string) => {
    setRows(prev => prev.map(row => {
      if (row.id !== rowId || !row.cells[month]) return row;
      const list = (row.cells[month].collections || []).map(p => {
        if (p.id !== pillId) return p;
        const paid = new Set(p.commissionPaid || []);
        if (paid.has(person)) paid.delete(person); else paid.add(person);
        return { ...p, commissionPaid: paid.size ? [...paid] : undefined };
      });
      return { ...row, cells: { ...row.cells, [month]: { ...row.cells[month], collections: list } } };
    }));
  };
  const moveOutflowPill = (fromItemId: string, fromMonth: string, toItemId: string, toMonth: string, pill: ForecastOutflowPill, copy: boolean) => {
    if (!copy && fromItemId === toItemId && fromMonth === toMonth) return;
    const placed = copy ? { ...pill, id: `opill_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`, sourceKey: undefined, autoMonth: undefined } : pill;
    setOutflows(prev => prev.map(o => {
      if (o.id !== fromItemId && o.id !== toItemId) return o;
      const monthlyPills = { ...(o.monthlyPills || {}) };
      if (!copy && o.id === fromItemId) {
        const left = (monthlyPills[fromMonth] || []).filter(p => p.id !== pill.id);
        if (left.length) monthlyPills[fromMonth] = left; else delete monthlyPills[fromMonth];
      }
      if (o.id === toItemId) monthlyPills[toMonth] = [...(monthlyPills[toMonth] || []), placed];
      return { ...o, monthlyPills };
    }));
  };
  const OUTFLOW_PILL_MIME = 'application/x-forecast-outflow-pill';

  // Monthly totals. Closing cash runs from the opening balance at openingMonthKey through every
  // month up to the end of the visible window (including months scrolled out of view), so it
  // doesn't change when the window moves. Months before the opening month have no closing cash.
  const monthlyStats = useMemo(() => {
    type MonthStats = {
      possible: number;
      invoicing: number;
      collections: number;
      conservative: number;
      expected: number;
      optimistic: number;
      totalOutflows: number;
      netDelta: number;
      received: number; // collections marked paid
      waiting: number; // collections not paid yet
      outPaid: number; // expenses and commissions marked paid (running costs excluded)
      outPending: number; // the rest of them
      closingCash: number | null;
    };
    const stats: Record<string, MonthStats> = {};

    const totalsFor = (m: string): Omit<MonthStats, 'closingCash'> => {
      let mPossible = 0;
      let mInvoicing = 0;
      let mCollections = 0;
      activeRows.forEach(r => {
        const cell = r.cells[m];
        if (cell) {
          (cell.possible || []).forEach(p => mPossible += p.amount);
          (cell.invoicing || []).forEach(p => mInvoicing += p.amount);
          (cell.collections || []).forEach(p => mCollections += p.amount);
        }
      });

      // Fixed and debt outflows, plus referral commissions on this month's collections
      let mOutflows = 0;
      activeOutflows.forEach(item => { mOutflows += outflowAmount(item, m, runningFor(m).total); });
      Object.values(dynamicReferrals).forEach(refData => { mOutflows += (refData.monthly[m] || 0); });
      // Paid / pending expenses (running costs aren't tracked)
      let outPaid = 0, outPending = 0;
      activeOutflows.forEach(item => {
        if (item.type === 'burn' || isLinkedLine(item)) return;
        const pills = item.monthlyPills?.[m] || [];
        if (pills.length) pills.forEach(p => { if (p.paid) outPaid += p.amount || 0; else outPending += p.amount || 0; });
        else outPending += item.monthlyAmounts?.[m] ?? item.defaultMonthlyAmount ?? 0;
        outPending += item.monthlyAdjustments?.[m] ?? 0;
      });
      Object.values(dynamicReferrals).forEach(refData => (refData.entries[m] || []).forEach(e => { if (e.paid) outPaid += e.cut; else outPending += e.cut; }));

      const split = collectionsSplit(activeRows, m);
      // The opening bank balance already holds what was collected this month: only waiting collections add to it
      const cashIn = m === openingMonthKey ? split.waiting : mCollections;
      // ...and already holds what was paid out: only pending expenses (and running costs) come off it
      const cashOut = m === openingMonthKey ? mOutflows - outPaid : mOutflows;
      return {
        outPaid,
        outPending,
        received: split.received,
        waiting: split.waiting,
        possible: mPossible,
        invoicing: mInvoicing,
        collections: mCollections,
        conservative: mCollections,
        // Invoiced is the invoicing schedule only; cash comes from Collections (certain) and Possible (weighted)
        expected: Math.round(mCollections + (mPossible * (possibleConversion / 100))),
        optimistic: mCollections + mPossible,
        totalOutflows: mOutflows,
        // Bank cash only moves with real collections minus all outflows
        netDelta: cashIn - cashOut,
      };
    };

    const lastVisible = monthKeys[monthKeys.length - 1];
    const first = monthIndex(openingMonthKey) < monthIndex(startMonthKey) ? openingMonthKey : startMonthKey;
    const span = monthIndex(lastVisible) - monthIndex(first);
    let runningCash = startingBankBalance;
    for (let i = 0; i <= span; i++) {
      const m = addMonths(first, i);
      const t = totalsFor(m);
      let closingCash: number | null = null;
      if (monthIndex(m) >= monthIndex(openingMonthKey)) {
        runningCash += t.netDelta;
        closingCash = runningCash;
      }
      stats[m] = { ...t, closingCash };
    }

    return stats;
  }, [monthKeys, startMonthKey, openingMonthKey, activeRows, activeOutflows, dynamicReferrals, startingBankBalance, possibleConversion, invoicingConversion, runningFor]);

  // Left column: frozen while scrolling sideways. The notes column can be hidden (remembered per browser).
  const [showNotes, setShowNotes] = useState(true);
  useEffect(() => {
    try { const v = localStorage.getItem('forecast.showNotes'); if (v !== null) setShowNotes(v === '1'); } catch {}
  }, []);
  const toggleNotes = () => setShowNotes(v => {
    try { localStorage.setItem('forecast.showNotes', v ? '0' : '1'); } catch {}
    return !v;
  });
  // Hide rows with no amounts (any stage) in the months on screen. Remembered per browser.
  // Collapsible Inflows / Outflows sections (remembered per browser)
  const [collapsed, setCollapsed] = useState<{ inflows: boolean; outflows: boolean }>({ inflows: false, outflows: false });
  useEffect(() => {
    try {
      setCollapsed({
        inflows: localStorage.getItem('forecast.collapseInflows') === '1',
        outflows: localStorage.getItem('forecast.collapseOutflows') === '1',
      });
    } catch {}
  }, []);
  const toggleSection = (key: 'inflows' | 'outflows') => setCollapsed(prev => {
    const next = { ...prev, [key]: !prev[key] };
    try { localStorage.setItem(key === 'inflows' ? 'forecast.collapseInflows' : 'forecast.collapseOutflows', next[key] ? '1' : '0'); } catch {}
    return next;
  });

  const [hideEmpty, setHideEmpty] = useState(false);
  useEffect(() => {
    try { setHideEmpty(localStorage.getItem('forecast.hideEmpty') === '1'); } catch {}
  }, []);
  const toggleHideEmpty = () => setHideEmpty(v => {
    try { localStorage.setItem('forecast.hideEmpty', v ? '0' : '1'); } catch {}
    return !v;
  });
  const visibleRows = hideEmpty
    ? rows.filter(r => monthKeys.some(m => {
        const c = r.cells[m];
        return !!c && ((c.possible?.length || 0) + (c.invoicing?.length || 0) + (c.collections?.length || 0)) > 0;
      }))
    : rows;
  // Arrows move a row past its visible neighbour, so hidden rows never swallow a click.
  const moveVisible = (row: ForecastRow, dir: -1 | 1, list: ForecastRow[] = visibleRows) => {
    const i = list.indexOf(row);
    const neighbour = list[i + dir];
    if (neighbour) dropRowOn(row.id, neighbour.id, dir < 0 ? 'before' : 'after');
  };

  const NAME_W = 300;
  const NOTES_W = 200;
  const LABEL_W = NAME_W + (showNotes ? NOTES_W : 0);
  const FROZEN_EDGE = 'shadow-[3px_0_4px_-2px_rgba(0,0,0,0.12)]';

  // Row ordering: drag handle (its own MIME type, so it never collides with pill drags) or arrows
  const ROW_MIME = 'application/x-forecast-row';
  const [dropTarget, setDropTarget] = useState<{ rowId: string; pos: 'before' | 'after' } | null>(null);
  const moveRow = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    setRows(prev => {
      if (fromIdx >= prev.length || toIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };
  const dropRowOn = (draggedId: string, targetId: string, pos: 'before' | 'after') => {
    setRows(prev => {
      const from = prev.findIndex(r => r.id === draggedId);
      if (from < 0 || draggedId === targetId) return prev;
      const next = [...prev];
      const [picked] = next.splice(from, 1);
      const targetIdx = next.findIndex(r => r.id === targetId);
      const moved = { ...picked, groupId: next[targetIdx]?.groupId };
      next.splice(pos === 'before' ? targetIdx : targetIdx + 1, 0, moved);
      return next;
    });
  };

  // Sum of a per-month value over the months on screen (for the totals column)
  const sumVisible = (fn: (m: string) => number) => monthKeys.reduce((sum, m) => sum + fn(m), 0);

  // --- Groups: sections, collapse state, subtotal bars ---
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  useEffect(() => {
    try { setCollapsedGroups(new Set(JSON.parse(localStorage.getItem('forecast.collapsedGroups') || '[]'))); } catch {}
  }, []);
  const toggleGroupCollapsed = (key: string) => setCollapsedGroups(prev => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    try { localStorage.setItem('forecast.collapsedGroups', JSON.stringify([...next])); } catch {}
    return next;
  });
  // Groups in their saved order, then lines with no group. One plain section when there are no groups.
  function sectionsOf<T extends { groupId?: string }>(items: T[], prefix: string) {
    // Only groups with lines in this section get a bar (inflow and outflow groups can differ).
    // A section where nothing is grouped stays a plain list.
    if (!items.some(i => i.groupId && groupById[i.groupId])) {
      return [{ key: `${prefix}:all`, group: null as ForecastGroup | null, items, showBar: false }];
    }
    const out = groups
      .map(g => ({ key: `${prefix}:${g.id}`, group: g as ForecastGroup | null, items: items.filter(i => i.groupId === g.id), showBar: true }))
      .filter(sct => sct.items.length > 0);
    const rest = items.filter(i => !i.groupId || !groupById[i.groupId]);
    if (rest.length) out.push({ key: `${prefix}:__none`, group: null, items: rest, showBar: true });
    return out;
  }
  // Dims a line or bar but keeps the frozen label's background opaque (and keeps .keep-on controls bright)
  const OFF_DIM = '[&>*:not(.sticky)]:opacity-40 [&>.sticky>*:not(.keep-on)]:opacity-40';
  const groupUsage = useMemo(() => {
    const u: Record<string, number> = {};
    [...rows, ...outflows].forEach(l => { if (l.groupId) u[l.groupId] = (u[l.groupId] || 0) + 1; });
    return u;
  }, [rows, outflows]);
  const groupBarLabel = (key: string, group: ForecastGroup | null, count: number, onAdd: () => void, addLabel: string) => {
    const off = !!group && disabledGroups.has(group.id);
    const open = !collapsedGroups.has(key);
    return (
      <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-ink-50 dark:bg-ink-950 ${FROZEN_EDGE} ${group ? GROUP_COLORS[group.color].stripe : ''} border-r-2 border-ink-200 dark:border-ink-700 pl-3 pr-2 py-2 flex items-center justify-between gap-2`}>
        <button
          onClick={e => {
            if (e.altKey) setGroupsCollapsed(groupKeysFor(key.startsWith('in:') ? 'in' : 'out'), open);
            else toggleGroupCollapsed(key);
          }}
          aria-expanded={open}
          title="Click to collapse or expand · Alt+click for every group in this section" className="flex items-center gap-1.5 min-w-0 text-ink-800 dark:text-ink-200 hover:text-ink-950 dark:hover:text-ink-50">
          <ChevronRight size={13} className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
          <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${group ? GROUP_COLORS[group.color].dot : 'bg-ink-300 dark:bg-ink-600'}`} />
          <span className={`truncate ${off ? 'line-through' : ''}`}>{group ? group.name : 'No group'}</span>
          <span className="shrink-0 font-medium text-ink-500 dark:text-ink-400">({count})</span>
        </button>
        <div className="keep-on shrink-0 flex items-center gap-1">
        <button
          onClick={onAdd}
          className="w-6 h-6 flex items-center justify-center rounded-md text-ink-500 dark:text-ink-400 hover:bg-ink-100 dark:hover:bg-ink-800 hover:text-accent-700 dark:hover:text-accent-400 transition-colors"
          title={`${addLabel}${group ? ` to ${group.name}` : ' with no group'}`}
          aria-label={`${addLabel}${group ? ` to ${group.name}` : ' with no group'}`}
        >
          <Plus size={14} />
        </button>
        {group && (
          <button
            onClick={() => toggleGroupEnabled(group.id)}
            className={`keep-on shrink-0 flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
              off ? 'bg-ink-200 dark:bg-ink-800 text-ink-700 dark:text-ink-200' : 'text-ink-500 dark:text-ink-400 hover:bg-ink-100 dark:hover:bg-ink-800'
            }`}
            title={off ? 'Excluded from all totals. Click to include it again.' : 'Exclude this group from all totals to see its effect. Only on this page; nothing is saved.'}
            aria-pressed={off}
          >
            {off ? <EyeOff size={12} /> : <Eye size={12} />}
            <span>{off ? 'Excluded' : 'Included'}</span>
          </button>
        )}
        </div>
      </div>
    );
  };
  const stageSum = (items: ForecastRow[], m: string, st: ForecastStage) =>
    items.reduce((sum, r) => sum + (r.cells[m]?.[st] || []).reduce((a, p) => a + p.amount, 0), 0);
  const renderInflowGroupBar = (key: string, group: ForecastGroup | null, items: ForecastRow[]) => {
    const off = !!group && disabledGroups.has(group.id);
    const cell = (v: number, cls: string) => <span className={`flex items-center justify-center ${cls}`}>{v ? fmt(v) : ''}</span>;
    return (
      <div className={`flex bg-ink-50 dark:bg-ink-950 text-xs font-semibold tabular-nums ${off ? OFF_DIM : ''}`}>
        {groupBarLabel(key, group, items.length, () => openAddRow(group?.id), 'Add income')}
        {monthKeys.map(m => (
          <div key={m} className="w-[360px] shrink-0 grid grid-cols-3 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 py-2 px-1.5 text-center">
            {cell(stageSum(items, m, 'invoicing'), 'text-accent-700 dark:text-accent-300')}
            {cell(stageSum(items, m, 'possible'), 'text-warning-700 dark:text-warning-300 border-x border-ink-200 dark:border-ink-800')}
            {cell(stageSum(items, m, 'collections'), 'text-positive-700 dark:text-positive-300')}
          </div>
        ))}
        <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 grid grid-cols-3 py-2 px-1.5 text-center">
          {cell(sumVisible(m => stageSum(items, m, 'invoicing')), 'text-accent-700 dark:text-accent-300')}
          {cell(sumVisible(m => stageSum(items, m, 'possible')), 'text-warning-700 dark:text-warning-300 border-x border-ink-200 dark:border-ink-800')}
          {cell(sumVisible(m => stageSum(items, m, 'collections')), 'text-positive-700 dark:text-positive-300')}
        </div>
      </div>
    );
  };
  const renderOutflowGroupBar = (key: string, group: ForecastGroup | null, items: ForecastOutflowItem[]) => {
    const off = !!group && disabledGroups.has(group.id);
    const monthTotal = (m: string) => items.reduce((sum, it) => sum + outflowAmount(it, m, runningFor(m).total), 0);
    return (
      <div className={`flex bg-ink-50 dark:bg-ink-950 text-xs font-semibold tabular-nums ${off ? OFF_DIM : ''}`}>
        {groupBarLabel(key, group, items.length, () => addOutflowLine(group?.id), 'Add outflow')}
        {monthKeys.map(m => {
          const v = monthTotal(m);
          return (
            <div key={m} className="w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 py-2 px-3 text-right text-negative-600 dark:text-negative-400">
              {v ? `-${fmt(v)}` : ''}
            </div>
          );
        })}
        <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 py-2 px-3 text-right text-negative-600 dark:text-negative-400">
          {(() => { const t = sumVisible(monthTotal); return t ? `-${fmt(t)}` : ''; })()}
        </div>
      </div>
    );
  };

  // Collapse / expand many groups at once (per section, or everything)
  const groupKeysFor = (prefix: 'in' | 'out') =>
    (prefix === 'in' ? sectionsOf(visibleRows, 'in') : sectionsOf(outflows.filter(o => o.type !== 'burn'), 'out'))
      .filter(sct => sct.showBar).map(sct => sct.key);
  const setGroupsCollapsed = (keys: string[], collapse: boolean) => setCollapsedGroups(prev => {
    const next = new Set(prev);
    keys.forEach(k => (collapse ? next.add(k) : next.delete(k)));
    try { localStorage.setItem('forecast.collapsedGroups', JSON.stringify([...next])); } catch {}
    return next;
  });
  const allCollapsed = (keys: string[]) => keys.length > 0 && keys.every(k => collapsedGroups.has(k));
  const sectionGroupsToggle = (prefix: 'in' | 'out') => {
    const keys = groupKeysFor(prefix);
    if (keys.length === 0) return null;
    const all = allCollapsed(keys);
    return (
      <button
        type="button"
        onClick={() => {
          setGroupsCollapsed(keys, !all);
          if (all) setCollapsed(prev => ({ ...prev, [prefix === 'in' ? 'inflows' : 'outflows']: false }));
        }}
        className="shrink-0 w-6 h-6 flex items-center justify-center rounded-md opacity-70 hover:opacity-100 hover:bg-white/60 dark:hover:bg-black/20 transition"
        title={all ? 'Expand all groups' : 'Collapse all groups (or Alt+click a group arrow)'}
        aria-label={all ? 'Expand all groups' : 'Collapse all groups'}
      >
        {all ? <ChevronsUpDown size={14} /> : <ChevronsDownUp size={14} />}
      </button>
    );
  };
  // Everything: both sections and every group inside them
  const everyGroupKey = [...groupKeysFor('in'), ...groupKeysFor('out')];
  const everythingCollapsed = collapsed.inflows && collapsed.outflows;
  const toggleEverything = () => {
    const next = !everythingCollapsed;
    setGroupsCollapsed(everyGroupKey, next);
    setCollapsed({ inflows: next, outflows: next });
    try {
      localStorage.setItem('forecast.collapseInflows', next ? '1' : '0');
      localStorage.setItem('forecast.collapseOutflows', next ? '1' : '0');
    } catch {}
  };

  type OutflowSection = { key: string; group: ForecastGroup | null; items: ForecastOutflowItem[]; showBar: boolean };
  const renderOutflowSections = (sections: OutflowSection[]) => (
    sections.map(section => (
              <React.Fragment key={section.key}>
              {section.showBar && renderOutflowGroupBar(section.key, section.group, section.items)}
              {!(section.showBar && collapsedGroups.has(section.key)) && section.items.map(item => {
              const isLinked = isLinkedLine(item);
              const itemGroup = item.groupId ? groupById[item.groupId] : undefined;
              const itemOff = isOff(item.groupId);
              const canLink = item.type === 'burn';
              const showAdjust = item.type === 'burn';
              return (
              <div key={item.id} className={`flex group hover:bg-ink-50/50 dark:hover:bg-ink-800/20 transition-colors ${itemOff ? OFF_DIM : ''}`}>
                <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-white dark:bg-ink-900 ${FROZEN_EDGE} ${itemGroup ? GROUP_COLORS[itemGroup.color].stripe : ''} p-3 border-r-2 border-ink-200 dark:border-ink-700 flex items-center justify-between gap-3`}>
                  <div className="min-w-0 flex-1">
                    {editingOutflowId === item.id ? (
                      <input
                        autoFocus
                        defaultValue={item.name}
                        onFocus={e => e.currentTarget.select()}
                        onBlur={e => renameOutflow(item.id, e.currentTarget.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') e.currentTarget.blur();
                          if (e.key === 'Escape') setEditingOutflowId(null);
                        }}
                        className={fieldClass + ' w-full py-1 text-xs font-semibold'}
                        aria-label="Outflow name"
                      />
                    ) : (
                      <button
                        onClick={() => setEditingOutflowId(item.id)}
                        className="block max-w-full truncate text-left font-semibold text-ink-800 dark:text-ink-200 hover:underline decoration-dotted underline-offset-2"
                        title="Click to rename"
                      >
                        {item.name}
                      </button>
                    )}
                    {isLinked && (
                      <div
                        className="text-[11px] text-ink-500 dark:text-ink-400 mt-0.5"
                        title={`Internal team salaries (Team resources): ${fmt(runningCosts.salaries)} a month\nOverheads (Overheads): ${fmt(runningCosts.overheads)} a month on average, counted in the months they are paid\nPlus the company card's bill and repeating payments from the Payments page.\nHover a month for its breakdown.`}
                      >
                        Internal team + Overheads, when paid: <span className="font-semibold text-ink-700 dark:text-ink-300">{fmt(runningCosts.total)}</span> a month on average
                        <button onClick={() => handleSetLinked(item.id, false)} className="ml-2 font-semibold text-accent-700 dark:text-accent-400 hover:underline">Unlink</button>
                      </div>
                    )}
                    {!isLinked && canLink && (
                      <button
                        onClick={() => handleSetLinked(item.id, true)}
                        className="block text-[11px] font-semibold text-accent-700 dark:text-accent-400 hover:underline mt-0.5"
                        title="Use monthly salaries from Team resources plus overhead items from Overheads, kept up to date automatically. Month amounts you typed are replaced; corrections are kept."
                      >
                        Link to Team resources + Overheads
                      </button>
                    )}
                    {groups.length > 0 && item.type !== 'burn' && (
                      <select
                        value={item.groupId && groupById[item.groupId] ? item.groupId : ''}
                        onChange={e => {
                          const gid = e.target.value || undefined;
                          setOutflows(prev => prev.map(o => (o.id === item.id ? { ...o, groupId: gid } : o)));
                        }}
                        className="mt-1 -ml-0.5 max-w-full bg-transparent text-[11px] text-ink-500 dark:text-ink-400 hover:text-ink-800 dark:hover:text-ink-200 cursor-pointer rounded focus:outline-none"
                        aria-label="Group"
                        title="Group"
                      >
                        <option value="">No group</option>
                        {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                      </select>
                    )}
                  </div>
                  {item.id !== 'burn_base' && (
                    <IconButton
                      onClick={() => setOutflows(prev => prev.filter(o => o.id !== item.id))}
                      className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-negative-600 transition-opacity shrink-0"
                      title="Delete line"
                    >
                      <Trash2 size={13} />
                    </IconButton>
                  )}
                </div>

                {monthKeys.map(m => {
                  const pills = item.monthlyPills?.[m] || [];
                  const repeating = !pills.length && item.defaultMonthlyAmount ? item.defaultMonthlyAmount : 0;
                  const adj = item.monthlyAdjustments?.[m] ?? 0;
                  const total = outflowAmount(item, m, runningFor(m).total);
                  return (
                    <div
                      key={m}
                      className="w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 p-2 flex items-center justify-end gap-2 group/ocell"
                      onDragOver={isLinked ? undefined : e => {
                        if (!e.dataTransfer.types.includes(OUTFLOW_PILL_MIME)) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
                      }}
                      onDrop={isLinked ? undefined : e => {
                        const raw = e.dataTransfer.getData(OUTFLOW_PILL_MIME);
                        if (!raw) return;
                        e.preventDefault();
                        try {
                          const d = JSON.parse(raw);
                          moveOutflowPill(d.itemId, d.month, item.id, m, d.pill, e.altKey);
                        } catch (err) { console.error(err); }
                      }}
                    >
                      {isLinked ? (
                        (() => {
                          const rc = runningFor(m);
                          const parts = [
                            `Salaries: ${fmt(rc.salaries)}`,
                            rc.fixed ? `Fixed costs by transfer: ${fmt(rc.fixed)}` : '',
                            rc.card ? `Company card: ${fmt(rc.card)}${rc.cardIsStatement ? ' (statement)' : ' (estimate)'}` : '',
                            rc.claimsBudget ? `Claims budget (estimate): ${fmt(rc.claimsBudget)}` : '',
                            rc.recurring ? `Repeating payments: ${fmt(rc.recurring)}` : '',
                            rc.other ? `Other payments: ${fmt(rc.other)}` : '',
                            'As on the Payments page',
                          ].filter(Boolean).join('\n');
                          return <span className="font-semibold text-ink-700 dark:text-ink-300" title={parts}>-{fmt(rc.total)}</span>;
                        })()
                      ) : (
                        <div className="flex flex-1 min-w-0 items-center justify-end gap-1">
                          {/* Expenses stack in one column of equal-width chips, amounts lined up on the right */}
                          <div className="flex flex-col items-end gap-1 min-w-0">
                          {repeating > 0 && (
                            <div
                              role="button"
                              tabIndex={0}
                              onClick={() => setOutflowPillEdit({ itemId: item.id, month: m, pill: { id: `opill_${Date.now()}`, amount: repeating }, isNew: true })}
                              onKeyDown={e => { if (e.key === 'Enter') setOutflowPillEdit({ itemId: item.id, month: m, pill: { id: `opill_${Date.now()}`, amount: repeating }, isNew: true }); }}
                              title={`Repeats every month: -${fmtExact(repeating)}\nPending payment\nClick to change this month only`}
                              className="justify-end max-w-full px-2 py-1 rounded text-xs font-bold border border-dashed shadow-2xs cursor-pointer flex items-center gap-1.5 select-none transition-colors hover:border-negative-400 bg-negative-50/60 text-negative-800 border-negative-300 dark:bg-negative-950/30 dark:text-negative-300 dark:border-negative-800"
                            >
                              <button
                                type="button"
                                onClick={e => { e.stopPropagation(); payRepeating(item.id, m, repeating); }}
                                aria-label={`Mark ${item.name} in ${formatMonthLabel(m)} as paid`}
                                title="Pending · click to mark as paid"
                                className="shrink-0 -ml-0.5 rounded-full text-negative-600 dark:text-negative-400 opacity-60 hover:opacity-100"
                              >
                                <Circle size={12} />
                              </button>
                              <span className="shrink-0 tabular-nums italic">-{fmtExact(repeating)}</span>
                            </div>
                          )}
                          {pills.map(p => (
                            <div
                              key={p.id}
                              role="button"
                              tabIndex={0}
                              draggable
                              onDragStart={e => {
                                e.dataTransfer.setData(OUTFLOW_PILL_MIME, JSON.stringify({ itemId: item.id, month: m, pill: p }));
                                e.dataTransfer.effectAllowed = 'copyMove';
                              }}
                              onClick={() => setOutflowPillEdit({ itemId: item.id, month: m, pill: p })}
                              onKeyDown={e => { if (e.key === 'Enter') setOutflowPillEdit({ itemId: item.id, month: m, pill: p }); }}
                              title={`${p.description ? p.description + '\n' : ''}-${fmtExact(p.amount)}\n${p.paid ? 'Paid' : 'Pending payment'}\nClick to edit · Drag to move · Alt+drag to copy`}
                              className={`${p.description ? 'w-[250px] justify-between' : 'justify-end'} max-w-full px-2 py-1 rounded text-xs font-bold border shadow-2xs cursor-grab active:cursor-grabbing flex items-center gap-1.5 select-none transition-colors ${p.paid
                                ? 'bg-negative-700 text-white border-negative-800 dark:bg-negative-800 dark:text-negative-50 dark:border-negative-600'
                                : 'hover:border-negative-300 dark:hover:border-negative-700 bg-negative-50 text-negative-800 border-negative-200 dark:bg-negative-950/40 dark:text-negative-300 dark:border-negative-800/60'}`}
                            >
                              <button
                                type="button"
                                onClick={e => { e.stopPropagation(); toggleOutflowPaid(item.id, m, p.id); }}
                                onMouseDown={e => e.stopPropagation()}
                                draggable={false}
                                aria-label={p.paid ? 'Mark as pending' : 'Mark as paid'}
                                title={p.paid ? 'Paid · click to mark as pending' : 'Pending · click to mark as paid'}
                                className={`shrink-0 -ml-0.5 rounded-full ${p.paid ? 'text-white' : 'text-negative-600 dark:text-negative-400 opacity-60 hover:opacity-100'}`}
                              >
                                {p.paid ? <CheckCircle2 size={12} /> : <Circle size={12} />}
                              </button>
                              {p.description && <span className={`truncate min-w-0 flex-1 text-left font-medium ${p.paid ? 'text-white/90' : 'text-negative-700/90 dark:text-negative-300/90'}`}>{p.description}</span>}
                              <span className="shrink-0 tabular-nums">-{fmtExact(p.amount)}</span>
                            </div>
                          ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setOutflowPillEdit({ itemId: item.id, month: m, pill: null })}
                            className={`w-6 h-6 shrink-0 flex items-center justify-center rounded-md text-ink-500 dark:text-ink-400 hover:bg-ink-100 dark:hover:bg-ink-800 hover:text-accent-700 dark:hover:text-accent-400 transition-opacity ${pills.length || repeating ? 'opacity-0 group-hover/ocell:opacity-100 focus-visible:opacity-100' : 'opacity-60 hover:opacity-100'}`}
                            title={`Add an expense to ${item.name} in ${formatMonthLabel(m)}`}
                            aria-label={`Add an expense to ${item.name} in ${formatMonthLabel(m)}`}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      )}
                      {showAdjust && (
                        <AdjustInput
                          value={adj}
                          onChange={v => handleUpdateAdjustment(item.id, m, v)}
                          label={`${item.name}: adjustment for ${formatMonthLabel(m)}`}
                        />
                      )}
                      {showAdjust && adj !== 0 && (
                        <span className="font-bold text-negative-600 dark:text-negative-400 tabular-nums" title="This month's total">= -{fmt(total)}</span>
                      )}
                    </div>
                  );
                })}
                <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums p-2 flex items-center justify-end font-bold text-negative-600 dark:text-negative-400">
                  {(() => { const t = sumVisible(m => outflowAmount(item, m, runningFor(m).total)); return t ? `-${fmt(t)}` : <span className="text-ink-500 dark:text-ink-400 font-medium">0</span>; })()}
                </div>
              </div>
              );
            })}
              </React.Fragment>
            ))
  );

  if (authLoading || !isAdmin || loading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8 text-ink-500">
        <RefreshCw size={24} className="animate-spin mr-2 text-accent-500" />
        <span className="text-sm font-semibold">Loading financial forecast…</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full overflow-hidden font-sans">
      {/* Top Header & Global Conversion Controls */}
      <div className="bg-white dark:bg-ink-900 border-b border-ink-200 dark:border-ink-800 px-6 py-3 shrink-0 flex flex-wrap items-center justify-between gap-4 shadow-sm z-30">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <TrendingUp size={20} className="text-accent-600 dark:text-accent-400" />
            <h1 className="text-lg font-bold text-ink-900 dark:text-ink-100 tracking-tight">
              Financial forecast
            </h1>
          </div>

          {/* Starting bank balance */}
          <div className="flex items-center gap-2 px-3 py-1 bg-ink-50 dark:bg-ink-800 rounded-lg border border-ink-200 dark:border-ink-700">
            <span className="text-xs font-medium text-ink-500 dark:text-ink-400">Opening bank cash</span>
            <div className="flex items-center gap-1 font-bold text-sm text-ink-900 dark:text-ink-100">
              <span className="text-xs text-ink-500 dark:text-ink-400">{currencyCode}</span>
              <input
                type="text"
                inputMode="numeric"
                value={startingBankBalance === 0 ? '' : startingBankBalance.toLocaleString('en-US')}
                onChange={e => {
                  // Thousand separators are display only; keep digits and a leading minus
                  const raw = e.target.value.replace(/[^0-9-]/g, '').replace(/(?!^)-/g, '');
                  setStartingBankBalance(parseInt(raw, 10) || 0);
                }}
                placeholder="0"
                className="w-28 bg-transparent outline-none text-right font-bold tabular-nums"
                aria-label="Opening bank cash"
              />
            </div>
            <span className="text-xs font-medium text-ink-500 dark:text-ink-400">at start of</span>
            <input
              type="month"
              value={openingMonthKey}
              onChange={e => e.target.value && setOpeningMonthKey(e.target.value)}
              className="bg-transparent text-xs font-semibold outline-none text-ink-800 dark:text-ink-200"
              aria-label="Month the opening bank cash applies to"
            />
          </div>

          {/* Number inputs for conversion rates */}
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-ink-500 font-medium" title="Share of Possible amounts counted in the Expected scenario">Possible weight:</span>
              <div className="flex items-center gap-0.5 bg-ink-50 dark:bg-ink-800 px-2 py-0.5 rounded border border-ink-200 dark:border-ink-700">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={possibleConversion}
                  onChange={e => setPossibleConversion(Math.max(0, Math.min(100, parseInt(e.target.value) || 0)))}
                  className="w-10 bg-transparent text-right font-bold outline-none text-ink-800 dark:text-ink-200"
                />
                <span className="font-bold text-ink-500 dark:text-ink-400">%</span>
              </div>
            </div>

          </div>
        </div>

        {/* Timeline Controls & Action Buttons */}
        <div className="flex items-center gap-3">
          {/* Month window navigation */}
          <div className="flex items-center gap-1 bg-ink-50 dark:bg-ink-800 p-0.5 rounded-lg border border-ink-200 dark:border-ink-700">
            <button
              onClick={() => setStartMonthKey(prev => addMonths(prev, -1))}
              className="p-1 text-ink-500 hover:text-ink-900 dark:hover:text-ink-100 rounded hover:bg-ink-200 dark:hover:bg-ink-700 transition-colors"
              title="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-xs font-bold px-2 text-ink-700 dark:text-ink-300">
              {formatMonthLabel(startMonthKey)} - {formatMonthLabel(monthKeys[monthKeys.length - 1])}
            </span>
            <button
              onClick={() => setStartMonthKey(prev => addMonths(prev, 1))}
              className="p-1 text-ink-500 hover:text-ink-900 dark:hover:text-ink-100 rounded hover:bg-ink-200 dark:hover:bg-ink-700 transition-colors"
              title="Next month"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Visible months duration selector */}
          <select
            value={visibleMonthsCount}
            onChange={e => setVisibleMonthsCount(parseInt(e.target.value))}
            className="px-2.5 py-1.5 border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-800 text-xs font-semibold rounded-lg outline-none text-ink-700 dark:text-ink-300"
          >
            <option value={3}>3 months</option>
            <option value={6}>6 months</option>
            <option value={12}>12 months</option>
          </select>

          {/* Sync from Projects */}
          <SecondaryButton onClick={() => setConfirmSyncOpen(true)}>
            <FolderSync size={14} />
            <span>Sync projects</span>
          </SecondaryButton>

          <SecondaryButton onClick={() => setManageGroupsOpen(true)} title="Create, rename, recolour or delete groups">
            <Tags size={14} />
            <span>Groups</span>
          </SecondaryButton>

          {isSaving ? (
            <span className="text-[11px] text-ink-500 dark:text-ink-400 italic">Saving…</span>
          ) : saveError ? (
            <span className="text-[11px] font-semibold text-negative-600 dark:text-negative-400">Couldn't save. Your changes will be retried on the next edit.</span>
          ) : null}
        </div>
      </div>

      {conflict && (
        <div className="mx-6 mt-4 px-4 py-2.5 rounded-lg border border-negative-200 dark:border-negative-800/60 bg-negative-50 dark:bg-negative-950/40 text-sm text-negative-800 dark:text-negative-200 flex items-center justify-between gap-4">
          <span>
            <span className="font-semibold">This forecast was changed elsewhere</span>, by another admin or an AI assistant. Your latest edit wasn&apos;t saved, so nothing of theirs is overwritten. Reload to see the current version, then redo your edit.
          </span>
          <button onClick={() => window.location.reload()} className="shrink-0 font-semibold hover:underline">Reload</button>
        </div>
      )}

      {disabledGroups.size > 0 && (
        <div className="mx-6 mt-4 px-4 py-2.5 rounded-lg border border-warning-200 dark:border-warning-800/60 bg-warning-50 dark:bg-warning-950/40 text-sm text-warning-800 dark:text-warning-200 flex items-center justify-between gap-4">
          <span>
            Excluded from totals: <span className="font-semibold">{[...disabledGroups].map(id => groupById[id]?.name).filter(Boolean).join(', ')}</span>. Only on this page; nothing is saved.
          </span>
          <button onClick={() => setDisabledGroups(new Set())} className="shrink-0 font-semibold hover:underline">Include all</button>
        </div>
      )}

      {syncMessage && (
        <div className="mx-6 mt-4 px-4 py-2.5 rounded-lg border border-accent-200 dark:border-accent-800/60 bg-accent-50 dark:bg-accent-950/40 text-sm text-accent-800 dark:text-accent-200 flex items-center justify-between gap-4">
          <span>{syncMessage}</span>
          <button onClick={() => setSyncMessage(null)} className="text-xs font-semibold hover:underline shrink-0">Dismiss</button>
        </div>
      )}

      {linkSuggestions.length > 0 && !linkBannerHidden && (
        <div className="mx-6 mt-4 px-4 py-2.5 rounded-lg border border-info-200 dark:border-info-800/60 bg-info-50 dark:bg-info-950/40 text-sm text-info-800 dark:text-info-200 flex items-center justify-between gap-4">
          <span>{linkSuggestions.length} Possible or Collections {linkSuggestions.length === 1 ? 'entry looks' : 'entries look'} like a copy of an invoice but {linkSuggestions.length === 1 ? 'isn’t' : 'aren’t'} linked to it.</span>
          <span className="flex gap-3 shrink-0">
            <button onClick={() => setLinkReviewOpen(true)} className="text-xs font-semibold hover:underline">Review links</button>
            <button onClick={() => setLinkBannerHidden(true)} className="text-xs hover:underline">Dismiss</button>
          </span>
        </div>
      )}

      {/* Main Forecast Matrix Table */}
      {/* No padding on the scroller: sticky header/column stop at the padding edge, which let cells show through. The card margins keep the spacing. */}
      <div className="flex-1 overflow-auto pb-6">
        {/* overflow-clip (not hidden): still rounds the corners, but isn't a scroll container, so the month header can stick */}
        <Card className="min-w-fit shadow-sm overflow-clip mt-6 mx-6">
          {/* Matrix Header */}
          <div className="bg-ink-50 dark:bg-ink-950 border-b border-ink-200 dark:border-ink-800 flex sticky top-0 z-30 shadow-[0_1px_0_var(--ink-200)]">
            {/* Frozen left header: workstream (+ notes) */}
            <div className={`sticky left-0 z-10 flex shrink-0 bg-ink-50 dark:bg-ink-950 ${FROZEN_EDGE}`}>
              <div
                style={{ width: NAME_W }}
                className={`shrink-0 px-3.5 py-2.5 font-semibold text-xs text-ink-500 dark:text-ink-400 flex items-center ${showNotes ? 'border-r border-ink-200 dark:border-ink-800' : 'border-r-2 border-ink-200 dark:border-ink-700'}`}
              >
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="whitespace-nowrap">
                    Workstream <span className="font-medium">· {visibleRows.length === rows.length ? `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}` : `${visibleRows.length} of ${rows.length} rows`}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <button
                      onClick={toggleHideEmpty}
                      className="text-[11px] font-semibold text-accent-700 dark:text-accent-400 hover:underline whitespace-nowrap"
                      title={hideEmpty ? 'Show rows with no amounts in these months' : 'Hide rows with no amounts in these months'}
                    >
                      {hideEmpty ? 'Show empty rows' : 'Hide empty rows'}
                    </button>
                    <button
                      onClick={toggleNotes}
                      className="text-[11px] font-semibold text-accent-700 dark:text-accent-400 hover:underline whitespace-nowrap"
                      title={showNotes ? 'Hide the notes column' : 'Show the notes column'}
                    >
                      {showNotes ? 'Hide notes' : 'Show notes'}
                    </button>
                    <button
                      onClick={toggleEverything}
                      className="text-[11px] font-semibold text-accent-700 dark:text-accent-400 hover:underline whitespace-nowrap"
                      title={everythingCollapsed ? 'Expand Inflows, Outflows and every group' : 'Collapse Inflows, Outflows and every group'}
                    >
                      {everythingCollapsed ? 'Expand all' : 'Collapse all'}
                    </button>
                  </span>
                </div>
              </div>
              {showNotes && (
                <div style={{ width: NOTES_W }} className="shrink-0 p-3.5 font-semibold text-xs text-ink-500 dark:text-ink-400 border-r-2 border-ink-200 dark:border-ink-700 flex items-center">
                  Notes
                </div>
              )}
            </div>

            {/* Month Column Headers with 3 stage sub-columns: 360px per month */}
            {monthKeys.map(m => (
              <div key={m} className="w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 flex flex-col">
                <div className="text-center py-2 border-b border-ink-200 dark:border-ink-800 font-bold text-xs text-ink-800 dark:text-ink-200 bg-ink-100/50 dark:bg-ink-900/50">
                  {formatMonthLabel(m)}
                </div>
                <div className="grid grid-cols-3 text-[11px] font-semibold text-center py-1 text-ink-500 bg-ink-50/50 dark:bg-ink-950/50">
                  <span className="text-accent-600 dark:text-accent-400 py-0.5">Invoiced</span>
                  <span className="text-warning-600 dark:text-warning-400 border-x border-ink-200 dark:border-ink-800 py-0.5">Possible</span>
                  <span className="text-positive-600 dark:text-positive-400 py-0.5">Collections</span>
                </div>
              </div>
            ))}
            {/* Totals for the visible months */}
            <div className="w-[360px] shrink-0 flex flex-col bg-ink-100/70 dark:bg-ink-900">
              <div className="text-center py-2 border-b border-ink-200 dark:border-ink-800 font-bold text-xs text-ink-900 dark:text-ink-100">
                Total, {monthKeys.length} months
              </div>
              <div className="grid grid-cols-3 text-[11px] font-semibold text-center py-1 text-ink-500">
                <span className="text-accent-600 dark:text-accent-400 py-0.5">Invoiced</span>
                <span className="text-warning-600 dark:text-warning-400 border-x border-ink-200 dark:border-ink-800 py-0.5">Possible</span>
                <span className="text-positive-600 dark:text-positive-400 py-0.5">Collections</span>
              </div>
            </div>
          </div>

          {/* Inflows section bar (collapses the income rows; totals stay visible) */}
          <div className="bg-positive-50 dark:bg-positive-950 border-b border-positive-200 dark:border-positive-900 font-semibold text-xs text-positive-800 dark:text-positive-300">
            <div style={{ width: LABEL_W }} className="sticky left-0 z-10 bg-positive-50 dark:bg-positive-950 shadow-[inset_4px_0_0_var(--positive-500)] p-3 flex items-center justify-between gap-3">
              <button
                onClick={() => toggleSection('inflows')}
                aria-expanded={!collapsed.inflows}
                className="flex items-center gap-1.5 hover:text-positive-950 dark:hover:text-positive-100 transition-colors"
              >
                <ChevronRight size={14} className={`transition-transform ${collapsed.inflows ? '' : 'rotate-90'}`} />
                <span>Inflows</span>
                <span className="font-medium text-ink-500 dark:text-ink-400">({visibleRows.length})</span>
              </button>
              <div className="flex-1" />
              {sectionGroupsToggle('in')}
              <button
                onClick={() => openAddRow()}
                className="shrink-0 text-xs text-accent-600 dark:text-accent-400 hover:underline flex items-center gap-1 font-semibold"
              >
                <Plus size={12} />
                Add income
              </button>
            </div>
          </div>

          {/* Workstream Inflow Rows */}
          <div className={`divide-y divide-ink-100 dark:divide-ink-800 bg-white dark:bg-ink-900 ${collapsed.inflows ? 'hidden' : ''}`}>
            {rows.length === 0 && (
              <div className="px-6 py-10 text-sm text-ink-500 dark:text-ink-400 max-w-xl">
                <p className="font-semibold text-ink-800 dark:text-ink-200 mb-1">No income rows yet</p>
                <p>Use <span className="font-semibold">Sync projects</span> to bring in milestones from your fee proposals, or <span className="font-semibold">Add income</span> for retainers and other income. Then click a cell to add an amount.</p>
              </div>
            )}
            {rows.length > 0 && visibleRows.length === 0 && (
              <div className="px-6 py-6 text-sm text-ink-500 dark:text-ink-400">
                No rows have amounts in these months. <button onClick={toggleHideEmpty} className="font-semibold text-accent-700 dark:text-accent-400 hover:underline">Show empty rows</button>
              </div>
            )}
            {sectionsOf(visibleRows, 'in').map(section => (
              <React.Fragment key={section.key}>
              {section.showBar && renderInflowGroupBar(section.key, section.group, section.items)}
              {!(section.showBar && collapsedGroups.has(section.key)) && section.items.map((row, rowIdx) => {
              // Group colour stripe drawn inside the first cell (inset shadow), so it takes no width and
              // rows stay aligned with the header and totals.
              const rowGroup = row.groupId ? groupById[row.groupId] : undefined;
              const tagStripe = rowGroup ? GROUP_COLORS[rowGroup.color].stripe : '';
              const rowOff = isOff(row.groupId);

              return (
                <div
                  key={row.id}
                  data-forecast-row={row.id}
                  onDragOver={e => {
                    if (!e.dataTransfer.types.includes(ROW_MIME)) return;
                    e.preventDefault();
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                    if (dropTarget?.rowId !== row.id || dropTarget.pos !== pos) setDropTarget({ rowId: row.id, pos });
                  }}
                  onDrop={e => {
                    if (!e.dataTransfer.types.includes(ROW_MIME)) return;
                    e.preventDefault();
                    const draggedId = e.dataTransfer.getData(ROW_MIME);
                    if (draggedId && dropTarget) dropRowOn(draggedId, row.id, dropTarget.pos);
                    setDropTarget(null);
                  }}
                  className={`flex group hover:bg-ink-50/50 dark:hover:bg-ink-800/20 transition-colors ${rowOff ? OFF_DIM : ''} ${
                    dropTarget?.rowId === row.id
                      ? dropTarget.pos === 'before' ? 'shadow-[inset_0_2px_0_var(--accent-500)]' : 'shadow-[inset_0_-2px_0_var(--accent-500)]'
                      : ''
                  }`}
                >
                  {/* Frozen left: name, tags and actions (+ notes) */}
                  <div className={`sticky left-0 z-10 flex shrink-0 bg-white dark:bg-ink-900 group-hover:bg-ink-50 dark:group-hover:bg-ink-800 transition-colors ${FROZEN_EDGE}`}>
                  <div
                    style={{ width: NAME_W }}
                    className={`shrink-0 py-2.5 pr-2 pl-1.5 flex items-start gap-1 ${tagStripe} ${showNotes ? 'border-r border-ink-100 dark:border-ink-800' : 'border-r-2 border-ink-200 dark:border-ink-700'}`}
                  >
                    <span
                      draggable
                      onDragStart={e => {
                        e.dataTransfer.setData(ROW_MIME, row.id);
                        e.dataTransfer.effectAllowed = 'move';
                        const rowEl = (e.currentTarget as HTMLElement).closest('[data-forecast-row]');
                        if (rowEl) e.dataTransfer.setDragImage(rowEl, 20, 20);
                      }}
                      onDragEnd={() => setDropTarget(null)}
                      className="shrink-0 mt-0.5 p-0.5 rounded cursor-grab active:cursor-grabbing text-ink-400 dark:text-ink-500 hover:text-ink-700 dark:hover:text-ink-300 opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Drag to reorder"
                    >
                      <GripVertical size={14} />
                    </span>
                    <div className="min-w-0 flex-1">
                      {/* Line 1: name, full width. Linked rows open the project in Projects & phases. */}
                      {row.projectId ? (
                        <Link
                          href={`/projects?project=${row.projectId}`}
                          className="block font-semibold text-sm text-ink-900 dark:text-ink-100 truncate hover:text-accent-700 dark:hover:text-accent-300 hover:underline"
                          title={`${row.name}: open in Projects & phases`}
                        >
                          {row.name}
                        </Link>
                      ) : (
                        <div className="font-semibold text-sm text-ink-900 dark:text-ink-100 truncate" title={row.name}>
                          {row.name}
                        </div>
                      )}
                      {/* Line 2: tags left, small actions right */}
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`text-[10px] px-1.5 py-px rounded font-semibold capitalize whitespace-nowrap ${
                            row.type === 'external' ? 'bg-negative-50 text-negative-700 dark:bg-negative-950/40 dark:text-negative-400' :
                            row.type === 'retainer' ? 'bg-positive-50 text-positive-700 dark:bg-positive-950/40 dark:text-positive-400' :
                            'bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-400'
                          }`}>
                            {row.type}
                          </span>
                          {row.projectId ? (
                            <Link
                              href={`/dashboard?project=${row.projectId}`}
                              className="inline-flex items-center gap-1 text-[10px] px-1.5 py-px rounded font-semibold whitespace-nowrap bg-accent-100 text-accent-800 dark:bg-accent-900/60 dark:text-accent-200 hover:underline"
                              title="Synced from a fee proposal. Click to open the proposal."
                            >
                              <Link2 size={10} />
                              Proposal
                            </Link>
                          ) : (
                            <span className="text-[10px] font-medium text-ink-500 dark:text-ink-400 whitespace-nowrap" title="Added by hand in the forecast, not linked to a fee proposal">
                              Manual
                            </span>
                          )}
                        </div>
                        <div className="flex items-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                          <IconButton onClick={() => moveVisible(row, -1, section.items)} disabled={rowIdx === 0} className="w-6 h-6 hover:text-accent-600" title="Move up"><ArrowUp size={12} /></IconButton>
                          <IconButton onClick={() => moveVisible(row, 1, section.items)} disabled={rowIdx === section.items.length - 1} className="w-6 h-6 hover:text-accent-600" title="Move down"><ArrowDown size={12} /></IconButton>
                          <IconButton onClick={() => setEditingRow(row)} className="w-6 h-6 hover:text-accent-600" title="Edit row"><Edit2 size={12} /></IconButton>
                          <IconButton onClick={() => requestResetRow(row)} disabled={resetCheckingId === row.id} className={`w-6 h-6 hover:text-warning-600 ${resetCheckingId === row.id ? 'animate-spin' : ''}`} title="Reset row: re-sync from its fee proposal, or clear its amounts"><Undo2 size={12} /></IconButton>
                          <IconButton onClick={() => setDeleteRowTarget(row.id)} className="w-6 h-6 hover:text-negative-600" title="Delete row"><Trash2 size={12} /></IconButton>
                        </div>
                      </div>
                      {/* Line 3 (linked rows): proposal fee vs what has been invoiced, and where the cash is expected */}
                      {row.projectId && proposalFees[row.projectId] !== undefined && (() => {
                        const fee = proposalFees[row.projectId!];
                        const total = (st: ForecastStage) => Object.values(row.cells).reduce((sum, c) => sum + (c?.[st] || []).reduce((a, p) => a + p.amount, 0), 0);
                        const invoiced = total('invoicing');
                        const collections = total('collections');
                        const possible = total('possible');
                        const diff = Math.round(invoiced - fee);
                        return (
                          <div className="mt-1 text-[10px] text-ink-500 dark:text-ink-400 tabular-nums flex flex-wrap items-center gap-x-1.5" title="All months, not only those on screen. Fee: the proposal's current total. Invoiced: every invoice in this row, compared with the fee. Collections and Possible: where you expect the payments.">
                            <span>Fee <span className="font-semibold text-ink-700 dark:text-ink-300">{fmt(fee)}</span></span>
                            <span>·</span>
                            <span>Invoiced <span className="font-semibold text-accent-700 dark:text-accent-400">{fmt(invoiced)}</span></span>
                            {diff !== 0 && (
                              <span className={`font-semibold ${diff > 0 ? 'text-warning-700 dark:text-warning-400' : 'text-negative-600 dark:text-negative-400'}`}>
                                ({diff > 0 ? '+' : '−'}{fmt(Math.abs(diff))} {diff > 0 ? 'over' : 'under'})
                              </span>
                            )}
                            <span>·</span>
                            <span>Collections <span className="font-semibold text-positive-700 dark:text-positive-400">{fmt(collections)}</span></span>
                            {possible > 0 && (<><span>·</span><span>Possible <span className="font-semibold text-warning-700 dark:text-warning-400">{fmt(possible)}</span></span></>)}
                          </div>
                        );
                      })()}
                      {/* The project's default commission split, and a way to apply it to every entry of the row */}
                      {row.projectId && projectShares[row.projectId]?.length > 0 && (
                        <div className="mt-0.5 text-[10px] text-ink-500 dark:text-ink-400 flex flex-wrap items-center gap-x-1.5">
                          <span>Commission {sharesLabel(projectShares[row.projectId])}</span>
                          <span>·</span>
                          <button
                            type="button"
                            onClick={() => applyRowShares(row.id, projectShares[row.projectId!])}
                            className="font-semibold text-accent-700 dark:text-accent-400 hover:underline"
                            title="Give every invoice, Possible and Collections entry in this row the project's commission split"
                          >
                            Apply to all entries
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  {showNotes && (
                    <div
                      onClick={() => setEditingRow(row)}
                      style={{ width: NOTES_W }}
                      className="shrink-0 p-3 border-r-2 border-ink-200 dark:border-ink-700 flex items-center text-xs text-ink-500 dark:text-ink-400 cursor-pointer hover:bg-ink-100/40 dark:hover:bg-ink-800/40 transition-colors overflow-hidden"
                      title="Click to edit notes"
                    >
                      {row.notes ? (
                        <span className="truncate italic">{row.notes}</span>
                      ) : (
                        <span className="text-ink-500 dark:text-ink-400 italic text-[11px] group-hover:inline hidden">+ Add a note</span>
                      )}
                    </div>
                  )}
                  </div>

                  {/* 3 Stage Cells for Each Month (360px per month) */}
                  {monthKeys.map(m => {
                    const monthCell = row.cells[m] || {};

                    return (
                      <div key={m} className="w-[360px] shrink-0 grid grid-cols-3 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 min-h-[56px]">
                        {(['invoicing', 'possible', 'collections'] as ForecastStage[]).map((stage, colIdx) => {
                          const pills = monthCell[stage] || [];
                          const borderClasses = colIdx === 1 ? 'border-x border-ink-100 dark:border-ink-800/60' : '';

                          return (
                            <div 
                              key={stage}
                              onDragOver={e => {
                                const d = dragRef.current;
                                if (d && !dropAllowed(d.fromRowId, d.fromStage, row.id, stage)) { e.dataTransfer.dropEffect = 'none'; return; }
                                e.preventDefault();
                                e.dataTransfer.dropEffect = e.altKey || (d?.fromStage === 'invoicing' && stage !== 'invoicing') ? 'copy' : 'move';
                              }}
                              onDrop={e => {
                                e.preventDefault();
                                dragRef.current = null;
                                try {
                                  const raw = e.dataTransfer.getData('text/plain');
                                  if (!raw) return; // e.g. a row being reordered, handled by the row
                                  const data = JSON.parse(raw);
                                  if (data && data.pill) {
                                    handleMovePill(data.fromRowId, row.id, data.fromMonth, data.fromStage, m, stage, data.pill, e.altKey);
                                  }
                                } catch (err) {
                                  console.error(err);
                                }
                              }}
                              className={`p-1.5 flex flex-col gap-1.5 relative group/cell min-h-[56px] hover:bg-ink-50 dark:hover:bg-ink-800/40 transition-colors ${borderClasses}`}
                            >
                              {/* Pill items */}
                              {pills.map(pill => {
                                // Invoice ↔ its Possible / Collections copy
                                const linked = stage === 'invoicing' ? linkedEntry(row, pill.id) : null;
                                const inv = stage !== 'invoicing' ? invoiceOf(row, pill.invoiceId) : null;
                                const invoicePaid = !!linked && linked.stage === 'collections' && !!linked.pill.paid;
                                const isPaid = stage === 'collections' && !!pill.paid;
                                const mismatch = inv && Math.abs(inv.pill.amount - pill.amount) >= 1;
                                const linkLine = stage === 'invoicing'
                                  ? linked ? `${linked.stage === 'collections' ? 'Collection' : 'Possible'}: ${formatMonthLabel(linked.month)}${linked.stage === 'collections' ? (linked.pill.paid ? ' · paid' : ' · waiting') : ''}` : 'Not in Possible or Collections yet'
                                  : inv ? `Invoice: ${inv.pill.label} · ${formatMonthLabel(inv.month)}${mismatch ? ` · invoice amount ${fmt(inv.pill.amount)}` : ''}` : 'No invoice';
                                return (
                                <div
                                  key={pill.id}
                                  draggable
                                  onDragStart={e => {
                                    dragRef.current = { fromRowId: row.id, fromStage: stage };
                                    e.dataTransfer.setData('text/plain', JSON.stringify({
                                      fromRowId: row.id,
                                      fromMonth: m,
                                      fromStage: stage,
                                      pill
                                    }));
                                    e.dataTransfer.effectAllowed = 'copyMove';
                                  }}
                                  onDragEnd={() => { dragRef.current = null; }}
                                  onClick={() => {
                                    setActiveCellLocation({ rowId: row.id, monthKey: m, stage });
                                    setEditingPill(pill);
                                    setPillModalOpen(true);
                                  }}
                                  className={`group/pill px-2 py-1 rounded text-xs font-bold cursor-grab active:cursor-grabbing border shadow-2xs transition-all hover:scale-[1.02] flex items-center justify-between gap-1 select-none ${
                                    stage === 'possible' ? 'bg-warning-50 text-warning-800 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800/60' :
                                    stage === 'invoicing' ? invoicePaid
                                      ? 'bg-accent-50 text-accent-800 border-positive-500 dark:bg-accent-950/40 dark:text-accent-300 dark:border-positive-600'
                                      : 'bg-accent-50 text-accent-800 border-accent-200 dark:bg-accent-950/40 dark:text-accent-300 dark:border-accent-800/60' :
                                    isPaid ? 'bg-positive-700 text-white border-positive-800 dark:bg-positive-800 dark:text-positive-50 dark:border-positive-600'
                                      : 'bg-positive-50 text-positive-800 border-positive-200 dark:bg-positive-950/40 dark:text-positive-300 dark:border-positive-800/60'
                                  }`}
                                  title={`${pill.label}${pillShares(pill).length ? ` • Commission: ${sharesLabel(pillShares(pill))}` : ''}${pill.invoiceNumber ? ` • Inv #${pill.invoiceNumber}` : ''}${pill.notes ? ` • ${pill.notes}` : ''}${stage === 'collections' ? (isPaid ? '\nPaid' : '\nWaiting for payment') : ''}\n${linkLine}\n${stage === 'invoicing' ? 'Drag to another month · Drag onto Possible or Collections to copy' : 'Drag to move · Alt+drag to copy'}`}
                                >
                                  <div className="flex items-center gap-1 min-w-0">
                                    {stage === 'collections' && (
                                      <button
                                        type="button"
                                        onClick={e => { e.stopPropagation(); togglePaid(row.id, m, pill.id); }}
                                        onMouseDown={e => e.stopPropagation()}
                                        draggable={false}
                                        aria-label={isPaid ? `Mark ${pill.label} as waiting` : `Mark ${pill.label} as paid`}
                                        title={isPaid ? 'Paid · click to mark as waiting' : 'Waiting · click to mark as paid'}
                                        className={`shrink-0 -ml-0.5 rounded-full ${isPaid ? 'text-white' : 'text-positive-600 dark:text-positive-400 opacity-60 hover:opacity-100'}`}
                                      >
                                        {isPaid ? <CheckCircle2 size={12} /> : <Circle size={12} />}
                                      </button>
                                    )}
                                    {stage === 'invoicing' && invoicePaid && <CheckCircle2 size={12} className="shrink-0 text-positive-600 dark:text-positive-400" aria-label="Paid" />}
                                    <span className="truncate">{pill.label}</span>
                                    {stage !== 'invoicing' && inv && <Link2 size={10} className={`shrink-0 ${mismatch ? 'text-warning-600 dark:text-warning-400' : 'opacity-50'}`} aria-label={mismatch ? 'Linked to an invoice with a different amount' : 'Linked to an invoice'} />}
                                    {pillShares(pill).length > 0 && (
                                      <span className="shrink-0 text-[9px] px-1 py-px rounded bg-ink-200/80 dark:bg-ink-700 text-ink-700 dark:text-ink-200 font-semibold" title={`Commission: ${sharesLabel(pillShares(pill))}`}>
                                        {pillShares(pill).map(r => r.name.substring(0, 1).toUpperCase()).join('')}
                                      </span>
                                    )}
                                  </div>
                                  <span className="shrink-0">{fmt(pill.amount)}</span>
                                </div>
                                );
                              })}

                              {/* Quick + Button */}
                              <button
                                onClick={() => {
                                  setActiveCellLocation({ rowId: row.id, monthKey: m, stage });
                                  setEditingPill(null);
                                  setPillModalOpen(true);
                                }}
                                className="w-full py-1 text-ink-300 dark:text-ink-600 hover:text-ink-600 dark:hover:text-ink-300 hover:bg-ink-100 dark:hover:bg-ink-800 rounded opacity-0 group-hover/cell:opacity-100 transition-opacity flex items-center justify-center text-[10px]"
                                title="Add payment item"
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                  {(() => {
                    const stageTotal = (st: ForecastStage) => sumVisible(m => (row.cells[m]?.[st] || []).reduce((s, p) => s + p.amount, 0));
                    const t = { possible: stageTotal('possible'), invoicing: stageTotal('invoicing'), collections: stageTotal('collections') };
                    return (
                      <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums grid grid-cols-3 text-xs font-bold text-center">
                        <span className="flex items-center justify-center text-accent-700 dark:text-accent-300">{t.invoicing ? fmt(t.invoicing) : ''}</span>
                        <span className="flex items-center justify-center text-warning-700 dark:text-warning-300 border-x border-ink-200 dark:border-ink-800">{t.possible ? fmt(t.possible) : ''}</span>
                        <span className="flex items-center justify-center text-positive-700 dark:text-positive-300">{t.collections ? fmt(t.collections) : ''}</span>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
              </React.Fragment>
            ))}
          </div>

          {/* Subtotals by Stage */}
          <div className="bg-[color-mix(in_srgb,var(--positive-50)_55%,white)] dark:bg-[color-mix(in_srgb,var(--positive-950)_55%,var(--ink-950))] border-t-2 border-ink-200 dark:border-ink-800 flex font-bold text-xs">
            <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-[color-mix(in_srgb,var(--positive-50)_55%,white)] dark:bg-[color-mix(in_srgb,var(--positive-950)_55%,var(--ink-950))] ${FROZEN_EDGE} p-3 text-ink-700 dark:text-ink-300 border-r-2 border-ink-200 dark:border-ink-700`}>
              Total inflows
            </div>
            {monthKeys.map(m => {
              const st = monthlyStats[m] || { possible: 0, invoicing: 0, collections: 0 };
              return (
                <div key={m} className="w-[360px] shrink-0 grid grid-cols-3 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 py-2.5 px-1.5 text-center">
                  <span className="text-accent-700 dark:text-accent-300">{fmt(st.invoicing)}</span>
                  <span className="text-warning-700 dark:text-warning-300 border-x border-ink-200 dark:border-ink-800">{fmt(st.possible)}</span>
                  <span className="text-positive-700 dark:text-positive-300">{fmt(st.collections)}</span>
                </div>
              );
            })}
            <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums grid grid-cols-3 py-2.5 px-1.5 text-center">
              <span className="text-accent-700 dark:text-accent-300">{fmt(sumVisible(m => monthlyStats[m]?.invoicing || 0))}</span>
              <span className="text-warning-700 dark:text-warning-300 border-x border-ink-200 dark:border-ink-800">{fmt(sumVisible(m => monthlyStats[m]?.possible || 0))}</span>
              <span className="text-positive-700 dark:text-positive-300">{fmt(sumVisible(m => monthlyStats[m]?.collections || 0))}</span>
            </div>
          </div>

          {/* Scenarios Breakdown (Conservative / Expected / Optimistic) */}
          <div className="bg-ink-100/40 dark:bg-ink-950/40 border-t border-ink-200 dark:border-ink-800 divide-y divide-ink-100 dark:divide-ink-800 text-xs">
            {/* Collections split: paid / still expected */}
            {([['received', 'Payments received', 'Collections marked paid'], ['waiting', 'Payments expected', 'Collections not paid yet']] as const).map(([key, label, hint]) => (
              <div key={key} className="flex items-center text-ink-600 dark:text-ink-400">
                <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-ink-50 dark:bg-ink-950 ${FROZEN_EDGE} px-3.5 py-1.5 font-medium border-r-2 border-ink-200 dark:border-ink-700 flex items-center gap-1.5`} title={hint}>
                  {key === 'received' ? <CheckCircle2 size={12} className="text-positive-700 dark:text-positive-400" /> : <Clock size={12} className="text-positive-600 dark:text-positive-400" />}
                  {label}
                </div>
                {monthKeys.map(m => {
                  const v = monthlyStats[m]?.[key] || 0;
                  return (
                    <div key={m} className={`w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 px-3 py-1.5 text-right font-bold ${key === 'received' ? 'text-positive-800 dark:text-positive-300' : 'text-positive-600 dark:text-positive-400'}`}>
                      {v ? fmt(v) : ''}
                    </div>
                  );
                })}
                <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums px-3 py-1.5 text-right font-bold text-ink-800 dark:text-ink-200">{fmt(sumVisible(m => monthlyStats[m]?.[key] || 0))}</div>
              </div>
            ))}

            {/* Conservative */}
            <div className="flex items-center text-ink-600 dark:text-ink-400">
              <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-ink-50 dark:bg-ink-950 ${FROZEN_EDGE} px-3.5 py-1.5 font-medium border-r-2 border-ink-200 dark:border-ink-700`}>
                Conservative (collections only)
              </div>
              {monthKeys.map(m => (
                <div key={m} className="w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 px-3 py-1.5 text-right font-bold text-ink-700 dark:text-ink-300">
                  {fmt(monthlyStats[m]?.conservative || 0)}
                </div>
              ))}
              <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums px-3 py-1.5 text-right font-bold text-ink-800 dark:text-ink-200">{fmt(sumVisible(m => monthlyStats[m]?.conservative || 0))}</div>
            </div>

            {/* Expected */}
            <div className="flex items-center text-accent-700 dark:text-accent-300 bg-accent-50/30 dark:bg-accent-950/20 font-semibold">
              <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-ink-50 dark:bg-ink-950 ${FROZEN_EDGE} px-3.5 py-1.5 border-r-2 border-ink-200 dark:border-ink-700`}>
                Expected (collections + {possibleConversion}% possible)
              </div>
              {monthKeys.map(m => (
                <div key={m} className="w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 px-3 py-1.5 text-right font-bold">
                  {fmt(monthlyStats[m]?.expected || 0)}
                </div>
              ))}
              <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums px-3 py-1.5 text-right font-bold">{fmt(sumVisible(m => monthlyStats[m]?.expected || 0))}</div>
            </div>

            {/* Optimistic */}
            <div className="flex items-center text-ink-600 dark:text-ink-400">
              <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-ink-50 dark:bg-ink-950 ${FROZEN_EDGE} px-3.5 py-1.5 font-medium border-r-2 border-ink-200 dark:border-ink-700`}>
                Optimistic (collections + all possible)
              </div>
              {monthKeys.map(m => (
                <div key={m} className="w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 px-3 py-1.5 text-right font-bold text-ink-700 dark:text-ink-300">
                  {fmt(monthlyStats[m]?.optimistic || 0)}
                </div>
              ))}
              <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums px-3 py-1.5 text-right font-bold text-ink-800 dark:text-ink-200">{fmt(sumVisible(m => monthlyStats[m]?.optimistic || 0))}</div>
            </div>
          </div>

          {/* Outflows / Liabilities Section */}
          <div className="bg-negative-50 dark:bg-negative-950 border-t-2 border-b border-negative-200 dark:border-negative-900 font-semibold text-xs text-negative-800 dark:text-negative-300">
            {/* Frozen with the other row labels so it doesn't scroll away sideways */}
            <div style={{ width: LABEL_W }} className="sticky left-0 z-10 bg-negative-50 dark:bg-negative-950 shadow-[inset_4px_0_0_var(--negative-500)] p-3 flex items-center justify-between gap-3">
              <button
                onClick={() => toggleSection('outflows')}
                aria-expanded={!collapsed.outflows}
                title="Monthly costs, debt and commissions"
                className="flex items-center gap-1.5 min-w-0 hover:text-negative-950 dark:hover:text-negative-100 transition-colors"
              >
                <ChevronRight size={14} className={`shrink-0 transition-transform ${collapsed.outflows ? '' : 'rotate-90'}`} />
                <span className="truncate">Outflows</span>
                <span className="font-medium text-ink-500 dark:text-ink-400">({referralNames.length + outflows.length})</span>
              </button>
              <div className="flex-1" />
              {sectionGroupsToggle('out')}
              <button
                onClick={() => addOutflowLine()}
                className="shrink-0 text-xs text-accent-600 dark:text-accent-400 hover:underline flex items-center gap-1 font-semibold"
              >
                <Plus size={12} />
                Add outflow
              </button>
            </div>
          </div>

          <div className={`divide-y divide-ink-100 dark:divide-ink-800 bg-white dark:bg-ink-900 text-xs ${collapsed.outflows ? 'hidden' : ''}`}>
            {/* Running costs (burn) first and never grouped, then commissions, then the other lines */}
            {renderOutflowSections([{ key: 'out:burn', group: null, items: outflows.filter(o => o.type === 'burn'), showBar: false }])}
            {/* Dynamic Referral Commission Rows */}
            {referralNames.map(personName => {
              const personData = dynamicReferrals[personName];

              return (
                <div key={`referral_${personName}`} className="flex group bg-ink-50/30 dark:bg-ink-900/40 hover:bg-ink-50/60 dark:hover:bg-ink-800/30 transition-colors">
                  <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-white dark:bg-ink-900 ${FROZEN_EDGE} p-3 border-r-2 border-ink-200 dark:border-ink-700 flex items-center justify-between`}>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <UserCheck size={14} className="text-accent-600 dark:text-accent-400" />
                        <span className="font-semibold text-ink-800 dark:text-ink-200">{personName}</span>
                      </div>
                      <div className="text-[10px] text-ink-500 mt-0.5">
                        Auto-calculated referral commission
                      </div>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-accent-50 text-accent-700 dark:bg-accent-950/40 dark:text-accent-300">
                      Auto
                    </span>
                  </div>

                  {monthKeys.map(m => {
                    const entries = (personData.entries[m] || []).filter(e => e.cut);
                    return (
                      <div key={m} className="w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 p-2 flex items-center justify-end">
                        <div className="flex flex-col items-end gap-1 min-w-0 pr-7">
                          {entries.map(e => (
                            <div
                              key={`${e.rowId}_${e.pillId}`}
                              title={`Commission on ${e.rowName}: ${e.label}\n-${fmtExact(e.cut)}\n${e.paid ? 'Paid' : 'Pending payment'}\nCalculated from the collection; change it there`}
                              className={`w-[250px] max-w-full justify-between px-2 py-1 rounded text-xs font-bold border shadow-2xs flex items-center gap-1.5 select-none ${e.paid
                                ? 'bg-negative-700 text-white border-negative-800 dark:bg-negative-800 dark:text-negative-50 dark:border-negative-600'
                                : 'bg-negative-50 text-negative-800 border-negative-200 dark:bg-negative-950/40 dark:text-negative-300 dark:border-negative-800/60'}`}
                            >
                              <button
                                type="button"
                                onClick={() => toggleCommissionPaid(e.rowId, m, e.pillId, personName)}
                                aria-label={e.paid ? 'Mark commission as pending' : 'Mark commission as paid'}
                                title={e.paid ? 'Paid · click to mark as pending' : 'Pending · click to mark as paid'}
                                className={`shrink-0 -ml-0.5 rounded-full ${e.paid ? 'text-white' : 'text-negative-600 dark:text-negative-400 opacity-60 hover:opacity-100'}`}
                              >
                                {e.paid ? <CheckCircle2 size={12} /> : <Circle size={12} />}
                              </button>
                              <span className={`truncate min-w-0 flex-1 text-left font-medium ${e.paid ? 'text-white/90' : 'text-negative-700/90 dark:text-negative-300/90'}`}>{e.rowName}</span>
                              <span className="shrink-0 tabular-nums">-{fmtExact(e.cut)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums p-2 flex items-center justify-end font-bold text-negative-600 dark:text-negative-400">
                    {(() => { const t = sumVisible(m => personData.monthly[m] || 0); return t ? `-${fmt(t)}` : <span className="text-ink-500 dark:text-ink-400 font-medium">0</span>; })()}
                  </div>
                </div>
              );
            })}

            {renderOutflowSections(sectionsOf(outflows.filter(o => o.type !== 'burn'), 'out'))}
          </div>

          {/* Outflow Subtotal */}
          <div className="bg-[color-mix(in_srgb,var(--negative-50)_55%,white)] dark:bg-[color-mix(in_srgb,var(--negative-950)_55%,var(--ink-950))] border-t border-ink-200 dark:border-ink-800 flex font-bold text-xs">
            <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-[color-mix(in_srgb,var(--negative-50)_55%,white)] dark:bg-[color-mix(in_srgb,var(--negative-950)_55%,var(--ink-950))] ${FROZEN_EDGE} p-3 text-ink-700 dark:text-ink-300 border-r-2 border-ink-200 dark:border-ink-700`}>
              Total outflows
            </div>
            {monthKeys.map(m => {
              const outTotal = monthlyStats[m]?.totalOutflows || 0;
              return (
                <div key={m} className="w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 py-2.5 px-3 text-right text-negative-600 dark:text-negative-400">
                  -{fmt(outTotal)}
                </div>
              );
            })}
            <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums py-2.5 px-3 text-right text-negative-600 dark:text-negative-400">-{fmt(sumVisible(m => monthlyStats[m]?.totalOutflows || 0))}</div>
          </div>
          <div className="bg-ink-100/40 dark:bg-ink-950/40 border-t border-ink-200 dark:border-ink-800 divide-y divide-ink-100 dark:divide-ink-800 text-xs">
            {([['outPaid', 'Payments made', 'Expenses and commissions marked paid (running costs not included)'], ['outPending', 'Payments pending', 'Expenses and commissions not paid yet (running costs not included)']] as const).map(([key, label, hint]) => (
              <div key={key} className="flex items-center text-ink-600 dark:text-ink-400">
                <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-ink-50 dark:bg-ink-950 ${FROZEN_EDGE} px-3.5 py-1.5 font-medium border-r-2 border-ink-200 dark:border-ink-700 flex items-center gap-1.5`} title={hint}>
                  {key === 'outPaid' ? <CheckCircle2 size={12} className="text-negative-700 dark:text-negative-400" /> : <Clock size={12} className="text-negative-600 dark:text-negative-400" />}
                  {label}
                </div>
                {monthKeys.map(m => {
                  const v = monthlyStats[m]?.[key] || 0;
                  return (
                    <div key={m} className={`w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 px-3 py-1.5 text-right font-bold ${key === 'outPaid' ? 'text-negative-800 dark:text-negative-300' : 'text-negative-600 dark:text-negative-400'}`}>
                      {v ? `-${fmt(v)}` : ''}
                    </div>
                  );
                })}
                <div className="w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums px-3 py-1.5 text-right font-bold text-ink-800 dark:text-ink-200">{(() => { const t = sumVisible(m => monthlyStats[m]?.[key] || 0); return t ? `-${fmt(t)}` : ''; })()}</div>
              </div>
            ))}
          </div>

          {/* Net Cash & Closing Bank Runway Footer */}
          <div className="bg-ink-50 dark:bg-ink-950 border-t-2 border-ink-200 dark:border-ink-800 text-xs">
            {/* Monthly Net Delta */}
            <div className="flex items-center font-bold">
              <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-ink-50 dark:bg-ink-950 ${FROZEN_EDGE} p-3.5 border-r-2 border-ink-200 dark:border-ink-700 text-ink-800 dark:text-ink-200`}>
                Net cash flow (collections − outflows)
              </div>
              {monthKeys.map(m => {
                const delta = monthlyStats[m]?.netDelta || 0;
                return (
                  <div 
                    key={m} 
                    className={`w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 p-3 text-right text-sm ${
                      delta >= 0 ? 'text-positive-600 dark:text-positive-400' : 'text-negative-600 dark:text-negative-400'
                    }`}
                  >
                    {delta >= 0 ? '+' : ''}{fmt(delta)}
                  </div>
                );
              })}
              {(() => {
                const net = sumVisible(m => monthlyStats[m]?.netDelta || 0);
                return (
                  <div className={`w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums p-3 text-right text-sm ${net >= 0 ? 'text-positive-600 dark:text-positive-400' : 'text-negative-600 dark:text-negative-400'}`} title="Net cash flow over the visible months">
                    {net >= 0 ? '+' : ''}{fmt(net)}
                  </div>
                );
              })()}
            </div>

            {/* Closing Runway in Banks */}
            <div className="flex items-center font-bold bg-white dark:bg-ink-900 border-t border-ink-200 dark:border-ink-800">
              <div style={{ width: LABEL_W }} className={`shrink-0 sticky left-0 z-10 bg-ink-50 dark:bg-ink-950 ${FROZEN_EDGE} p-4 border-r-2 border-ink-200 dark:border-ink-700 flex items-center gap-2 text-ink-900 dark:text-ink-100 text-sm`}>
                <Landmark size={16} className="text-accent-600 dark:text-accent-400" />
                <span>Closing bank cash</span>
              </div>
              {monthKeys.map(m => {
                const closing = monthlyStats[m]?.closingCash ?? null;
                const isDeficit = closing !== null && closing < 0;

                return (
                  <div 
                    key={m} 
                    className={`w-[360px] shrink-0 border-r-2 border-ink-200 dark:border-ink-700 last:border-r-0 p-4 text-right text-base font-extrabold ${
                      isDeficit ? 'text-negative-600 dark:text-negative-400 bg-negative-50/40 dark:bg-negative-950/30' : 'text-accent-700 dark:text-accent-300'
                    }`}
                  >
                    {closing === null ? <span className="text-ink-400 dark:text-ink-500 font-semibold" title="Before the opening balance month">—</span> : fmt(closing)}
                    {m === openingMonthKey && startingBankBalance !== 0 && (
                      <div className="mt-0.5 text-[11px] font-medium text-ink-500 dark:text-ink-400" title="Opening bank cash added at the start of this month">
                        {startingBankBalance > 0 ? '+' : '−'}{fmt(Math.abs(startingBankBalance))} opening bank cash
                      </div>
                    )}
                  </div>
                );
              })}
              {(() => {
                const last = monthlyStats[monthKeys[monthKeys.length - 1]]?.closingCash ?? null;
                return (
                  <div className={`w-[360px] shrink-0 bg-ink-100/60 dark:bg-ink-900/70 tabular-nums p-4 text-right text-base font-extrabold ${last !== null && last < 0 ? 'text-negative-600 dark:text-negative-400' : 'text-accent-700 dark:text-accent-300'}`} title="Bank cash at the end of the last visible month">
                    {last === null ? '—' : fmt(last)}
                  </div>
                );
              })()}
            </div>
          </div>
        </Card>
      </div>

      {/* Pill Modal */}
      <EditPillModal
        isOpen={pillModalOpen}
        pill={editingPill}
        stage={activeCellLocation?.stage || 'possible'}
        onSave={handleSavePill}
        onDelete={handleDeletePill}
        onClose={() => setPillModalOpen(false)}
        defaultShares={(() => { const r = rows.find(x => x.id === activeCellLocation?.rowId); return r?.projectId ? projectShares[r.projectId] : undefined; })()}
        peopleSuggestions={[...new Set([...referralNames, ...Object.values(projectShares).flat().map(s => s.name)])]}
        {...(() => {
          const row = rows.find(r => r.id === activeCellLocation?.rowId);
          if (!row || !editingPill || !activeCellLocation) return { linkInfo: null, lockStage: null };
          if (activeCellLocation.stage === 'invoicing') {
            const l = linkedEntry(row, editingPill.id);
            return {
              lockStage: 'invoice' as const,
              linkInfo: l ? `${l.stage === 'collections' ? 'Collection' : 'Possible'} in ${formatMonthLabel(l.month)}${l.stage === 'collections' ? (l.pill.paid ? ' · paid' : ' · waiting for payment') : ''}` : 'Drag this invoice onto Possible or Collections to expect its payment',
            };
          }
          const inv = invoiceOf(row, editingPill.invoiceId);
          return {
            lockStage: inv ? ('entry' as const) : null,
            linkInfo: inv ? `Copy of invoice “${inv.pill.label}” · ${formatMonthLabel(inv.month)}${Math.abs(inv.pill.amount - editingPill.amount) >= 1 ? ` · invoice amount ${fmt(inv.pill.amount)}` : ''}` : 'No invoice linked',
          };
        })()}
      />

      {/* Deleting an invoice that has a Possible / Collections copy */}
      {deleteInvoicePlan && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-ink-900/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-ink-900 border border-ink-200 dark:border-ink-800 rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-ink-900 dark:text-ink-100">Delete invoice</h2>
              <p className="text-sm text-ink-600 dark:text-ink-300 mt-1">
                This invoice has a copy in {deleteInvoicePlan.linked.stage === 'collections' ? 'Collections' : 'Possible'} ({formatMonthLabel(deleteInvoicePlan.linked.month)}). Delete that too?
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <SecondaryButton type="button" onClick={() => setDeleteInvoicePlan(null)}>Cancel</SecondaryButton>
              <SecondaryButton type="button" onClick={() => applyDeleteInvoice(false)}>Keep the copy</SecondaryButton>
              <PrimaryButton type="button" onClick={() => applyDeleteInvoice(true)}>Delete both</PrimaryButton>
            </div>
          </div>
        </div>
      )}

      {/* Link existing entries to their invoices */}
      {linkReviewOpen && (
        <LinkReviewModal suggestions={linkSuggestions} fmt={fmt} monthLabel={formatMonthLabel} onApply={applyLinks} onClose={() => setLinkReviewOpen(false)} />
      )}

      {/* Add Row Modal */}
      <AddRowModal
        isOpen={addRowModalOpen}
        onAdd={newRow => setRows(prev => [...prev, newRow])}
        onClose={() => setAddRowModalOpen(false)}
        defaultGroupId={addRowGroupId}
        groups={groups}
        onCreateGroup={g => setGroups(prev => [...prev, g])}
      />

      <OutflowPillModal
        isOpen={!!outflowPillEdit}
        lineName={outflows.find(o => o.id === outflowPillEdit?.itemId)?.name || ''}
        monthLabel={outflowPillEdit ? formatMonthLabel(outflowPillEdit.month) : ''}
        pill={outflowPillEdit?.pill || null}
        isNew={outflowPillEdit?.isNew}
        onSave={p => { if (outflowPillEdit) saveOutflowPill(outflowPillEdit.itemId, outflowPillEdit.month, p); }}
        onDelete={id => { if (outflowPillEdit) deleteOutflowPill(outflowPillEdit.itemId, outflowPillEdit.month, id); }}
        onClose={() => setOutflowPillEdit(null)}
      />

      <ManageGroupsModal
        isOpen={manageGroupsOpen}
        groups={groups}
        usage={groupUsage}
        onChange={handleGroupsChange}
        onClose={() => setManageGroupsOpen(false)}
      />

      {/* Edit Row Modal */}
      <EditRowModal
        isOpen={!!editingRow}
        row={editingRow}
        groups={groups}
        onCreateGroup={g => setGroups(prev => [...prev, g])}
        onSave={updatedRow => {
          setRows(prev => prev.map(r => r.id === updatedRow.id ? updatedRow : r));
          setEditingRow(null);
        }}
        onDelete={rowId => {
          setRows(prev => prev.filter(r => r.id !== rowId));
          setEditingRow(null);
        }}
        onClose={() => setEditingRow(null)}
      />

      {/* Reset row confirmation: only shown when the reset would change something */}
      <ConfirmModal
        isOpen={!!resetPlan}
        title="Reset row?"
        message={resetPlan
          ? resetPlan.row.projectId
            ? `"${resetPlan.row.name}" differs from its fee proposal in ${resetPlan.changed + (resetPlan.costLine?.changed || 0)} invoice or expense amount${resetPlan.changed + (resetPlan.costLine?.changed || 0) === 1 ? '' : 's'} (manual edits, moves, copies or a changed proposal). Resetting replaces this row's invoices with the proposal's milestones${resetPlan.costLine ? ', and its project expenses line with the current direct costs and external team' : ''}. Possible and Collections entries, and what's marked paid, stay. This can't be undone.`
            : `Clear all ${resetPlan.changed} amount${resetPlan.changed === 1 ? '' : 's'} in "${resetPlan.row.name}"? This can't be undone.`
          : ''}
        confirmText="Reset row"
        onConfirm={applyResetPlan}
        onCancel={() => setResetPlan(null)}
      />

      {/* Sync Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmSyncOpen}
        title="Sync from projects"
        message="Adds a row for each Active or Proposed project that isn't in the forecast yet, with each payment milestone as an invoice in the month its phase reaches it. Active projects also get a project expenses line in Outflows, grouped under Project expenses: consultants and external team at the end of each phase, other direct costs spread over the phase. Existing rows and lines aren't changed."
        confirmText="Sync now"
        onConfirm={handleSyncFromProjects}
        onCancel={() => setConfirmSyncOpen(false)}
      />

      {/* Delete Row Confirmation */}
      <ConfirmModal
        isOpen={!!deleteRowTarget}
        title="Delete row"
        message="Are you sure you want to delete this workstream row and all its forecast entries?"
        confirmText="Delete"
        onConfirm={() => {
          if (deleteRowTarget) {
            setRows(prev => prev.filter(r => r.id !== deleteRowTarget));
            setDeleteRowTarget(null);
          }
        }}
        onCancel={() => setDeleteRowTarget(null)}
      />
    </div>
  );
}
