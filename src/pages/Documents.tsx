// One consistent template for every exported document. PDF export uses the browser's print-to-PDF.
import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../lib/context';
import { list, must, sb, type Row } from '../lib/supabase';
import { D } from '../lib/calc';
import { realityCheck } from '../lib/analysis';
import { loadBusinessData } from '../lib/data';
import { date, label, money } from '../lib/format';
import { graded, sizesOf } from './Products';
import { Alert, Card, Empty, Loading, Page, useAction, useLoad } from '../ui/kit';

interface Section { heading: string; text?: string; rows?: [string, unknown][]; table?: { head: string[]; body: unknown[][] } }
export interface Doc { type: string; title: string; status?: string; meta?: [string, unknown][]; sections: Section[] }

const get = (t: string, id: string) => must<Row>(sb.from(t).select('*').eq('id', id).single());
const rows = (o: Row, keys: string[]): [string, unknown][] => keys.map((k) => [label(k), o[k]]);

async function build(kind: string, id: string, business: Row): Promise<Doc> {
  const bid = business.id;
  if (kind === 'business_plan') {
    const d = await loadBusinessData(business);
    const brand = d.brands[0] ?? {};
    const check = realityCheck(d);
    return { type: 'Business plan', title: business.name, sections: [
      { heading: 'The business', rows: rows(business, ['description', 'problem_solved', 'target_market', 'business_model', 'revenue_model', 'stage']) },
      { heading: 'Brand', rows: rows(brand, ['name', 'mission', 'vision', 'brand_values', 'positioning', 'differentiation']) },
      { heading: 'Customers', table: { head: ['Profile', 'Needs', 'Basis'], body: d.personas.map((p) => [p.name, p.needs, label(p.evidence)]) } },
      { heading: 'Market research', table: { head: ['Finding', 'Source', 'Basis'], body: d.research.map((p) => [`${p.title}: ${p.finding}`, p.source_name ?? p.source_url, label(p.evidence)]) } },
      { heading: 'Strategy and SWOT', table: { head: ['Type', 'Statement', 'Basis'], body: d.strategy.map((p) => [label(p.quadrant), p.statement, label(p.evidence)]) } },
      { heading: 'Financial plan', table: { head: ['Item', 'Type', 'Amount', 'Basis'], body: d.finance.map((p) => [p.description, label(p.kind), money(p.amount, p.currency), label(p.basis)]) } },
      ...check.filter((s) => s.items.length && s.title.includes('risk')).map((s) => ({ heading: s.title, table: { head: ['Finding', 'Basis'], body: s.items.map((i) => [i.text, label(i.basis)]) } })),
    ] };
  }
  if (kind === 'report') {
    const a = await get('assessments', id);
    return { type: label(a.kind), title: a.title, meta: [['Saved', date(a.created_at)]], sections: a.result.sections.map((s: Row) => ({ heading: s.title, table: { head: ['Finding', 'Basis'], body: s.items.map((i: Row) => [i.text, label(i.basis)]) } })) };
  }
  if (kind === 'product_brief') {
    const p = await get('products', id);
    const c = p.collection_id ? await get('collections', p.collection_id) : {} as Row;
    return { type: 'Product brief', title: p.name, meta: [['SKU', p.sku], ['Collection', c.name]], sections: [
      { heading: 'Product', rows: [...rows(p, ['category', 'collection_role', 'concept', 'description']), ['Target retail', money(p.target_retail_price, p.currency)]] },
      { heading: 'Collection brief', rows: rows(c, ['objective', 'target_customer', 'palette', 'key_shapes', 'design_deadline', 'production_deadline', 'launch_date']) },
    ] };
  }
  if (kind === 'tech_pack' || kind === 'measurement_chart') {
    const v = await get('product_versions', id);
    const [p, bom, ops, points] = await Promise.all([get('products', v.product_id), list('bom_lines', bid, { version_id: id }), list('operations', bid, { version_id: id }, 'seq'), list('measurement_points', bid, { version_id: id }, 'code')]);
    const sizes = sizesOf(v);
    const chart: Section = { heading: 'Measurement chart (cm)', table: { head: ['Code', 'Point', 'Tol ±', ...sizes], body: points.map((m) => [m.code, m.name, String(D(m.tolerance)), ...graded(m, sizes, v.base_size)]) } };
    const meta: [string, unknown][] = [['SKU', p.sku], ['Version', v.version_no], ['Base size', v.base_size], ['Approved', v.approved_at ? date(v.approved_at) : 'Not approved']];
    if (kind === 'measurement_chart') return { type: 'Measurement chart', title: p.name, status: v.status, meta, sections: [chart, { heading: 'How to measure', rows: points.map((m) => [`${m.code} ${m.name}`, m.how_to_measure]) }] };
    return { type: 'Tech pack', title: p.name, status: v.status, meta, sections: [
      { heading: 'Specification', rows: rows(v, ['design_spec', 'construction_spec', 'material_spec', 'technical_spec', 'colour_spec', 'label_trim_spec', 'packaging_spec', 'care_instructions', 'notes']) },
      { heading: 'Bill of materials', table: { head: ['Component', 'Category', 'Consumption', 'Wastage'], body: bom.map((l) => [l.component, label(l.category), `${D(l.consumption)} ${l.unit}`, `${D(l.wastage_pct)}%`]) } },
      { heading: 'Construction', table: { head: ['Step', 'Operation', 'Seam', 'Stitch', 'SPI'], body: ops.map((o) => [o.seq, o.name, o.seam_type, o.stitch_type, o.stitches_per_inch]) } },
      chart,
      { heading: 'Revision history', table: { head: ['Version', 'Status', 'Approved'], body: (await list('product_versions', bid, { product_id: p.id }, 'version_no')).map((x) => [x.version_no, label(x.status), x.approved_at ? date(x.approved_at) : '']) } },
    ] };
  }
  if (kind === 'cost_sheet') {
    const s = await get('cost_sheets', id);
    const [p, v] = await Promise.all([get('products', s.product_id), get('product_versions', s.version_id)]);
    const bom: Row[] = s.snapshot?.materials ?? await list('bom_lines', bid, { version_id: s.version_id });
    const ops: Row[] = s.snapshot?.operations ?? await list('operations', bid, { version_id: s.version_id }, 'seq');
    const m = (x: unknown) => money(x, s.currency);
    return { type: 'Cost sheet (confidential)', title: p.name, status: s.status, meta: [['Version', v.version_no], ['Sheet', s.name], ['Currency', s.currency]], sections: [
      { heading: 'Materials', table: { head: ['Component', 'Qty', 'Wastage', 'Unit price', 'Basis'], body: bom.map((l) => [l.component, `${D(l.consumption)} ${l.unit}`, `${D(l.wastage_pct)}%`, m(l.unit_price), label(l.price_basis)]) } },
      { heading: 'Labour', table: { head: ['Operation', 'Minutes', 'Rate / min'], body: ops.map((o) => [o.name, String(D(o.minutes)), m(o.rate_per_minute)]) } },
      { heading: 'Summary', rows: [['Materials', m(s.materials_cost)], ['Labour', m(s.labour_cost)], ['Manufacturing', m(s.manufacturing_per_unit)], ['Packaging', m(s.packaging_per_unit)], ['Logistics', m(s.logistics_per_unit)], ['Overhead', m(s.overhead_per_unit)], ['Additional', m(s.other_per_unit)], ['Cost status', label(s.cost_status)], ['Unit cost', m(s.total_cost)],
        [s.pricing_method === 'margin' ? `Wholesale (${D(s.target_wholesale_margin)}% target margin)` : `Wholesale (×${D(s.wholesale_markup)})`, m(s.wholesale_price)], [s.pricing_method === 'margin' ? `Retail (${D(s.target_retail_margin)}% target margin)` : `Retail (×${D(s.retail_markup)})`, m(s.retail_price)], ['Retail incl. VAT', m(s.retail_price_incl_vat)], ['Retail margin', `${s.retail_margin_pct ?? '—'}%`]] },
    ] };
  }
  if (kind === 'pricing_report') {
    const s = await get('pricing_scenarios', id);
    const sheet = await get('cost_sheets', s.cost_sheet_id);
    const p = await get('products', sheet.product_id);
    return { type: 'Pricing scenario (projection, confidential)', title: `${p.name}: ${s.name}`, meta: [['Saved', date(s.created_at)], ['Currency', sheet.currency]], sections: [
      { heading: 'Assumptions', rows: Object.entries(s.inputs).map(([k, v]) => [label(k.replace(/([A-Z])/g, ' $1').toLowerCase()), v]) },
      { heading: 'Projected results', rows: [['Unit cost', money(s.results.unitCost, sheet.currency)], ['Revenue', money(s.results.revenue, sheet.currency)], ['Profit', money(s.results.profit, sheet.currency)], ['Break-even units', s.results.breakEven ?? 'Never']] },
    ] };
  }
  if (kind === 'quotation' || kind === 'supplier_comparison') {
    const q = await get('quotations', id);
    const suppliers = await list('suppliers', bid);
    const s = (x: string) => suppliers.find((y) => y.id === x) ?? {} as Row;
    if (kind === 'quotation') return { type: 'Quotation record', title: q.description, status: q.status, meta: [['Supplier', s(q.supplier_id).name], ['Reference', q.reference]], sections: [
      { heading: 'Quote', rows: [['Quantity', `${D(q.quantity)} ${q.unit}`], ['Unit price', money(q.unit_price, q.currency)], ['Lead time (days)', q.lead_time_days], ['Valid until', date(q.valid_until)], ['Terms', q.terms]] }] };
    const all = (await list('quotations', bid)).filter((x) => x.description.trim().toLowerCase() === q.description.trim().toLowerCase() && x.currency === q.currency && x.unit === q.unit);
    return { type: 'Supplier comparison', title: q.description, sections: [{ heading: `Quotes received (${q.currency} per ${q.unit})`, table: { head: ['Supplier', 'Unit price', 'Qty', 'Lead days', 'MOQ', 'Verified', 'Valid until'],
      body: all.sort((a, b) => D(a.unit_price).cmp(D(b.unit_price))).map((x) => [s(x.supplier_id).name, money(x.unit_price, x.currency), String(D(x.quantity)), x.lead_time_days, s(x.supplier_id).moq, label(s(x.supplier_id).verification), date(x.valid_until)]) } }] };
  }
  if (kind === 'purchase_order') {
    const po = await get('purchase_orders', id);
    const [s, lines] = await Promise.all([get('suppliers', po.supplier_id), list('po_lines', bid, { po_id: id })]);
    return { type: 'Purchase order', title: po.number, status: po.status, meta: [['Supplier', s.name], ['Contact', [s.contact_person, s.email, s.phone].filter(Boolean).join(' · ')], ['Expected', date(po.expected_on)], ['Approved', po.approved_at ? date(po.approved_at) : 'NOT APPROVED, do not send']], sections: [
      { heading: 'Order', table: { head: ['Item', 'Quantity', 'Unit price', 'Total'], body: [...lines.map((l) => [l.description, `${D(l.quantity)} ${l.unit}`, money(l.unit_price, po.currency), money(l.line_total, po.currency)]), ['', '', 'Order total', money(po.total, po.currency)]] } },
      { heading: 'Terms', text: po.terms || 'To be agreed.' }] };
  }
  if (kind === 'production_sheet' || kind === 'qc_report') {
    const o = await get('production_orders', id);
    const [p, v] = await Promise.all([get('products', o.product_id), get('product_versions', o.version_id)]);
    const maker = o.manufacturer_id ? await get('suppliers', o.manufacturer_id) : {} as Row;
    const meta: [string, unknown][] = [['Product', `${p.name} (${p.sku})`], ['Approved spec version', v.version_no], ['Quantity', o.quantity], ['Manufacturer', maker.name], ['Due', date(o.due_date)]];
    if (kind === 'production_sheet') {
      const bom = await list('bom_lines', bid, { version_id: v.id });
      return { type: 'Production sheet', title: o.number, status: o.status, meta, sections: [
        { heading: 'Materials required', table: { head: ['Component', 'Per unit incl. wastage', 'Total'], body: bom.map((l) => { const per = D(l.consumption).times(D(1).plus(D(l.wastage_pct).div(100))); return [l.component, `${per.toDecimalPlaces(3)} ${l.unit}`, `${per.times(o.quantity).toDecimalPlaces(2)} ${l.unit}`]; }) } },
        { heading: 'Construction', text: v.construction_spec ?? '' }, { heading: 'Notes', text: o.notes ?? '' }] };
    }
    const [ins, def] = await Promise.all([list('inspections', bid, { order_id: id }), list('defects', bid, { order_id: id })]);
    return { type: 'Quality control report', title: o.number, meta, sections: [
      { heading: 'Inspections', table: { head: ['Date', 'Type', 'Inspected', 'Passed', 'Result'], body: ins.map((i) => [date(i.inspected_on), label(i.inspection_type), i.inspected_qty, i.passed_qty, label(i.result)]) } },
      { heading: 'Defects and corrective actions', table: { head: ['Category', 'Severity', 'Units', 'Description', 'Action', 'Status'], body: def.map((x) => [label(x.category), label(x.severity), x.quantity, x.description, x.corrective_action, label(x.action_status)]) } }] };
  }
  if (kind === 'passport') {
    const p = await get('passports', id);
    return { type: 'Digital Garment Passport', title: p.public_fields.Product ?? 'Garment', status: p.status, sections: [{ heading: 'Public information', rows: Object.entries(p.public_fields) }] };
  }
  if (kind === 'saved') { const d = await get('documents', id); return d.content as Doc; }
  throw new Error('Unknown document type.');
}

