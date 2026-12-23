import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../lib/context';
import { list, must, sb, type Row } from '../lib/supabase';
import { baseScenario, D, simulate, type Scenario } from '../lib/calc';
import { date, money } from '../lib/format';
import { Alert, Badge, Card, Empty, Form, Loading, Page, Stat, Tabs, useAction, useLoad, type FieldDef } from '../ui/kit';
import { fieldHelpers as h } from '../resources';

const inputs: FieldDef[] = [
  h.n('overhead_per_unit', 'Overhead per garment', { required: true, def: '0' }), h.n('other_per_unit', 'Other cost per garment (transport, samples…)', { required: true, def: '0' }),
  h.n('wholesale_markup', 'Wholesale markup (× cost)', { required: true, def: '2' }), h.n('retail_markup', 'Retail markup (× wholesale)', { required: true, def: '2' }),
];

export function Costing() {
  const { bid, can, business } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useSearchParams();
  const tab = q.get('tab') ?? 'Cost sheets';
  const { data, error } = useLoad(() => Promise.all([list('cost_sheets', bid), list('products', bid, {}, 'name'), list('product_versions', bid, {}, 'version_no')]), [bid]);
  if (!can('costing')) return <Page title="Costing"><Card><Empty>Your role does not include costing information.</Empty></Card></Page>;
  if (!data) return <Page title="Costing"><Loading error={error} /></Page>;
  const [sheets, products, versions] = data;
  const pname = (id: string) => products.find((p) => p.id === id)?.name ?? '—';
  const vno = (id: string) => versions.find((v) => v.id === id)?.version_no;
  return (
    <Page title="Costing" kicker="Commercial engine">
      <Tabs tabs={['Cost sheets', 'What-if simulator']} value={tab} onChange={(x) => setQ({ tab: x }, { replace: true })} />
      {tab === 'Cost sheets' && <>
        <Card title="Cost sheets">
          {!sheets.length ? <Empty>No cost sheets yet.</Empty> : <table className="table"><thead><tr><th>Product</th><th>Unit cost</th><th>Retail</th><th>Margin</th><th>Status</th></tr></thead>
            <tbody>{sheets.map((s) => <tr key={s.id}>
              <td data-label="Product"><Link to={`/costing/${s.id}`}>{pname(s.product_id)} · V{vno(s.version_id)} · {s.name}</Link></td>
              <td data-label="Unit cost">{money(s.total_cost, s.currency)}</td><td data-label="Retail">{money(s.retail_price, s.currency)}</td>
              <td data-label="Margin">{s.retail_margin_pct ?? '—'}%</td><td data-label="Status"><Badge value={s.status} /></td></tr>)}</tbody></table>}
        </Card>
        <Card title="New cost sheet">
          {!versions.length ? <Empty>Create a product and version first, then add its materials and operations.</Empty> :
            <Form submit="Calculate" fields={[
              h.s('version_id', 'Product version', versions.map((v) => ({ value: v.id, label: `${pname(v.product_id)} · V${v.version_no} (${v.status.replace('_', ' ')})` })), { required: true }),
              h.t('name', 'Sheet name', { def: 'Standard', required: true }), h.s('currency', 'Currency', ['ZAR', 'USD', 'EUR', 'GBP', 'BWP', 'NAD'], { required: true, def: business!.currency }),
              ...inputs, h.n('vat_rate', 'VAT % added to retail', { required: true, def: business!.vat_registered ? String(business!.vat_rate) : '0' }),
            ]} onSubmit={async (v) => {
              const version = versions.find((x) => x.id === v.version_id)!;
              const s = await must<Row>(sb.from('cost_sheets').insert({ ...v, business_id: bid, product_id: version.product_id }).select().single());
              nav(`/costing/${s.id}`);
            }} />}
        </Card>
      </>}
      {tab === 'What-if simulator' && <Simulator sheets={sheets} name={(s) => `${pname(s.product_id)} · V${vno(s.version_id)} · ${s.name}`} />}
    </Page>
  );
}

