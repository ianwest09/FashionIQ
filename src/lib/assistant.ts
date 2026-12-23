// Specialist modes, context building and the no-AI rule analyst.
import { productionRisk, realityCheck, validateProduct, failureAnalysis, type BusinessData } from './analysis';
import { LESSONS } from '../content/academy';
import { D } from './calc';

export const MODES = [
  ['business', 'Business Analyst'], ['brand', 'Brand Strategist'], ['research', 'Fashion Researcher'], ['product', 'Product Developer'], ['technical', 'Technical Designer'],
  ['costing', 'Costing Analyst'], ['production', 'Production Manager'], ['quality', 'Quality Analyst'], ['marketing', 'Marketing Strategist'], ['sustainability', 'Sustainability Analyst'],
] as const;
export type Mode = (typeof MODES)[number][0];
type Data = BusinessData & { all: Record<string, any[]> };

/** Compact, readable summary of records. Excludes customer names and contact details by design. */
export function buildContext(d: Data, mode: Mode, includeMoney: boolean) {
  const b = d.business;
  const out: string[] = [`Business: ${b.name} (${b.country}, ${b.currency})`, `Idea: ${b.description ?? 'NOT RECORDED'}`, `Target market: ${b.target_market ?? 'NOT RECORDED'}`];
  const sec = (h: string, lines: string[]) => out.push(`\n${h}:`, ...(lines.length ? lines.slice(0, 30).map((l) => `- ${l}`) : ['- NOT RECORDED']));
  sec('Brand', d.brands.map((x) => `${x.name}; positioning: ${x.positioning ?? '?'}; values: ${x.brand_values ?? '?'}; voice: ${x.tone_of_voice ?? '?'}`));
  if (['business', 'brand', 'research', 'marketing'].includes(mode)) {
    sec('Customer profiles', d.personas.map((x) => `${x.name} [${x.evidence}]: ${x.needs ?? ''}`));
    sec('Research', d.research.map((x) => `[${x.evidence}] ${x.title}: ${x.finding} (source: ${x.source_name ?? x.source_url ?? 'none'})`));
    sec('SWOT', d.strategy.map((x) => `${x.quadrant} [${x.evidence}]: ${x.statement}`));
  }
  sec('Products', d.products.map((p) => {
    const v = d.versions.filter((x) => x.product_id === p.id).sort((a, b) => b.version_no - a.version_no)[0];
    const s = d.sheets.find((x) => x.product_id === p.id && x.status !== 'superseded');
    return `${p.name} (${p.status}); latest version ${v ? `${v.version_no} ${v.status}` : 'none'}${includeMoney && s ? `; unit cost ${s.total_cost} ${s.currency}, retail ${s.retail_price}, margin ${s.retail_margin_pct}%` : ''}`;
  }));
  if (d.techpack !== false && ['product', 'technical', 'sustainability', 'quality'].includes(mode)) sec('Latest specifications', d.versions.slice(0, 8).map((v) =>
    `${d.products.find((p) => p.id === v.product_id)?.name} V${v.version_no}: construction: ${v.construction_spec ?? '?'}; materials: ${v.material_spec ?? '?'}; care: ${v.care_instructions ?? '?'}`));
  if (['production', 'quality', 'business'].includes(mode)) {
    sec('Production orders', d.orders.map((o) => `${o.number}: ${o.quantity} units, ${o.status}, stage ${o.stage}, due ${o.due_date ?? '?'}`));
    sec('Defects', (d.all.defects ?? []).map((x) => `${x.category} ${x.severity} x${x.quantity} (${x.action_status}): ${x.description}`));
  }
  sec('Suppliers', d.suppliers.map((s) => `${s.kind} "${s.name}" [${s.verification}] lead ${s.lead_time_days ?? '?'} days, MOQ ${s.moq ?? '?'}`));
  if (includeMoney && ['business', 'costing', 'marketing'].includes(mode)) sec('Financial plan', d.finance.map((x) => `${x.kind}: ${x.amount} ${x.currency} [${x.basis}] ${x.description}`));
  return out.join('\n').slice(0, 14000);
}

export const SYSTEM = (mode: string) => `You are the ${mode} inside FASHION IQ, helping an independent fashion business.
Rules: Use only the business records provided for facts about this business. Never invent suppliers, quotations, prices, statistics, market data or product specifications.
Do not do money arithmetic; refer the user to the costing engine. Do not claim regulatory compliance. You cannot approve, order, spend or publish anything.
Structure the answer under these headings: Facts from your records / Assumptions and estimates / Missing information / Recommendations (for human approval).`;

