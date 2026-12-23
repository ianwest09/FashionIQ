// Rule-based analysis of the business's own records. No AI and no invented data:
// every finding states what it is based on.
import { D, sum } from './calc';

export type Basis = 'record' | 'calculation' | 'assumption' | 'missing';
export interface Finding { text: string; basis: Basis }
export type Section = { title: string; tone: 'good' | 'warn' | 'bad' | 'info'; items: Finding[] };
type Row = Record<string, any>;
const f = (text: string, basis: Basis = 'record'): Finding => ({ text, basis });
const has = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== '';
export const today = () => new Date().toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export interface BusinessData {
  business: Row; brands: Row[]; personas: Row[]; research: Row[]; strategy: Row[]; finance: Row[];
  techpack?: boolean;
  products: Row[]; versions: Row[]; sheets: Row[]; suppliers: Row[]; sales: Row[]; orders: Row[];
}

export function realityCheck(d: BusinessData): Section[] {
  const strengths: Finding[] = [], weaknesses: Finding[] = [], financial: Finding[] = [], market: Finding[] = [],
    ops: Finding[] = [], missing: Finding[] = [], actions: Finding[] = [];
  const miss = (what: string, action: string) => { missing.push(f(what, 'missing')); actions.push(f(action, 'missing')); };

  for (const s of d.strategy) {
    if (s.quadrant === 'strength') strengths.push(f(s.statement, s.evidence === 'verified' ? 'record' : 'assumption'));
    if (s.quadrant === 'weakness') weaknesses.push(f(s.statement, s.evidence === 'verified' ? 'record' : 'assumption'));
    if (s.quadrant === 'threat') market.push(f(s.statement, s.evidence === 'verified' ? 'record' : 'assumption'));
  }

  if (!has(d.business.description)) miss('No business description.', 'Describe what you sell and why in My Business.');
  if (!has(d.business.target_market)) miss('Target market not defined.', 'Define who you sell to.');
  if (!d.brands.length) miss('No brand foundation recorded.', 'Complete the brand builder (mission, positioning, customer).');
  else strengths.push(f(`Brand foundation recorded for ${d.brands[0].name}.`));
  if (!d.personas.length) miss('No customer profile.', 'Create one specific customer persona.');
  else if (d.personas.every((p) => p.evidence === 'assumption')) market.push(f('All customer profiles are assumptions. Test them with real buyers.', 'assumption'));

  const solid = d.research.filter((r) => r.evidence === 'verified' || (r.evidence === 'research' && has(r.source_url || r.source_name)));
  if (!d.research.length) { market.push(f('Demand and competitor prices are untested: no market research recorded.', 'missing')); actions.push(f('Record at least three competitor or demand observations with sources.', 'missing')); }
  else if (solid.length < 3) market.push(f(`Only ${solid.length} research note(s) carry a source. Market conclusions are weak.`, 'record'));
  else strengths.push(f(`${solid.length} sourced market research notes.`));

  const by = (k: string) => d.finance.filter((e) => e.kind === k);
  const fixed = sum(by('monthly_fixed_cost').map((e) => e.amount));
  const rev = sum(by('monthly_revenue_forecast').map((e) => e.amount));
  const cash = sum([...by('cash_on_hand'), ...by('funding')].map((e) => e.amount));
  const startup = sum(by('startup_cost').map((e) => e.amount));
  const cur = d.business.currency;
  if (!d.finance.length) miss('No startup, fixed cost or cash figures (or your role cannot see them).', 'Enter monthly fixed costs, cash on hand and startup costs.');
  else {
    if (fixed.gt(0) && cash.gt(0)) {
      const months = cash.minus(startup).div(fixed);
      (months.lt(6) ? financial : strengths).push(f(`Runway: ${months.toFixed(1)} months of fixed costs after startup spend (${cur} ${cash.toFixed(2)} cash and funding).`, 'calculation'));
    } else if (fixed.eq(0)) miss('Monthly fixed costs not entered.', 'Add rent, software, salaries and other fixed costs.');
    else miss('Cash on hand not entered.', 'Add cash on hand to calculate runway.');
    if (rev.gt(0) && fixed.gt(rev)) financial.push(f(`Forecast monthly revenue (${cur} ${rev.toFixed(2)}) does not cover fixed costs (${cur} ${fixed.toFixed(2)}).`, 'calculation'));
    if (by('monthly_revenue_forecast').some((e) => e.basis === 'estimated')) financial.push(f('Revenue forecast is an estimate, not sales.', 'assumption'));
  }

  const costed = new Set(d.sheets.map((s) => s.product_id));
  const uncosted = d.products.filter((p) => !costed.has(p.id));
  if (!d.products.length) miss('No products yet.', 'Add your first product in Products.');
  else if (uncosted.length) { weaknesses.push(f(`${uncosted.length} of ${d.products.length} product(s) have no cost sheet: price and margin unknown.`)); actions.push(f(`Cost "${uncosted[0].name}".`)); }
  const thin = d.sheets.filter((s) => s.status !== 'superseded' && s.retail_margin_pct !== null && D(s.retail_margin_pct).lt(50));
  if (thin.length) financial.push(f(`${thin.length} cost sheet(s) show retail margin under 50%. Wholesale may not be viable.`, 'calculation'));

  if (d.products.length && !d.versions.some((v) => v.status === 'approved')) ops.push(f('No approved product version, so nothing can safely go into production.'));
  const makers = d.suppliers.filter((s) => s.kind === 'manufacturer');
  if (!d.suppliers.length) ops.push(f('No suppliers or manufacturers recorded.', 'missing'));
  if (makers.length === 1) ops.push(f(`Single manufacturer (${makers[0].name}). Line up a backup.`));
  const unverified = d.suppliers.filter((s) => s.verification === 'unverified').length;
  if (unverified) ops.push(f(`${unverified} supplier(s) are unverified.`));
  const late = d.orders.filter((o) => o.due_date && o.due_date < today() && !['completed', 'cancelled'].includes(o.status));
  if (late.length) { ops.push(f(`${late.length} production order(s) past due.`)); actions.unshift(f(`Follow up ${late[0].number}.`)); }
  if (d.sales.some((s) => s.status !== 'draft' && s.status !== 'cancelled')) strengths.push(f('Real sales have been recorded.'));
  else market.push(f('No confirmed sales yet: demand is unproven.'));

  return [
    { title: 'Strengths', tone: 'good', items: strengths },
    { title: 'Weaknesses', tone: 'warn', items: weaknesses },
    { title: 'Financial risks', tone: 'bad', items: financial },
    { title: 'Market risks', tone: 'bad', items: market },
    { title: 'Operational risks', tone: 'bad', items: ops },
    { title: 'Missing information', tone: 'info', items: missing },
    { title: 'Recommended next actions', tone: 'info', items: actions.slice(0, 6) },
  ];
}