export function DocumentView() {
  const { kind = '', id = '' } = useParams();
  const { business, bid, can } = useApp();
  const { data, error } = useLoad(() => {
    const blocked = (['tech_pack', 'measurement_chart', 'production_sheet'].includes(kind) && !can('techpack')) || (kind === 'qc_report' && !can('quality_read'));
    if (blocked) return Promise.reject(new Error('Your role does not include this document.'));
    return build(kind, id, business!);
  }, [kind, id, bid]);
  const action = useAction();
  useEffect(() => { if (data) document.title = `${data.type} - ${data.title}`; return () => { document.title = 'FASHION IQ'; }; }, [data]);
  if (!data) return <Page title="Document" back="/documents"><Loading error={error} /></Page>;
  return (
    <div className="page">
      <div className="actions noprint">
        <button onClick={() => history.back()}>← Back</button>
        <button className="primary" onClick={() => print()}>Print / Save as PDF</button>
        {can('work') && kind !== 'saved' && <button disabled={action.busy} onClick={() => action.run(async () => { await must(sb.from('documents').insert({ business_id: bid, title: `${data.type}: ${data.title}`, kind, content: data }).select().single()); alert('Snapshot saved to Documents.'); })}>Save snapshot</button>}
      </div>
      <Alert error={action.error} />
      <article className="doc">
        <header><p className="wordmark dark">FASHION <em>IQ</em></p><p>{business!.name}</p></header>
        <p className="kicker">{data.type}{data.status && ` · ${label(data.status)}`}</p>
        <h1>{data.title}</h1>
        {data.meta && <dl className="facts">{data.meta.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{String(v ?? '—')}</dd></div>)}</dl>}
        {data.sections.map((s) => (
          <section key={s.heading}>
            <h2>{s.heading}</h2>
            {s.text !== undefined && <p>{s.text || '—'}</p>}
            {s.rows && <dl className="facts stack">{s.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{String(v ?? '—') || '—'}</dd></div>)}</dl>}
            {s.table && (s.table.body.length ? <div className="scroll"><table className="chart"><thead><tr>{s.table.head.map((x, i) => <th key={i}>{x}</th>)}</tr></thead><tbody>{s.table.body.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{String(c ?? '—')}</td>)}</tr>)}</tbody></table></div> : <p className="muted">Not recorded.</p>)}
          </section>
        ))}
        <footer>Generated {new Date().toLocaleString('en-ZA')} from records in FASHION IQ.</footer>
      </article>
    </div>
  );
}

