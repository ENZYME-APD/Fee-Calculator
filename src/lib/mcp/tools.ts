import { adminDb } from '@/lib/firebase/admin';
import {
  Allocation, ForecastOutflowItem, ForecastPill, ForecastProfile, OverheadsProfile, Payment, Phase, Project,
  ProjectCost, TeamCategory, TeamMember,
} from '@/lib/firebase/schema';
import { computePhaseCost, computeProjectFinancials, feeMultiplierFor } from '@/lib/utils/projectFinancials';
import { getAllocationRate } from '@/lib/utils/allocationCost';
import { paymentAmount, paymentPercent } from '@/lib/utils/payments';
import { McpContext } from './auth';
import { readEntries } from '@/lib/activityServer';
import { pillShares } from '@/lib/forecast/collections';
import { listChanges } from './changes';
import { buildChecklist, countsInCash, monthCollections, rateFor, runningForMonth } from '@/lib/payments/checklist';

// Read-only tools for the AI connection. Every query is scoped to the caller's company, and the
// same visibility rules as the app apply: salaries, hourly rates, overheads and the cash-flow
// forecast are for admins only.

export class ToolError extends Error {}

type Json = Record<string, unknown>;

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  inputSchema: Json;
  adminOnly?: boolean;
  writes?: boolean; // changes data: only offered when the credential and role allow changes
  run: (args: Json, ctx: McpContext, data: CompanyData) => Promise<unknown>;
}

// ---------- data loading (one request = one snapshot of the company) ----------

export class CompanyData {
  private cache = new Map<string, Promise<unknown[]>>();
  constructor(private companyId: string) {}

  private all<T>(collection: string): Promise<T[]> {
    if (!this.cache.has(collection)) {
      this.cache.set(collection, adminDb!
        .collection(collection)
        .where('companyId', '==', this.companyId)
        .get()
        .then(s => s.docs.map(d => ({ ...d.data(), id: d.id }))));
    }
    return this.cache.get(collection) as Promise<T[]>;
  }

  projects = () => this.all<Project>('projects');
  phases = () => this.all<Phase>('phases');
  allocations = () => this.all<Allocation>('allocations');
  projectCosts = () => this.all<ProjectCost>('projectCosts');
  payments = () => this.all<Payment>('payments');
  members = () => this.all<TeamMember>('teamMembers');
  categories = () => this.all<TeamCategory>('categories');
  async overheads(): Promise<OverheadsProfile | null> {
    return ((await this.all<OverheadsProfile>('overheadsProfile'))[0]) || null;
  }
  async forecast(): Promise<ForecastProfile | null> {
    return ((await this.all<ForecastProfile>('forecastProfile'))[0]) || null;
  }
}

// ---------- helpers ----------

export const round = (n: number) => Math.round(n * 100) / 100;
export const isoDate = (ts?: number) => (ts ? new Date(ts).toISOString().slice(0, 10) : null);
export const byOrder = <T extends { order?: number }>(a: T, b: T) => (a.order ?? 0) - (b.order ?? 0);

export function str(args: Json, key: string): string | undefined {
  const v = args[key];
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}
export function bool(args: Json, key: string, fallback: boolean): boolean {
  return typeof args[key] === 'boolean' ? (args[key] as boolean) : fallback;
}
export function int(args: Json, key: string, fallback: number, min: number, max: number): number {
  const v = Number(args[key]);
  return Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
}

export async function projectBundle(data: CompanyData, project: Project) {
  const [phases, allocations, costs, members, payments] = await Promise.all([
    data.phases(), data.allocations(), data.projectCosts(), data.members(), data.payments(),
  ]);
  const p = {
    phases: phases.filter(x => x.projectId === project.id).sort(byOrder),
    allocations: allocations.filter(x => x.projectId === project.id),
    costs: costs.filter(x => x.projectId === project.id),
    payments: payments.filter(x => x.projectId === project.id).sort(byOrder),
    members,
  };
  const fin = computeProjectFinancials(project, p.phases, p.allocations, p.costs, members);
  return { ...p, fin };
}

