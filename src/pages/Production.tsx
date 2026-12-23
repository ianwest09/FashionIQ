import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../lib/context';
import { list, listVersions, must, sb, type Row } from '../lib/supabase';
import { productionRisk, today } from '../lib/analysis';
import { D, sum } from '../lib/calc';
import { date, label, money } from '../lib/format';
import { Alert, Badge, Card, Empty, Form, Loading, Page, Stat, Tabs, useAction, useLoad } from '../ui/kit';
import { Resource } from '../ui/Resource';
import { CURRENCIES, R, fieldHelpers as h } from '../resources';

const STAGES = ['preparation', 'materials', 'pre_production_sample', 'cutting', 'sewing', 'finishing', 'quality_control', 'packing', 'shipped'];
const opt = (rows: Row[], text: (r: Row) => string) => rows.map((r) => ({ value: r.id, label: text(r) }));

export function Production() {
  const { bid, can, business } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useSearchParams();
  const tab = q.get('tab') ?? 'Orders';
  const { data, error, reload } = useLoad(() => Promise.all([list('production_orders', bid), list('products', bid, {}, 'name'), listVersions(bid),
    list('suppliers', bid, {}, 'name'), list('quotations', bid), list('purchase_orders', bid)]), [bid, tab]);
  if (!data) return <Page title="Production"><Loading error={error} /></Page>;
  const [orders, products, versions, suppliers, quotes, pos] = data;
  const name = (rows: Row[], id: string) => rows.find((r) => r.id === id)?.name ?? '—';
  const approved = versions.filter((v) => v.status === 'approved');
  const groups = Object.entries(quotes.reduce<Record<string, Row[]>>((a, x) => { (a[`${x.description.trim().toLowerCase()}|${x.currency}|${x.unit}`] ??= []).push(x); return a; }, {})).filter(([, v]) => v.length > 1);
  return (
    <Page title="Production" kicker="Sourcing & production">
      <Tabs tabs={['Orders', 'Suppliers', 'Quotations', 'Purchase orders']} value={tab} onChange={(x) => setQ({ tab: x }, { replace: true })} />
      {tab === 'Orders' && <>
        <Card title="Production orders">
          {!orders.length ? <Empty>No production orders. Approve a product version, then plan production.</Empty> :
            <table className="table"><thead><tr><th>Order</th><th>Qty</th><th>Stage</th><th>Due</th><th>Status</th></tr></thead><tbody>
              {orders.map((o) => <tr key={o.id}><td data-label="Order"><Link to={`/production/${o.id}`}>{o.number} · {name(products, o.product_id)}</Link></td><td data-label="Qty">{o.quantity}</td>
                <td data-label="Stage">{label(o.stage)}</td><td data-label="Due">{date(o.due_date)}</td><td data-label="Status"><Badge value={o.status} /></td></tr>)}
            </tbody></table>}
        </Card>
        {can('production') && <Card title="Plan production">
          {!approved.length ? <Empty>No approved versions yet. Only approved specifications can go into production.</Empty> :
            <Form submit="Create planned order" fields={[
              h.s('version_id', 'Approved version', opt(approved, (v) => `${name(products, v.product_id)} · V${v.version_no}`), { required: true }),
              h.s('manufacturer_id', 'Manufacturer', opt(suppliers.filter((s) => s.kind === 'manufacturer'), (s) => s.name)),
              h.n('quantity', 'Quantity', { required: true }), h.d('start_date', 'Start'), h.d('due_date', 'Due'), h.ta('notes', 'Notes')]}
              onSubmit={async (v) => { const version = approved.find((x) => x.id === v.version_id)!; const o = await must<Row>(sb.from('production_orders').insert({ ...v, business_id: bid, product_id: version.product_id }).select().single()); nav(`/production/${o.id}`); }} />}
        </Card>}
      </>}
      {tab === 'Suppliers' && <Resource {...R.suppliers} />}
      {tab === 'Quotations' && <>
        <Resource table="quotations" title="Quotations" noun="Quotation" area="production" onChanged={reload} empty="No quotations. Record only quotes you have actually received."
          fields={[h.s('supplier_id', 'Supplier', opt(suppliers, (s) => s.name), { required: true }), h.t('description', 'Item quoted', { required: true, hint: 'Use the same wording to compare suppliers.' }),
            h.t('reference', 'Quote reference'), h.s('product_id', 'For product', opt(products, (p) => p.name)), h.n('quantity', 'Quantity', { required: true }), h.t('unit', 'Unit', { required: true, def: 'unit' }),
            h.n('unit_price', 'Unit price', { required: true }), h.s('currency', 'Currency', CURRENCIES, { required: true, def: business!.currency }), h.n('lead_time_days', 'Lead time (days)'), h.d('received_on', 'Date received'), h.d('valid_until', 'Valid until'), h.n('delivery_cost', 'Delivery cost'), h.ta('terms', 'Terms'),
            h.s('status', 'Status', ['requested', 'received', 'accepted', 'rejected'], { required: true, def: 'received' })]}
          columns={[{ key: 'description', label: 'Item' }, { key: 'supplier_id', label: 'Supplier', render: (r) => name(suppliers, r.supplier_id) }, { key: 'unit_price', label: 'Unit price', kind: 'money' }, { key: 'quantity', label: 'Qty' }, { key: 'valid_until', label: 'Valid until', render: (r) => r.valid_until && r.valid_until < today() ? <Badge value={`Expired ${date(r.valid_until)}`} tone="bad" /> : date(r.valid_until) }, { key: 'status', label: 'Status', kind: 'badge' }]}
          rowActions={(r) => <Link to={`/doc/quotation/${r.id}`}>Export</Link>} />
        {groups.map(([key, rows]) => <Card key={key} title={`Comparison: ${rows[0].description}`} actions={<Link className="button" to={`/doc/supplier_comparison/${rows[0].id}`}>Export</Link>}>
          <table className="table"><thead><tr><th>Supplier</th><th>Unit price</th><th>Qty</th><th>Lead time</th><th>Valid until</th></tr></thead><tbody>
            {[...rows].sort((a, b) => Number(a.unit_price) - Number(b.unit_price)).map((r, i) => <tr key={r.id}><td data-label="Supplier">{name(suppliers, r.supplier_id)} {i === 0 && <Badge value="Lowest price" tone="good" />}</td>
              <td data-label="Unit price">{money(r.unit_price, r.currency)}</td><td data-label="Qty">{Number(r.quantity)}</td><td data-label="Lead time">{r.lead_time_days ?? '—'} days</td><td data-label="Valid until">{date(r.valid_until)}</td></tr>)}
          </tbody></table><p className="muted">Price is one factor. Check quality, minimums and lead time.</p></Card>)}
      </>}
      {tab === 'Purchase orders' && <>
        <Card title="Purchase orders">
          {!pos.length ? <Empty>No purchase orders.</Empty> : <table className="table"><thead><tr><th>Number</th><th>Supplier</th><th>Total</th><th>Status</th></tr></thead><tbody>
            {pos.map((p) => <tr key={p.id}><td data-label="Number"><Link to={`/po/${p.id}`}>{p.number}</Link></td><td data-label="Supplier">{name(suppliers, p.supplier_id)}</td><td data-label="Total">{money(p.total, p.currency)}</td><td data-label="Status"><Badge value={p.status} /></td></tr>)}
          </tbody></table>}
        </Card>
        {can('production') && <Card title="New purchase order">{!suppliers.length ? <Empty>Add a supplier first.</Empty> :
          <Form submit="Create draft" fields={[h.s('supplier_id', 'Supplier', opt(suppliers, (s) => s.name), { required: true }), h.s('currency', 'Currency', CURRENCIES, { required: true, def: business!.currency }), h.d('expected_on', 'Expected delivery'), h.t('terms', 'Payment and delivery terms', { def: business!.default_payment_terms ?? undefined })]}
            onSubmit={async (v) => { const p = await must<Row>(sb.from('purchase_orders').insert({ ...v, business_id: bid }).select().single()); nav(`/po/${p.id}`); }} />}</Card>}
      </>}
    </Page>
  );
}