export function Documents() {
  const { bid, can } = useApp();
  const { data, error, reload } = useLoad(() => Promise.all([list('documents', bid), list('assessments', bid)]), [bid]);
  const action = useAction(reload);
  return (
    <Page title="Documents" kicker="Exports and records">
      <p className="muted">Every record page has an export button. Snapshots keep what a document said on the day you saved it. To get a PDF, choose “Save as PDF” in the print dialog.</p>
      <Alert error={action.error} />
      {!data ? <Loading error={error} /> : <>
        <Card title="Saved snapshots">{!data[0].length ? <Empty>No snapshots yet.</Empty> : <ul className="feed">{data[0].map((d) => <li key={d.id}><Link to={`/doc/saved/${d.id}`}>{d.title}</Link><span className="muted">{date(d.created_at)}</span>
          {can('admin') && <button className="ghost danger" onClick={() => confirm('Archive this snapshot?') && action.run(() => must(sb.from('documents').update({ deleted_at: new Date().toISOString() }).eq('id', d.id).select().single()))}>Archive</button>}</li>)}</ul>}</Card>
        <Card title="Reports and assessments">{!data[1].length ? <Empty>Run a Reality Check or product analysis to save a report.</Empty> : <ul className="feed">{data[1].map((a) => <li key={a.id}>{a.result.sections ? <Link to={`/doc/report/${a.id}`}>{a.title}</Link> : <span>{a.title}: {a.result.passed}/{a.result.total} checks</span>}<span className="muted">{date(a.created_at)}</span></li>)}</ul>}</Card>
      </>}
    </Page>
  );
}