export async function findProject(data: CompanyData, ref: string): Promise<Project> {
  const projects = await data.projects();
  const exact = projects.find(p => p.id === ref) || projects.find(p => p.name.toLowerCase() === ref.toLowerCase());
  if (exact) return exact;
  const matches = projects.filter(p => p.name.toLowerCase().includes(ref.toLowerCase()));
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    throw new ToolError(`More than one project matches "${ref}": ${matches.map(m => `${m.name} (${m.id})`).join('; ')}. Use the project id.`);
  }
  throw new ToolError(`No project matches "${ref}". Call list_projects to see the names and ids.`);
}

export function monthKey(offsetFrom: string, offset: number): string {
  const [y, m] = offsetFrom.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
export const monthIndex = (k: string) => { const [y, m] = k.split('-').map(Number); return y * 12 + m - 1; };
export const currentMonth = () => { const d = new Date(); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };

// Mirrors the forecast page: a linked line (the fixed operational burn by default) uses the live
// Team resources + Overheads figure; other lines use the month's expenses, else the every-month amount.
export function isLinkedLine(item: ForecastOutflowItem) { return item.linkedToOverheads ?? item.id === 'burn_base'; }
function outflowAmount(item: ForecastOutflowItem, m: string, linkedMonthly: number): number {
  let base: number;
  if (isLinkedLine(item)) base = linkedMonthly;
  else {
    const pills = item.monthlyPills?.[m];
    base = pills && pills.length
      ? pills.reduce((s, p) => s + (p.amount || 0), 0)
      : item.monthlyAmounts?.[m] ?? item.defaultMonthlyAmount ?? 0;
  }
  return base + (item.monthlyAdjustments?.[m] ?? 0);
}

export async function runningCosts(data: CompanyData) {
  const [members, categories, overheads] = await Promise.all([data.members(), data.categories(), data.overheads()]);
  const external = new Set(categories.filter(c => c.type === 'external').map(c => c.id));
  const salaries = Math.round(members.filter(m => !m.category || !external.has(m.category)).reduce((s, m) => s + (m.salary || 0), 0));
  const overheadItems = Math.round((overheads?.categories || []).flatMap(c => c.items || []).filter(i => i.isActive !== false).reduce((s, i) => s + (i.yearlyCost || 0), 0) / 12);
  return { salaries, overheads: overheadItems, total: salaries + overheadItems };
}

// ---------- tools ----------

export const TOOLS: ToolDef[] = [
  {
    name: 'get_company_overview',
    title: 'Company overview',
    description: 'Start here. Returns the company name, currency, your role, what you can see, and the pipeline: number of projects and total fee by status (Draft, Proposed, Active, Completed, Lost).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: async (_args, ctx, data) => {
      const projects = (await data.projects()).filter(p => !p.isTemplate);
      const byStatus: Record<string, { projects: number; total_fee: number }> = {};
      for (const p of projects) {
        const { fin } = await projectBundle(data, p);
        const s = p.status || 'Draft';
        byStatus[s] = byStatus[s] || { projects: 0, total_fee: 0 };
        byStatus[s].projects += 1;
        byStatus[s].total_fee = round(byStatus[s].total_fee + fin.totalFee);
      }
      return {
        company: ctx.company.name,
        currency: ctx.company.currency || 'USD',
        area_unit: ctx.company.areaUnit || 'sqm',
        your_role: ctx.isAdmin ? 'admin' : ctx.role,
        pipeline_by_status: byStatus,
        templates: (await data.projects()).filter(p => p.isTemplate).length,
        visibility: ctx.isAdmin
          ? 'Admin: you can see salaries, hourly rates, overheads and the cash-flow forecast.'
          : 'Salaries, hourly rates, overheads and the cash-flow forecast are only visible to admins.',
      };
    },
  },
  {
    name: 'list_projects',
    title: 'List projects',
    description: 'Lists projects (fee proposals) with status, start date, total cost, total fee, margin and hours. Optionally filter by status, or list templates instead.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Only projects with this status: Draft, Proposed, Active, Completed or Lost.' },
        templates: { type: 'boolean', description: 'List project templates instead of projects. Default false.' },
      },
      additionalProperties: false,
    },
    run: async (args, ctx, data) => {
      const status = str(args, 'status')?.toLowerCase();
      const templates = bool(args, 'templates', false);
      const list = (await data.projects())
        .filter(p => !!p.isTemplate === templates)
        .filter(p => !status || (p.status || 'Draft').toLowerCase() === status);
      const rows = [];
      for (const p of list) {
        const b = await projectBundle(data, p);
        rows.push({
          id: p.id,
          name: p.name,
          status: p.status || 'Draft',
          start_date: isoDate(p.startDate),
          area: p.area ?? null,
          phases: b.phases.length,
          total_hours: round(b.allocations.filter(a => b.phases.some(ph => ph.id === a.phaseId)).reduce((s, a) => s + (a.hours || 0), 0)),
          total_cost: round(b.fin.totalCost),
          total_fee: round(b.fin.totalFee),
          margin_percent: b.fin.profitMarginPercent,
          fixed_fee: b.fin.isFixedFee,
        });
      }
      rows.sort((a, b) => (b.start_date || '').localeCompare(a.start_date || ''));
      return {
        currency: ctx.company.currency || 'USD',
        count: rows.length,
        total_fee: round(rows.reduce((s, r) => s + r.total_fee, 0)),
        projects: rows,
      };
    },
  },
  {
    name: 'get_project',
    title: 'Project details',
    description: 'Full breakdown of one project: phases with duration, hours, cost and fee; who is allocated to each phase; direct costs; the payment schedule with amounts; and totals. Accepts the project id or its name (or part of it).',
    inputSchema: {
      type: 'object',
      properties: { project: { type: 'string', description: 'Project id or name.' } },
      required: ['project'],
      additionalProperties: false,
    },
    run: async (args, ctx, data) => {
      const ref = str(args, 'project');
      if (!ref) throw new ToolError('Give a project id or name.');
      const project = await findProject(data, ref);
      const b = await projectBundle(data, project);
      const mult = feeMultiplierFor(project, b.fin.totalCost);
      const memberById = new Map(b.members.map(m => [m.id, m]));

      const phases = b.phases.map(ph => {
        const allocs = b.allocations.filter(a => a.phaseId === ph.id);
        const cost = computePhaseCost(ph.id!, b.allocations, b.costs, b.members);
        return {
          id: ph.id,
          name: ph.name,
          duration_weeks: ph.durationWeeks,
          hours: round(allocs.reduce((s, a) => s + (a.hours || 0), 0)),
          cost: round(cost),
          fee: round(cost * mult),
          team: allocs.map(a => {
            const m = memberById.get(a.memberId);
            const row: Json = { member: m?.name || 'Removed member', position: m?.position || null, hours: round(a.hours || 0) };
            if (ctx.isAdmin) {
              const rate = getAllocationRate(a, m);
              row.cost_per_hour = round(rate);
              row.cost = round(rate * (a.hours || 0));
            }
            return row;
          }),
          direct_costs: b.costs.filter(c => c.phaseId === ph.id).map(c => ({
            name: c.name, type: c.type, quantity: c.quantity, unit_cost: round(c.unitCost), total: round(c.quantity * c.unitCost),
          })),
          ...(ph.description ? { description: ph.description } : {}),
          ...(ph.deliverables ? { deliverables: ph.deliverables } : {}),
        };
      });

      const phaseName = new Map(b.phases.map(ph => [ph.id, ph.name]));
      const schedule = b.payments.map(p => ({
        name: p.name,
        phase: p.phaseId ? phaseName.get(p.phaseId) || null : null,
        percent: round(paymentPercent(p, b.fin.totalFee)),
        amount: round(paymentAmount(p, b.fin.totalFee)),
        fixed_amount: typeof p.amount === 'number',
        ...(p.amountContract && project.contractCurrency ? { amount_contract: p.amountContract } : {}),
      }));
      const scheduled = schedule.reduce((s, p) => s + p.amount, 0);

      return {
        id: project.id,
        name: project.name,
        status: project.status || 'Draft',
        description: project.description || null,
        start_date: isoDate(project.startDate),
        area: project.area ?? null,
        currency: ctx.company.currency || 'USD',
        proposal_details: project.proposal ? {
          client: project.proposal.client || null, attn_name: project.proposal.attnName || null, attn_title: project.proposal.attnTitle || null,
          client_address: project.proposal.clientAddress || null, country: project.proposal.country || null,
          ref: project.proposal.ref || null, revision: project.proposal.revision || null, issue_date: isoDate(project.proposal.issueDate),
          validity_days: project.proposal.validityDays ?? null, signatory_name: project.proposal.signatoryName || null, signatory_title: project.proposal.signatoryTitle || null,
        } : null,
        totals: {
          total_cost: round(b.fin.totalCost),
          total_fee: round(b.fin.totalFee),
          profit: round(b.fin.profitMarginAmount),
          margin_percent: b.fin.profitMarginPercent,
          fixed_fee: b.fin.isFixedFee,
          total_hours: round(phases.reduce((s, p) => s + p.hours, 0)),
          duration_weeks: phases.reduce((s, p) => s + (p.duration_weeks || 0), 0),
        },
        contract_currency: project.contractCurrency && (project.contractRate || 0) > 0 ? {
          code: project.contractCurrency,
          rate: project.contractRate,
          note: `Amounts above are in ${ctx.company.currency || 'USD'}; divide by the rate for ${project.contractCurrency}.`,
          fixed_fee: b.fin.isFixedFee ? (project.fixedFeeContract ?? round(project.fixedFee! / project.contractRate!)) : null,
          total_fee: round(b.fin.totalFee / project.contractRate!),
        } : null,
        phases,
        payment_schedule: schedule,
        payment_schedule_check: {
          scheduled_amount: round(scheduled),
          unscheduled_amount: round(b.fin.totalFee - scheduled),
          scheduled_percent: round(b.fin.totalFee > 0 ? (scheduled / b.fin.totalFee) * 100 : 0),
        },
        ...(ctx.isAdmin ? {} : { note: 'Hourly rates per person are only shown to admins.' }),
      };
    },
  },
  {
    name: 'list_team',
    title: 'Team',
    description: 'Lists the team: name, position, category and whether internal or external. Admins also get monthly salary, overheads, cost per hour and non-billable share.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: async (_args, ctx, data) => {
      const [members, categories] = await Promise.all([data.members(), data.categories()]);
      const cat = new Map(categories.map(c => [c.id, c]));
      return {
        currency: ctx.company.currency || 'USD',
        count: members.length,
        members: members.map(m => {
          const c = m.category ? cat.get(m.category) : undefined;
          const row: Json = {
            name: m.name,
            position: m.position,
            category: c?.name || null,
            group: c?.type === 'external' ? 'external' : 'internal',
            type: m.type,
          };
          if (ctx.isAdmin) {
            row.monthly_salary = round(m.salary || 0);
            row.monthly_overheads = round(m.overheads || 0);
            row.cost_per_hour = round(m.costPerHour || 0);
            row.non_billable_percent = m.nonBillablePercentage ?? 0;
          }
          return row;
        }),
      };
    },
  },
  {
    name: 'get_overheads',
    title: 'Overheads',
    description: 'Admins only. The overheads model: yearly cost of each overhead item by category, income target, working hours per year, and the monthly running cost (internal salaries plus overheads) used in the cash-flow forecast.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    adminOnly: true,
    run: async (_args, ctx, data) => {
      const o = await data.overheads();
      const rc = await runningCosts(data);
      const categories = (o?.categories || []).map(c => ({
        name: c.name,
        yearly_total: round((c.items || []).filter(i => i.isActive !== false).reduce((s, i) => s + (i.yearlyCost || 0), 0)),
        items: (c.items || []).map(i => ({ name: i.name, yearly_cost: round(i.yearlyCost || 0), active: i.isActive !== false, schedule: i.schedule || 'monthly', ...(i.payMonth ? { pay_month: i.payMonth } : {}), paid_via: i.paidVia || (i.schedule === 'budget' ? 'card' : 'bank') })),
      }));
      return {
        currency: ctx.company.currency || 'USD',
        yearly_overheads: round(categories.reduce((s, c) => s + c.yearly_total, 0)),
        yearly_income_target: o?.yearlyIncomeTarget ?? null,
        working_hours_per_year: o?.workingHoursPerYear ?? null,
        overhead_per_person: o?.calculatedOverheadPerPerson ?? null,
        monthly_running_cost: { internal_salaries: rc.salaries, overheads: rc.overheads, total: rc.total },
        categories,
      };
    },
  },
  {
    name: 'get_payments_checklist',
    title: 'Payments checklist',
    description: 'Admins only, custom plan. The month\'s payments checklist from the Payments page: salaries (split by payer), fixed costs (overheads / 12), forecast expenses and commissions, and payments added by hand, each with amount, payer, paid so far and what is left; totals per payer, and cash at the start, now and at the end of the month (company-cash payers only).',
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'string', description: 'YYYY-MM. Default: the current month.' } },
      additionalProperties: false,
    },
    adminOnly: true,
    run: async (args, ctx, data) => {
      if (!(ctx.company as { features?: { payments?: boolean } }).features?.payments) throw new ToolError('The payments checklist is not switched on for this company.');
      const forecast = await data.forecast();
      if (!forecast) throw new ToolError('This company has not set up the Financial forecast yet.');
      const month = str(args, 'month') || currentMonth();
      if (!/^\d{4}-\d{2}$/.test(month)) throw new ToolError('month must look like 2026-12.');
      const [members, categories, overheads] = await Promise.all([data.members(), data.categories(), data.overheads()]);
      const sections = buildChecklist({ month, members, categories, overheads, forecast });
      const payers = forecast.paymentsSetup?.payers || [];
      const name = (id?: string) => payers.find(p => p.id === id)?.name || null;
      const lines = sections.flatMap(s => s.lines);
      const inCash = lines.filter(l => countsInCash(payers, l.payerId));
      const sum = (list: typeof lines, f: (l: (typeof lines)[number]) => number) => round(list.reduce((t, l) => t + f(l), 0));
      const col = monthCollections(forecast, month);
      const pm = forecast.payments?.[month] || {};
      const baseCur = ctx.company.currency || 'USD';
      const fromAccounts = payers.filter(p => p.inCash && pm.balances?.[p.id] !== undefined)
        .map(p => (pm.balances![p.id]) * (rateFor(forecast, month, p.currency || baseCur, baseCur) ?? NaN));
      const bank = fromAccounts.length && fromAccounts.every(Number.isFinite) ? round(fromAccounts.reduce((t, v) => t + v, 0))
        : pm.bankCash ?? (month === forecast.openingMonthKey ? forecast.startingBankBalance : undefined);
      const now = bank !== undefined ? round(bank + col.received - sum(inCash, l => l.paidAmount)) : null;
      return {
        month,
        currency: ctx.company.currency || 'USD',
        bank_cash_at_start: bank ?? null,
        collections_received: round(col.received),
        collections_expected: round(col.expected),
        paid: sum(lines, l => l.paidAmount),
        still_to_pay: sum(lines, l => l.remaining),
        cash_now: now,
        cash_end_of_month: now !== null ? round(now + col.expected - sum(inCash, l => l.remaining)) : null,
        by_payer: payers.map(p => {
          const cur = p.currency || ctx.company.currency || 'USD';
          const rate = rateFor(forecast, month, cur, ctx.company.currency || 'USD');
          const paid = sum(lines.filter(l => l.payerId === p.id), l => l.paidAmount);
          const left = sum(lines.filter(l => l.payerId === p.id), l => l.remaining);
          const start = pm.balances?.[p.id];
          return {
            payer: p.name, currency: cur, company_cash: p.inCash, rate_to_company_currency: rate ?? null,
            balance_at_start: start ?? null, paid, still_to_pay: left,
            balance_left_after_paying: start !== undefined && rate ? round(start - (paid + left) / rate) : null,
          };
        }),
        sections: sections.map(s => ({
          section: s.title,
          lines: s.lines.map(l => ({
            name: l.name, detail: l.detail || null, amount: l.amount, payer: name(l.payerId), paid: l.paid,
            paid_so_far: l.paidAmount, left: l.remaining, ...(l.movedTo ? { moved_to: l.movedTo } : {}), source: l.kind,
          })),
        })),
      };
    },
  },
  {
    name: 'get_cash_flow_forecast',
    title: 'Cash-flow forecast',
    description: 'Admins only. Month-by-month cash flow from the Financial forecast page. Inflows: invoiced (the invoicing schedule, not cash), possible (likely work, weighted by the conversion %), collections (cash in; payments_received are collections marked paid, payments_expected the rest). In the opening month only expected collections add to the opening bank cash, which already holds what was received; likewise only pending expenses come off it (payments_made are expenses and commissions marked paid, payments_pending the rest; the running-costs line is not tracked). Possible / collections entries copied from an invoice carry its invoice_entry_id. Outflows: the fixed operational burn (salaries plus overheads in the months they are paid, the company card bill and repeating payments from the Payments page), other expense lines and referral commissions. Returns expected and optimistic inflow, net cash movement and closing bank cash per month. Optionally includes the amount of every line, with the entry ids the forecast-editing tools use.',
    inputSchema: {
      type: 'object',
      properties: {
        from_month: { type: 'string', description: 'First month, YYYY-MM. Default: the current month.' },
        months: { type: 'integer', description: 'Number of months, 1–36. Default 12.' },
        include_lines: { type: 'boolean', description: 'Also return each inflow and outflow line per month. Default false.' },
      },
      additionalProperties: false,
    },
    adminOnly: true,
    run: async (args, ctx, data) => {
      const profile = await data.forecast();
      if (!profile) throw new ToolError('This company has not set up the Financial forecast yet.');
      const from = str(args, 'from_month') || currentMonth();
      if (!/^\d{4}-\d{2}$/.test(from)) throw new ToolError('from_month must look like 2026-11.');
      const count = int(args, 'months', 12, 1, 36);
      const includeLines = bool(args, 'include_lines', false);
      const rc = await runningCosts(data);
      const [overheadsDoc, teamMembers, teamCats] = await Promise.all([data.overheads(), data.members(), data.categories()]);
      const runningCache = new Map<string, number>();
      const running = (m: string) => {
        if (!runningCache.has(m)) runningCache.set(m, runningForMonth({ month: m, currentMonth: currentMonth(), members: teamMembers, categories: teamCats, overheads: overheadsDoc, forecast: profile }).total);
        return runningCache.get(m)!;
      };
      const weight = (profile.possibleConversionPercent ?? 50) / 100;
      const opening = profile.openingMonthKey || profile.startMonthKey || currentMonth();
      const rows = profile.rows || [];
      const outflows = profile.outflows || [];
      const groupName = new Map((profile.groups || []).map(g => [g.id, g.name]));

      const sumStage = (m: string, stage: 'possible' | 'invoicing' | 'collections') =>
        rows.reduce((s, r) => s + (r.cells?.[m]?.[stage] || []).reduce((t, p) => t + (p.amount || 0), 0), 0);
      const referrals = (m: string) => {
        const out: Record<string, number> = {};
        rows.forEach(r => (r.cells?.[m]?.collections || []).forEach(p => {
          pillShares(p).forEach(r => { out[r.name] = (out[r.name] || 0) + Math.round(p.amount * (r.percent / 100)); });
        }));
        return out;
      };
      const totals = (m: string) => {
        const collections = sumStage(m, 'collections');
        const possible = sumStage(m, 'possible');
        const lines = outflows.reduce((s, o) => s + outflowAmount(o, m, running(m)), 0);
        const ref = Object.values(referrals(m)).reduce((s, v) => s + v, 0);
        const received = rows.reduce((s, r) => s + (r.cells?.[m]?.collections || []).filter(p => p.paid).reduce((t, p) => t + (p.amount || 0), 0), 0);
        // Expenses and commissions paid out (the running-costs line isn't tracked)
        let paidOut = 0;
        outflows.forEach(o => { if (o.type !== 'burn' && !isLinkedLine(o)) (o.monthlyPills?.[m] || []).forEach(p => { if (p.paid) paidOut += p.amount || 0; }); });
        rows.forEach(r => (r.cells?.[m]?.collections || []).forEach(p => pillShares(p).forEach(sh => { if (p.commissionPaid?.includes(sh.name)) paidOut += Math.round(p.amount * (sh.percent / 100)); })));
        const pendingOut = outflows.filter(o => o.type !== 'burn' && !isLinkedLine(o)).reduce((s, o) => s + outflowAmount(o, m, running(m)), 0) + ref - paidOut;
        // The opening balance already holds this month's paid collections and paid expenses
        const cashIn = m === opening ? collections - received : collections;
        const cashOut = m === opening ? lines + ref - paidOut : lines + ref;
        return { invoiced: sumStage(m, 'invoicing'), possible, collections, received, waiting: collections - received, outflows: lines + ref, paidOut, pendingOut, net: cashIn - cashOut };
      };

      // Closing cash runs from the opening balance at the opening month, like the page
      const last = monthKey(from, count - 1);
      const start = monthIndex(opening) < monthIndex(from) ? opening : from;
      const closing: Record<string, number | null> = {};
      let cash = profile.startingBankBalance || 0;
      for (let i = 0; i <= monthIndex(last) - monthIndex(start); i++) {
        const m = monthKey(start, i);
        if (monthIndex(m) >= monthIndex(opening)) { cash += totals(m).net; closing[m] = round(cash); }
        else closing[m] = null;
      }

      const months = [];
      for (let i = 0; i < count; i++) {
        const m = monthKey(from, i);
        const t = totals(m);
        const row: Json = {
          month: m,
          invoiced: round(t.invoiced),
          possible: round(t.possible),
          collections: round(t.collections),
          payments_received: round(t.received),
          payments_expected: round(t.waiting),
          expected_inflow: Math.round(t.collections + t.possible * weight),
          optimistic_inflow: round(t.collections + t.possible),
          outflows: round(t.outflows),
          payments_made: round(t.paidOut),
          payments_pending: round(t.pendingOut),
          net_cash: round(t.net),
          closing_bank_cash: closing[m] ?? null,
        };
        if (includeLines) {
          row.inflow_lines = rows
            .map(r => {
              const c: Partial<Record<'possible' | 'invoicing' | 'collections', ForecastPill[]>> = r.cells?.[m] || {};
              const s = (k: 'possible' | 'invoicing' | 'collections') => round((c[k] || []).reduce((t2, p) => t2 + (p.amount || 0), 0));
              const entries = (['invoicing', 'possible', 'collections'] as const).flatMap(k =>
                (c[k] || []).map(p => ({
                  entry_id: p.id, stage: k === 'invoicing' ? 'invoiced' : k, amount: p.amount, label: p.label || null,
                  ...(k === 'collections' ? { paid: !!p.paid } : {}),
                  ...(p.invoiceId ? { invoice_entry_id: p.invoiceId } : {}),
                  ...(pillShares(p).length ? { commission: pillShares(p).map(r => ({ person: r.name, percent: r.percent })) } : {}),
                })));
              return { line: r.name, line_id: r.id, group: r.groupId ? groupName.get(r.groupId) || null : null, invoiced: s('invoicing'), possible: s('possible'), collections: s('collections'), entries };
            })
            .filter(l => l.invoiced || l.possible || l.collections);
          row.outflow_lines = [
            ...outflows.map(o => ({
              line: o.name, line_id: o.id, group: o.groupId ? groupName.get(o.groupId) || null : null, amount: round(outflowAmount(o, m, running(m))),
              ...(isLinkedLine(o) ? { linked_to_team_and_overheads: true } : {}),
              ...(o.monthlyAdjustments?.[m] ? { adjustment: o.monthlyAdjustments[m] } : {}),
              ...(o.monthlyPills?.[m]?.length ? { expenses: o.monthlyPills[m].map(p => ({ expense_id: p.id, amount: p.amount, description: p.description || null, paid: !!p.paid })) } : {}),
            })),
            ...Object.entries(referrals(m)).map(([name, amount]) => ({
              line: `Referral: ${name}`, group: null, amount,
              paid: round(rows.reduce((s, r) => s + (r.cells?.[m]?.collections || []).reduce((t2, p) => t2 + (p.commissionPaid?.includes(name) ? Math.round(p.amount * ((pillShares(p).find(x => x.name === name)?.percent || 0) / 100)) : 0), 0), 0)),
            })),
          ].filter(l => l.amount);
        }
        months.push(row);
      }

      return {
        currency: ctx.company.currency || 'USD',
        opening_bank_cash: profile.startingBankBalance || 0,
        opening_month: opening,
        possible_weight_percent: Math.round(weight * 100),
        fixed_operational_burn_per_month: rc.total, // on average; each month counts overheads when they are paid, the card bill and repeating payments
        notes: 'Closing bank cash moves only with collections minus outflows. Invoiced is the invoicing schedule and is not counted as cash. Expected inflow = collections + possible × weight.',
        months,
      };
    },
  },
];