export interface ProductData { product: Row; version: Row; bom: Row[]; ops: Row[]; points: Row[]; samples: Row[]; sheets: Row[] }

export function validateProduct(d: ProductData) {
  const v = d.version;
  const checks: { label: string; ok: boolean; required: boolean; fix: string }[] = [];
  const c = (label: string, ok: boolean, fix: string, required = true) => checks.push({ label, ok, fix, required });
  c('Design specification', has(v.design_spec), 'Describe silhouette, details and colour.');
  c('Construction specification', has(v.construction_spec), 'Describe how it is assembled.');
  c('Size range and base size', has(v.size_range) && has(v.base_size), 'Set sizes, e.g. "XS,S,M,L,XL" and base "M".');
  c('Fabric in the bill of materials', d.bom.some((l) => l.category === 'fabric'), 'Add the shell fabric with consumption.');
  c('Every material line priced', d.bom.length > 0 && d.bom.every((l) => D(l.unit_price).gt(0)), 'Add unit prices.');
  c('Labels in the bill of materials', d.bom.some((l) => l.category === 'label'), 'Add brand, size and care labels.');
  c('Sewing operations with seam and stitch types', d.ops.length > 0 && d.ops.some((o) => has(o.seam_type) && has(o.stitch_type)), 'Add operations with seam, stitch and SPI.');
  c('Standard minutes for labour', d.ops.length > 0 && d.ops.every((o) => D(o.minutes).gt(0) && D(o.rate_per_minute).gt(0)), 'Add minutes and rate to each operation.');
  c('Measurement chart (at least 3 points)', d.points.length >= 3, 'Add points of measure with tolerances.');
  c('Grading across sizes', d.points.length > 0 && d.points.some((p) => D(p.grade_step).gt(0)), 'Set grade steps.');
  c('Care instructions', has(v.care_instructions), 'Add wash and care instructions.');
  c('An approved fit or pre-production sample', d.samples.some((s) => s.version_id === v.id && s.status === 'approved' && ['fit', 'pre_production', 'size_set'].includes(s.sample_type)), 'Make, fit and approve a sample of this version.');
  c('A cost sheet for this version', d.sheets.some((s) => s.version_id === v.id), 'Cost this version.', false);
  c('Packaging in the bill of materials', d.bom.some((l) => l.category === 'packaging'), 'Add hangtag, bag or box.', false);
  const required = checks.filter((x) => x.required);
  const passed = required.filter((x) => x.ok).length;
  return { checks, passed, total: required.length, ready: passed === required.length && v.status === 'approved', specComplete: passed === required.length };
}