const SIM: [keyof Scenario, string][] = [
  ['materialChangePct', 'Material price change %'], ['labourChangePct', 'Labour change %'], ['overheadPerUnit', 'Overhead per garment'], ['otherPerUnit', 'Other per garment'],
  ['retailPrice', 'Retail price (ex VAT)'], ['discountPct', 'Discount %'], ['quantity', 'Quantity produced'], ['sellThroughPct', 'Sell-through %'], ['wholesaleSharePct', 'Share sold wholesale %'], ['fixedCosts', 'Fixed costs to recover'],
];

function Simulator({ sheets, name }: { sheets: Row[]; name: (s: Row) => string }) {
  const { bid } = useApp();
  const [q] = useSearchParams();
  const [sid, setSid] = useState(q.get('sheet') ?? sheets[0]?.id);
  const sheet = sheets.find((s) => s.id === sid);
  const [edits, setEdits] = useState<Partial<Scenario>>({});
  const [title, setTitle] = useState('');
  const saved = useLoad(() => sid ? list('pricing_scenarios', bid, { cost_sheet_id: sid }) : Promise.resolve([]), [sid]);
  const action = useAction(saved.reload);
  if (!sheet) return <Card><Empty>Create a cost sheet first.</Empty></Card>;
  const s = { ...baseScenario(sheet as never), ...edits };
  const valid = Object.entries(s).every(([k, v]) => /^-?\d*\.?\d+$/.test(v) || (k === 'retailPrice' && v === ''));
  const base = simulate(sheet as never, { ...baseScenario(sheet as never), quantity: valid ? s.quantity : '0', sellThroughPct: valid ? s.sellThroughPct : '0' });
  const r = valid ? simulate(sheet as never, s) : null;
  const cur = sheet.currency;
  return (
    <>
      <Card title="What-if simulator">
        <p className="muted">Explore changes without altering any cost sheet. Exact decimal arithmetic; results are projections based on your assumptions.</p>
        <label className="wide"><span>Cost sheet</span><select value={sid} onChange={(e) => { setSid(e.target.value); setEdits({}); }}>{sheets.map((x) => <option key={x.id} value={x.id}>{name(x)}</option>)}</select></label>
        <div className="form">{SIM.map(([k, l]) => <label key={k}><span>{l}</span><input inputMode="decimal" value={s[k]} onChange={(e) => setEdits({ ...edits, [k]: e.target.value.replace(',', '.') })} /></label>)}</div>
        <button onClick={() => setEdits({})}>Reset to cost sheet</button>
      </Card>
      {!r ? <Alert error="Enter numbers only (use a dot for decimals)." /> : <>
        <div className="stats">
          <Stat name="Unit cost" value={money(r.unitCost, cur)} hint={`was ${money(base.unitCost, cur)}`} />
          <Stat name="Retail after discount" value={money(r.retail, cur)} hint={`unit margin ${r.unitMargin ?? '—'}%`} />
          <Stat name="Revenue" value={money(r.revenue, cur)} hint={`${r.sold} units sold`} />
          <Stat name="Profit / loss" value={money(r.profit, cur)} hint={`was ${money(base.profit, cur)}`} tone={r.profit.lt(0) ? 'bad' : 'good'} />
          <Stat name="Cash committed" value={money(r.cashAtRisk, cur)} hint="Production + fixed costs" />
          <Stat name="Break-even" value={r.breakEven === null ? 'Never' : `${r.breakEven} units`} hint={D(s.fixedCosts).eq(0) ? 'Enter fixed costs' : 'to cover fixed costs'} />
        </div>
        <Card title="Saved scenarios">
          <div className="inline"><input placeholder="Scenario name" value={title} onChange={(e) => setTitle(e.target.value)} />
            <button className="primary" disabled={!title} onClick={() => action.run(async () => {
              await must(sb.from('pricing_scenarios').insert({ business_id: bid, cost_sheet_id: sid, name: title, inputs: s,
                results: { unitCost: r.unitCost.toFixed(2), revenue: r.revenue.toFixed(2), profit: r.profit.toFixed(2), breakEven: r.breakEven } }).select().single()); setTitle('');
            })}>Save scenario</button></div>
          <Alert error={action.error} />
          <ul className="feed">{saved.data?.map((x) => <li key={x.id}><button className="link" onClick={() => setEdits(x.inputs)}>{x.name}</button><span>profit {money(x.results.profit, cur)} · {date(x.created_at)}</span><Link to={`/doc/pricing_report/${x.id}`}>Report</Link></li>)}</ul>
        </Card>
      </>}
    </>
  );
}