TOOLS.push({
  name: 'get_activity_log',
  title: 'Activity log',
  description: 'Admins only. Who changed what in the company, newest first: changes made in the app (projects, phases, team hours, costs, payments, team, overheads, forecast, users, settings) and through AI assistants. Filter by days back, person, area or project name. Shows new values, not previous ones.',
  inputSchema: {
    type: 'object',
    properties: {
      days: { type: 'integer', description: 'How many days back, 1–365. Default 7.' },
      person: { type: 'string', description: 'Only changes by this person (part of their name).' },
      area: { type: 'string', description: 'e.g. projects, phases, allocations, projectCosts, payments, teamMembers, overheadsProfile, forecastProfile, users.' },
      project: { type: 'string', description: 'Only changes to this project (part of its name).' },
      limit: { type: 'integer', description: 'Default 50, max 200.' },
    },
    additionalProperties: false,
  },
  adminOnly: true,
  run: async (args, ctx) => {
    const since = Date.now() - int(args, 'days', 7, 1, 365) * 86400000;
    const limit = int(args, 'limit', 50, 1, 200);
    const person = str(args, 'person')?.toLowerCase();
    const area = str(args, 'area');
    const project = str(args, 'project')?.toLowerCase();
    const [app, ai] = await Promise.all([readEntries(ctx.companyId, { limit: 300 }), listChanges(ctx.companyId, { limit: 300 })]);
    const rows = [
      ...app.map(e => ({ when: e.createdAt, who: e.who, via: e.via, area: e.area, project: e.projectName, summary: e.summary, new_values: e.changes, undone: false })),
      ...ai.map(c => ({ when: c.createdAt, who: c.who, via: `AI · ${c.client}`, area: c.ops[0]?.collection || null, project: null as string | null, summary: c.summary, new_values: null, undone: !!c.undoneAt })),
    ]
      .filter(r => r.when >= since)
      .filter(r => !person || (r.who || '').toLowerCase().includes(person))
      .filter(r => !area || r.area === area)
      .filter(r => !project || (r.project || '').toLowerCase().includes(project) || r.summary.toLowerCase().includes(project))
      .sort((a, b) => b.when - a.when)
      .slice(0, limit)
      .map(r => ({ ...r, when: new Date(r.when).toISOString() }));
    return { count: rows.length, note: 'Changes made in the app are logged from 18 Oct 2026; AI changes since AI access started.', changes: rows };
  },
});

export function toolsFor(ctx: McpContext, extra: ToolDef[] = []): ToolDef[] {
  return [...TOOLS, ...extra].filter(t => (!t.adminOnly || ctx.isAdmin) && (!t.writes || ctx.canWrite));
}