export function PurchaseOrder() {
  const { id = '' } = useParams();
  const { bid, can } = useApp();
  const nav = useNavigate();
  const { data, error, reload } = useLoad(async () => {
    const po = await must<Row>(sb.from('purchase_orders').select('*').eq('id', id).eq('business_id', bid).single());
    const [supplier, lines, payments] = await Promise.all([must<Row>(sb.from('suppliers').select('*').eq('id', po.supplier_id).single()), list('po_lines', bid, { po_id: id }), list('supplier_payments', bid, { po_id: id }, 'paid_on')]);
    return { po, supplier, lines, payments };
  }, [id, bid]);
  const action = useAction(reload);
  if (!data) return <Page title="Purchase order" back="/production?tab=Purchase+orders"><Loading error={error} /></Page>;
  const { po, supplier, lines, payments } = data;
  const paid = sum(payments.map((p) => p.amount));
  // The released order stays on record; changes go into a linked draft that needs its own approval.
  const revise = () => confirm('Create a draft revision of this order? Cancel this one once the revision replaces it.') && action.run(async () => {
    const next = await must<Row>(sb.from('purchase_orders').insert({ business_id: bid, supplier_id: po.supplier_id, currency: po.currency, expected_on: po.expected_on, terms: po.terms, notes: `Revision of ${po.number}`, revision_of: po.id }).select().single());
    if (lines.length) await must(sb.from('po_lines').insert(lines.map((l) => ({ business_id: bid, po_id: next.id, material_id: l.material_id, description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price }))).select());
    nav(`/po/${next.id}`);
  });
  const go = (status: string, question: string) => confirm(question) && action.run(() => must(sb.from('purchase_orders').update({ status }).eq('id', id).select().single()));
  const total = money(po.total, po.currency);
  return (
    <Page title={po.number} kicker={`Purchase order · ${supplier.name}`} back="/production?tab=Purchase+orders" actions={<Link className="button" to={`/doc/purchase_order/${id}`}>Export</Link>}>
      <div className="stats"><Stat name="Total" value={total} /><Stat name="Status" value={<Badge value={po.status} />} hint={po.approved_at ? `Approved ${date(po.approved_at)}` : ''} /><Stat name="Expected" value={date(po.expected_on)} /></div>
      <div className="actions">
        {po.status === 'draft' && can('production') && <button className="primary" onClick={() => go('pending_approval', 'Send for approval? Lines will lock.')}>Request approval</button>}
        {po.status === 'pending_approval' && can('finance') && <><button className="primary" onClick={() => go('approved', `Approve spending of ${total} with ${supplier.name}?`)}>Approve</button><button onClick={() => go('draft', 'Return to draft?')}>Return</button></>}
        {po.status === 'approved' && can('finance') && <button className="primary" onClick={() => go('issued', `Mark as issued to ${supplier.name}? FASHION IQ does not send it: export and send it yourself.`)}>Mark as issued</button>}
        {po.status === 'issued' && can('production') && <button className="primary" onClick={() => go('received', 'Mark goods as received?')}>Mark received</button>}
        {po.status !== 'draft' && can('production') && <button onClick={revise}>Revise</button>}
        {!['received', 'cancelled'].includes(po.status) && can('production') && <button className="danger" onClick={() => go('cancelled', 'Cancel this purchase order?')}>Cancel order</button>}
      </div>
      <Alert error={action.error} />
      <Resource table="po_lines" title="Lines" noun="Line" area="production" match={{ po_id: id }} fixed={{ po_id: id }} readOnly={po.status !== 'draft'} onChanged={reload}
        fields={[h.t('description', 'Description', { required: true }), h.n('quantity', 'Quantity', { required: true }), h.t('unit', 'Unit', { required: true, def: 'unit' }), h.n('unit_price', `Unit price (${po.currency})`, { required: true })]}
        columns={[{ key: 'description', label: 'Item' }, { key: 'quantity', label: 'Qty', render: (r) => `${Number(r.quantity)} ${r.unit}` }, { key: 'unit_price', label: 'Price', render: (r) => money(r.unit_price, po.currency) }, { key: 'line_total', label: 'Total', render: (r) => money(r.line_total, po.currency) }]} />
      {['approved', 'issued', 'received'].includes(po.status) && <Card title="Supplier payments">
        <p>Paid {money(paid, po.currency)} · outstanding {money(D(po.total).minus(paid), po.currency)}</p>
        <ul className="feed">{payments.map((p) => <li key={p.id}><span>{money(p.amount, p.currency)}</span><span className="muted">{date(p.paid_on)} {p.method} {p.reference}</span></li>)}</ul>
        {can('finance') && <><p className="muted">This records a payment you have already made. FASHION IQ moves no money.</p>
          <Form key={payments.length} submit="Record payment" fields={[h.n('amount', 'Amount', { required: true, hint: 'Use a negative amount to reverse a mistake.' }), h.d('paid_on', 'Paid on', { required: true, def: today() }), h.t('method', 'Method'), h.t('reference', 'Reference')]}
            onSubmit={async (v) => { await must(sb.from('supplier_payments').insert({ ...v, business_id: bid, po_id: id, currency: po.currency }).select().single()); reload(); }} /></>}
      </Card>}
    </Page>
  );
}