export function CostSheet() {
  const { id = '' } = useParams();
  const { bid, can, business } = useApp();
  const { data, error, reload } = useLoad(async () => {
    const sheet = await must<Row>(sb.from('cost_sheets').select('*').eq('id', id).eq('business_id', bid).single());
    const [product, version, bom, ops] = await Promise.all([
      must<Row>(sb.from('products').select('*').eq('id', sheet.product_id).single()),
      must<Row>(sb.from('product_versions').select('*').eq('id', sheet.version_id).single()),
      list('bom_lines', bid, { version_id: sheet.version_id }), list('operations', bid, { version_id: sheet.version_id }, 'seq'),
    ]);
    return { sheet, product, version, bom: sheet.snapshot?.materials ?? bom, ops: sheet.snapshot?.operations ?? ops };
  }, [id, bid]);
  const action = useAction(reload);
  if (!data) return <Page title="Cost sheet" back="/costing"><Loading error={error} /></Page>;
  const { sheet, product, version, bom, ops } = data;
  const m = (x: unknown) => money(x, sheet.currency);
  const update = (patch: Row) => must(sb.from('cost_sheets').update(patch).eq('id', id).select().single());
  return (
    <Page title={product.name} kicker={`Cost sheet · V${version.version_no} · ${sheet.name}`} back="/costing"
      actions={<><Link className="button" to={`/doc/cost_sheet/${id}`}>Export</Link><Link className="button" to={`/costing?tab=What-if+simulator&sheet=${id}`}>What-if</Link></>}>
      <p><Badge value={sheet.status} /> {sheet.approved_at && <span className="muted">Approved {date(sheet.approved_at)}. Frozen with its materials and labour.</span>}</p>
      <div className="stats">
        <Stat name="Materials" value={m(sheet.materials_cost)} /><Stat name="Labour" value={m(sheet.labour_cost)} />
        <Stat name="Unit cost" value={m(sheet.total_cost)} hint={`overhead ${m(sheet.overhead_per_unit)} + other ${m(sheet.other_per_unit)}`} />
        <Stat name="Wholesale" value={m(sheet.wholesale_price)} hint={`margin ${sheet.wholesale_margin_pct ?? '—'}%`} />
        <Stat name="Retail (ex VAT)" value={m(sheet.retail_price)} hint={`margin ${sheet.retail_margin_pct ?? '—'}%`} />
        <Stat name="Retail incl. VAT" value={m(sheet.retail_price_incl_vat)} hint={`VAT ${D(sheet.vat_rate)}%`} />
      </div>
      <Alert error={action.error} />
      <Card title="Price basis">
        <ul className="feed">
          {bom.map((l: Row) => <li key={l.id}><Badge value={l.price_basis} /><span>{l.component}: {String(D(l.consumption))} {l.unit} + {String(D(l.wastage_pct))}% × {m(l.unit_price)}</span></li>)}
          {ops.map((o: Row) => <li key={o.id}><Badge value="labour" /><span>{o.name}: {String(D(o.minutes))} min × {m(o.rate_per_minute)}</span></li>)}
        </ul>
        {!bom.length && !ops.length && <Empty>No materials or operations on this version yet.</Empty>}
      </Card>
      {sheet.status === 'draft' && can('costing') && <Card title="Adjust" actions={<>
        <button onClick={() => action.run(() => update({ updated_at: new Date().toISOString() }))}>Recalculate from BOM</button>
        {can('finance') && <button className="primary" onClick={() => confirm('Approve these costs? The sheet and its breakdown are frozen.') && action.run(() => update({ status: 'approved' }))}>Approve costs</button>}
      </>}>
        <Form key={sheet.updated_at} fields={[...inputs, h.n('vat_rate', 'VAT %', { required: true })]} initial={{ ...sheet, vat_rate: sheet.vat_rate }} submit="Save and recalculate"
          onSubmit={async (v) => { await update(v); reload(); }} />
      </Card>}
      {sheet.status !== 'draft' && business && <Card><p className="muted">To change approved costs, create a new cost sheet. History stays intact.</p></Card>}
    </Page>
  );
}