/** Deterministic answer from the same rules used elsewhere. Not AI. */
export function ruleAnalyst(d: Data, mode: Mode): string {
  const lines: string[] = [];
  const h = (t: string, items: string[], none = 'Nothing found in your records.') => lines.push(t, ...(items.length ? items.map((i) => `• ${i}`) : [`• ${none}`]), '');
  const check = realityCheck(d);
  const sec = (t: string) => check.find((s) => s.title === t)!.items.map((i) => `${i.text} [${i.basis}]`);
  const name = (id: string) => d.products.find((p) => p.id === id)?.name ?? 'Product';
  const latest = d.products.map((p) => ({ p, v: d.versions.filter((v) => v.product_id === p.id).sort((a, b) => b.version_no - a.version_no)[0] })).filter((x) => x.v);
  if (mode === 'business') { h('Weaknesses and financial risks', [...sec('Weaknesses'), ...sec('Financial risks')]); h('Missing information', sec('Missing information')); h('Next actions', sec('Recommended next actions')); }
  if (mode === 'brand') { const b = d.brands[0]; h('Brand gaps', ['mission', 'positioning', 'differentiation', 'target_customer', 'tone_of_voice', 'brand_values'].filter((k) => !b?.[k]).map((k) => `${k.replace(/_/g, ' ')} not recorded`), 'Core brand fields are filled in. Test them with buyers.'); h('Customer evidence', d.personas.map((p) => `${p.name}: ${p.evidence}`), 'No customer profile.'); }
  if (mode === 'research') { h('Sourced findings', d.research.filter((r) => r.source_name || r.source_url).map((r) => `${r.title} (${r.source_name ?? r.source_url})`), 'No sourced findings.'); h('Unsupported claims to test', [...d.research.filter((r) => !r.source_name && !r.source_url).map((r) => r.title), ...d.strategy.filter((s) => s.evidence === 'assumption').map((s) => s.statement)]); h('Market risks', sec('Market risks')); }
  if ((mode === 'product' || mode === 'technical') && d.techpack === false) h('Development gaps', [], 'Your role does not include tech packs.');
  else if (mode === 'product' || mode === 'technical') h('Development gaps (latest versions)', latest.flatMap(({ p, v }) => {
    const x = validateProduct({ product: p, version: v, bom: (d.all.bom_lines ?? []).filter((l) => l.version_id === v.id), ops: (d.all.operations ?? []).filter((l) => l.version_id === v.id), points: (d.all.measurement_points ?? []).filter((l) => l.version_id === v.id), samples: d.all.samples ?? [], sheets: d.sheets });
    return [`${p.name} V${v.version_no}: ${x.passed}/${x.total} checks. ${x.checks.filter((c) => !c.ok && c.required).map((c) => c.label).join('; ') || 'Specification complete.'}`];
  }), 'No product versions yet.');
  if (mode === 'costing') { h('Cost sheets', d.sheets.filter((s) => s.status !== 'superseded').map((s) => `${name(s.product_id)}: unit cost ${D(s.total_cost).toFixed(2)} ${s.currency}, retail margin ${s.retail_margin_pct ?? '?'}% [${s.status}]`), 'No cost sheets (or your role cannot see them).'); h('Uncosted products', d.products.filter((p) => !d.sheets.some((s) => s.product_id === p.id)).map((p) => p.name), 'All products have a cost sheet.'); if (d.techpack !== false) h('Unconfirmed prices', (d.all.bom_lines ?? []).filter((l) => l.price_basis === 'estimated').map((l) => `${l.component} is an estimate`), 'No estimated material lines.'); }
  if (mode === 'production') h('Production risks', d.orders.filter((o) => !['completed', 'cancelled'].includes(o.status)).map((o) => { const r = productionRisk(o, { version: d.versions.find((v) => v.id === o.version_id), manufacturer: d.suppliers.find((s) => s.id === o.manufacturer_id), inspections: (d.all.inspections ?? []).filter((i) => i.order_id === o.id), defects: (d.all.defects ?? []).filter((i) => i.order_id === o.id), samples: d.techpack === false ? undefined : d.all.samples ?? [], events: (d.all.production_events ?? []).filter((i) => i.order_id === o.id) }); return `${o.number} (${r.level}): ${r.risks.map((x) => x.text).join(' ') || 'no rule-based risks'}`; }), 'No open production orders.');
  if (mode === 'quality') { h('Open defects', (d.all.defects ?? []).filter((x) => x.action_status !== 'closed').map((x) => `${x.category} (${x.severity}) ×${x.quantity}: ${x.description}`), 'No open defects recorded.'); h('Product signals', d.products.flatMap((p) => failureAnalysis({ product: p, items: d.all.sale_items ?? [], sales: d.sales, feedback: d.all.feedback ?? [], defects: d.all.defects ?? [], orders: d.orders, sheets: d.sheets }).signals.filter((s) => s.basis !== 'missing').map((s) => `${p.name}: ${s.text}`))); }
  if (mode === 'marketing') { h('Foundations', [d.brands[0]?.tone_of_voice ? `Tone: ${d.brands[0].tone_of_voice}` : 'Tone of voice not recorded', d.personas[0] ? `Primary profile: ${d.personas[0].name}` : 'No customer profile']); h('Campaigns', (d.all.campaigns ?? []).map((c) => `${c.name}: ${c.status}${c.objective ? '' : ' (no objective set)'}`), 'No campaigns recorded.'); }
  if (mode === 'sustainability') { h('Material information gaps', (d.all.materials ?? []).filter((m) => !m.composition).map((m) => `${m.name}: composition not recorded`), 'All library materials have a composition.'); h('Passport coverage', d.products.filter((p) => !(d.all.passports ?? []).some((x) => x.product_id === p.id && x.status === 'published')).map((p) => `${p.name} has no published passport`)); h('Caution', ['Do not make environmental claims without documents from the supplier. FASHION IQ does not verify compliance.']); }
  const lesson = LESSONS.find((l) => l.slug === ({ brand: 'branding', research: 'business', product: 'product-development', technical: 'technical-design', costing: 'costing', production: 'manufacturing', quality: 'manufacturing', marketing: 'marketing', sustainability: 'materials', business: 'business' } as Record<string, string>)[mode])!;
  h('How to verify', [lesson.verify]);
  return lines.join('\n').trim();
}