export function ProductionOrder() {
  const { id = '' } = useParams();
  const { bid, can } = useApp();
  const { data, error, reload } = useLoad(async () => {
    const order = await must<Row>(sb.from('production_orders').select('*').eq('id', id).eq('business_id', bid).single());
    const [product, version, manufacturer, inspections, defects, samples, events] = await Promise.all([
      must<Row>(sb.from('products').select('*').eq('id', order.product_id).single()),
      listVersions(bid, order.product_id).then((all) => all.find((x) => x.id === order.version_id)!),
      order.manufacturer_id ? must<Row>(sb.from('suppliers').select('*').eq('id', order.manufacturer_id).single()) : Promise.resolve(undefined),
      list('inspections', bid, { order_id: id }), list('defects', bid, { order_id: id }), list('samples', bid, { version_id: order.version_id }), list('production_events', bid, { order_id: id }),
    ]);
    return { order, product, version, manufacturer, inspections, defects, samples, events };
  }, [id, bid]);
  const action = useAction(reload);
  if (!data) return <Page title="Production order" back="/production"><Loading error={error} /></Page>;
  const { order, product, version, manufacturer, inspections, defects } = data;
  const risk = productionRisk(order, can('techpack') ? data : { ...data, samples: undefined });
  const patch = (p: Row) => must(sb.from('production_orders').update(p).eq('id', id).select().single());
  const go = (status: string, q: string) => confirm(q) && action.run(() => patch({ status }));
  const open = !['completed', 'cancelled'].includes(order.status);
  return (
    <Page title={`${order.number} · ${product.name}`} kicker={`Version ${version.version_no} · ${order.quantity} units · ${manufacturer?.name ?? 'No manufacturer'}`} back="/production"
      actions={<>{can('techpack') && <Link className="button" to={`/doc/production_sheet/${id}`}>Production sheet</Link>}{can('quality_read') && <Link className="button" to={`/doc/qc_report/${id}`}>QC report</Link>}</>}>
      <div className="stats"><Stat name="Status" value={<Badge value={order.status} />} /><Stat name="Stage" value={label(order.stage)} /><Stat name="Due" value={date(order.due_date)} /><Stat name="Risk" value={<Badge value={risk.level} />} /></div>
      <div className="actions">
        {order.status === 'planned' && can('production') && <button className="primary" onClick={() => go('pending_approval', 'Request approval to commit this production?')}>Request approval</button>}
        {order.status === 'pending_approval' && can('admin') && <><button className="primary" onClick={() => go('approved', `Approve production of ${order.quantity} × ${product.name} (V${version.version_no})? Quantity, version and manufacturer lock.`)}>Approve production</button><button onClick={() => go('planned', 'Return to planning?')}>Return</button></>}
        {order.status === 'approved' && can('production') && <button className="primary" onClick={() => go('in_progress', 'Start production?')}>Start production</button>}
        {order.status === 'in_progress' && can('production') && <button className="primary" onClick={() => go('completed', 'Mark production complete?')}>Complete</button>}
        {open && can('production') && <button className="danger" onClick={() => go('cancelled', 'Cancel this production order?')}>Cancel</button>}
        {can('techpack') && <Link className="button" to={`/products/${product.id}`}>View approved spec</Link>}
      </div>
      <Alert error={action.error} />
      <Card title="Production Risk Monitor">
        {risk.risks.length ? <ul className="feed">{risk.risks.map((r, i) => <li key={i}><Badge value={r.level} />{r.text}</li>)}</ul> : <Empty>No rule-based risks detected.</Empty>}
        {open && can('production') && <label className="check"><input type="checkbox" checked={order.materials_confirmed} onChange={(e) => action.run(() => patch({ materials_confirmed: e.target.checked }))} /><span>Materials confirmed as available</span></label>}
      </Card>
      {open && can('production') && <Card title="Update progress">
        <Form key={data.events.length} submit="Record progress" fields={[h.s('stage', 'Stage', STAGES, { required: true, def: order.stage }), h.n('units_done', 'Units completed at this stage'), h.d('occurred_on', 'Date', { def: new Date().toISOString().slice(0, 10), required: true }), h.ta('note', 'Note')]}
          onSubmit={async (v) => { await must(sb.from('production_events').insert({ ...v, business_id: bid, order_id: id }).select().single()); await patch({ stage: v.stage }); reload(); }} />
      </Card>}
      {data.events.length > 0 && <Card title="Timeline"><ul className="feed">{data.events.map((e) => <li key={e.id}><Badge value={e.stage} /><span>{date(e.occurred_on)} {e.units_done != null && `· ${e.units_done} units`} {e.note}</span></li>)}</ul></Card>}
      <Resource table="inspections" title="Quality inspections" noun="Inspection" area="quality" match={{ order_id: id }} fixed={{ order_id: id }} onChanged={reload}
        intro={<p className="muted">Check: measurements against chart and tolerance, colour, fabric faults, seams and stitch density, appearance, fit against the approved sample, odour, stray needles or pins, labels and packaging.</p>}
        fields={[h.s('inspection_type', 'Type', ['pre_production', 'inline', 'final'], { required: true, def: 'final' }), h.d('inspected_on', 'Date'), h.n('inspected_qty', 'Units inspected', { required: true }), h.n('passed_qty', 'Units passed', { required: true }), h.s('result', 'Result', ['pending', 'pass', 'conditional', 'fail'], { required: true, def: 'pending' }), h.ta('notes', 'Notes')]}
        columns={[{ key: 'inspected_on', label: 'Date', kind: 'date' }, { key: 'inspection_type', label: 'Type', kind: 'badge' }, { key: 'passed_qty', label: 'Passed', render: (r) => `${r.passed_qty} / ${r.inspected_qty}` }, { key: 'result', label: 'Result', kind: 'badge' }]} />
      {inspections.length > 0 && <Resource table="defects" title="Defects & corrective actions" noun="Defect" area="quality" match={{ order_id: id }} fixed={{ order_id: id }} onChanged={reload}
        fields={[h.s('inspection_id', 'Found in inspection', inspections.map((i) => ({ value: i.id, label: `${label(i.inspection_type)} ${date(i.inspected_on)}` })), { required: true }),
          h.s('category', 'Category', ['measurement', 'colour', 'fabric', 'seams_stitching', 'appearance', 'fit', 'odour', 'safety', 'labelling_packaging', 'pattern_matching', 'other'], { required: true }),
          h.s('severity', 'Severity', ['minor', 'major', 'critical'], { required: true, def: 'minor' }), h.n('quantity', 'Units affected', { required: true, def: '1' }), h.ta('description', 'What is wrong', { required: true }),
          h.ta('corrective_action', 'Corrective action'), h.s('action_status', 'Action status', ['open', 'in_progress', 'closed'], { required: true, def: 'open' }), h.d('action_due', 'Action due')]}
        columns={[{ key: 'category', label: 'Defect', kind: 'badge' }, { key: 'severity', label: 'Severity', kind: 'badge' }, { key: 'quantity', label: 'Units' }, { key: 'description', label: 'Detail' }, { key: 'action_status', label: 'Action', kind: 'badge' }]} />}
      {!defects.length && inspections.length > 0 && <p className="muted">No defects recorded.</p>}
    </Page>
  );
}