export function productionRisk(order: Row, ctx: { version?: Row; manufacturer?: Row; inspections: Row[]; defects: Row[]; samples?: Row[]; events: Row[] }) {
  const risks: { level: 'high' | 'medium' | 'low'; text: string }[] = [];
  const add = (level: 'high' | 'medium' | 'low', text: string) => risks.push({ level, text });
  const open = !['completed', 'cancelled'].includes(order.status);
  if (open) {
    if (!order.due_date) add('medium', 'No due date set.');
    else {
      const days = daysBetween(today(), order.due_date);
      if (days < 0) add('high', `${-days} day(s) past the due date.`);
      else if (days <= 7) add('medium', `Due in ${days} day(s), stage is ${String(order.stage).replace(/_/g, ' ')}.`);
      if (ctx.manufacturer?.lead_time_days && order.status !== 'in_progress' && days >= 0 && days < ctx.manufacturer.lead_time_days)
        add('high', `Due date is inside the manufacturer's ${ctx.manufacturer.lead_time_days}-day lead time.`);
    }
    if (!order.manufacturer_id) add('medium', 'No manufacturer assigned.');
    else {
      if (ctx.manufacturer?.verification === 'unverified') add('medium', 'Manufacturer is unverified.');
      if (ctx.manufacturer?.moq && order.quantity < ctx.manufacturer.moq) add('medium', `Quantity is below the manufacturer's minimum of ${ctx.manufacturer.moq}.`);
    }
    if (!order.materials_confirmed) add('high', 'Materials not confirmed as available.');
    if (ctx.version?.status === 'superseded') add('high', 'A newer version has been approved since this order was raised. Confirm which spec the factory holds.');
    if (ctx.samples && !ctx.samples.some((s) => s.version_id === order.version_id && s.sample_type === 'pre_production' && s.status === 'approved'))
      add('medium', 'No approved pre-production sample for this version.');
    if (order.status === 'in_progress' && !ctx.events.length) add('low', 'No progress updates recorded.');
  }
  const openDefects = ctx.defects.filter((x) => x.action_status !== 'closed');
  if (openDefects.some((x) => x.severity === 'critical')) add('high', 'Critical defect still open.');
  else if (openDefects.length) add('medium', `${openDefects.length} defect record(s) without closed corrective action.`);
  if (ctx.inspections.some((i) => i.result === 'fail')) add('high', 'An inspection failed.');
  const level = risks.some((r) => r.level === 'high') ? 'high' : risks.some((r) => r.level === 'medium') ? 'medium' : 'low';
  return { level: level as 'high' | 'medium' | 'low', risks };
}

export function failureAnalysis(d: { product: Row; items: Row[]; sales: Row[]; feedback: Row[]; defects: Row[]; orders: Row[]; sheets: Row[] }) {
  const live = new Set(d.sales.filter((s) => s.status === 'confirmed' || s.status === 'fulfilled').map((s) => s.id));
  const sold = d.items.filter((i) => i.product_id === d.product.id && live.has(i.sale_id));
  const units = sold.reduce((a, i) => a + Number(i.quantity), 0);
  const revenue = sum(sold.map((i) => i.line_total));
  const fb = d.feedback.filter((x) => x.product_id === d.product.id);
  const orderIds = new Set(d.orders.filter((o) => o.product_id === d.product.id).map((o) => o.id));
  const made = d.orders.filter((o) => orderIds.has(o.id) && o.status === 'completed').reduce((a, o) => a + o.quantity, 0);
  const defects = d.defects.filter((x) => orderIds.has(x.order_id));
  const sheet = d.sheets.find((s) => s.product_id === d.product.id && s.status === 'approved') ?? d.sheets.find((s) => s.product_id === d.product.id);
  const signals: Finding[] = [];
  if (!units && !fb.length && !defects.length) signals.push(f('Not enough records to analyse. Add sales, feedback or inspection results.', 'missing'));
  if (made && units / made < 0.6) signals.push(f(`Sell-through ${Math.round((units / made) * 100)}% (${units} of ${made} made).`, 'calculation'));
  const returns = fb.filter((x) => x.kind === 'return').length;
  if (units && returns) signals.push(f(`Return rate ${((returns / units) * 100).toFixed(1)}% (${returns} return(s) / ${units} sold).`, 'calculation'));
  const themes: Record<string, number> = {};
  for (const x of fb) if (x.kind !== 'compliment') themes[x.kind === 'return' ? `return: ${x.reason || 'no reason given'}` : x.kind] = (themes[x.kind === 'return' ? `return: ${x.reason || 'no reason given'}` : x.kind] ?? 0) + 1;
  Object.entries(themes).sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([k, n]) => signals.push(f(`${n} × ${k}`)));
  const cats: Record<string, number> = {};
  for (const x of defects) cats[x.category] = (cats[x.category] ?? 0) + x.quantity;
  Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 3).forEach(([k, n]) => signals.push(f(`${n} unit(s) with ${k.replace(/_/g, ' ')} defects in QC.`)));
  if (sheet && units) {
    const avg = revenue.div(units);
    const margin = avg.gt(0) ? avg.minus(D(sheet.total_cost)).times(100).div(avg) : D(0);
    if (margin.lt(40)) signals.push(f(`Realised margin ${margin.toFixed(1)}% against unit cost ${sheet.total_cost}.`, 'calculation'));
  }
  return { units, revenue: revenue.toFixed(2), made, returns, signals };
}
