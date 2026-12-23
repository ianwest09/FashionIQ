import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../lib/context';
import { list, must, sb, type Row } from '../lib/supabase';
import { failureAnalysis } from '../lib/analysis';
import { sum } from '../lib/calc';
import { date, label, money } from '../lib/format';
import { Alert, Badge, Card, Empty, Form, Loading, Page, Stat, Tabs, useAction, useLoad } from '../ui/kit';
import { Resource } from '../ui/Resource';
import { CURRENCIES, R, fieldHelpers as h } from '../resources';

const opt = (rows: Row[], text: (r: Row) => string) => rows.map((r) => ({ value: r.id, label: text(r) }));

export function Customers() {
  const { bid, can, business } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useSearchParams();
  const tab = q.get('tab') ?? 'Customers';
  const { data, error, reload } = useLoad(async () => {
    const [products, customers, sales, items, feedback, defects, orders, sheets, stock, balances, levels, collections] = await Promise.all([
      list('products', bid, {}, 'name'), list('customers', bid, {}, 'name'), list('sales', bid), list('sale_items', bid), list('feedback', bid), list('defects', bid),
      list('production_orders', bid), list('cost_sheets', bid), list('inventory_items', bid),
      must<Row[]>(sb.from('sale_balances').select('*').eq('business_id', bid).order('sale_date', { ascending: false })),
      must<Row[]>(sb.from('inventory_levels').select('*').eq('business_id', bid)), list('collections', bid)]);
    return { products, customers, sales, items, feedback, defects, orders, sheets, stock, balances, levels, collections };
  }, [bid, tab]);
  const action = useAction(reload);
  if (!data) return <Page title="Customers"><Loading error={error} /></Page>;
  const pname = (id: string) => data.products.find((p) => p.id === id)?.name ?? '—';
  const cname = (id: string) => data.customers.find((p) => p.id === id)?.name ?? 'Walk-in';
  const repeat = data.customers.filter((c) => data.sales.filter((s) => s.customer_id === c.id && ['confirmed', 'fulfilled'].includes(s.status)).length > 1).length;
  return (
    <Page title="Customers & sales" kicker="Customer intelligence">
      <Tabs tabs={['Customers', 'Sales', 'Inventory', 'Feedback', 'Performance', 'Marketing']} value={tab} onChange={(x) => setQ({ tab: x }, { replace: true })} />
      {tab === 'Customers' && <><div className="stats"><Stat name="Customers" value={data.customers.length} /><Stat name="Repeat buyers" value={repeat} /></div><Resource {...R.customers} /></>}
      {tab === 'Sales' && (!can('money_read') ? <Card><Empty>Your role does not include sales records.</Empty></Card> : <>
        <Card title="Sales">
          {!data.balances.length ? <Empty>No sales recorded.</Empty> : <table className="table"><thead><tr><th>Sale</th><th>Customer</th><th>Total</th><th>Owing</th><th>Status</th></tr></thead><tbody>
            {data.balances.map((s) => <tr key={s.id}><td data-label="Sale"><Link to={`/sales/${s.id}`}>{s.number} · {date(s.sale_date)}</Link></td><td data-label="Customer">{cname(s.customer_id)}</td>
              <td data-label="Total">{money(s.total, s.currency)}</td><td data-label="Owing">{money(s.balance, s.currency)}</td><td data-label="Status"><Badge value={s.status} /></td></tr>)}
          </tbody></table>}
        </Card>
        {can('sales') && <Card title="New sale"><Form submit="Create draft sale" fields={[h.s('customer_id', 'Customer', opt(data.customers, (c) => c.name)), h.t('channel', 'Channel (market, online, wholesale…)'), h.d('sale_date', 'Sale date', { def: new Date().toISOString().slice(0, 10), required: true }), h.d('due_date', 'Payment due'), h.s('currency', 'Currency', CURRENCIES, { required: true, def: business!.currency })]}
          onSubmit={async (v) => { const s = await must<Row>(sb.from('sales').insert({ ...v, business_id: bid }).select().single()); nav(`/sales/${s.id}`); }} /></Card>}
      </>)}
      {tab === 'Inventory' && <>
        <Card title="Stock on hand">
          {!data.levels.length ? <Empty>No stock lines yet. Add a variant below, then record a movement.</Empty> : <table className="table"><thead><tr><th>Product</th><th>Variant</th><th>Location</th><th>On hand</th></tr></thead><tbody>
            {data.levels.map((l) => <tr key={l.id}><td data-label="Product">{pname(l.product_id)}</td><td data-label="Variant">{[l.size, l.colour].filter(Boolean).join(' · ') || '—'}</td><td data-label="Location">{l.location}</td>
              <td data-label="On hand">{l.on_hand} {l.on_hand <= l.reorder_level && <Badge value="Low" tone="bad" />}</td></tr>)}
          </tbody></table>}
        </Card>
        {can('work') && <div className="grid2">
          <Card title="Add variant">{!data.products.length ? <Empty>Add a product first.</Empty> : <Form key={data.stock.length} submit="Add variant" fields={[h.s('product_id', 'Product', opt(data.products, (p) => p.name), { required: true }), h.t('size', 'Size', { required: true }), h.t('colour', 'Colour', { required: true }), h.t('location', 'Location', { def: 'Studio', required: true }), h.n('reorder_level', 'Warn at or below', { def: '0', required: true })]}
            onSubmit={async (v) => { await must(sb.from('inventory_items').insert({ ...v, business_id: bid }).select().single()); reload(); }} />}</Card>
          <Card title="Record stock movement">{!data.stock.length ? <Empty>Add a variant first.</Empty> : <Form key={data.levels.reduce((a, l) => a + l.on_hand, 0)} submit="Record" fields={[h.s('item_id', 'Variant', opt(data.stock, (s) => `${pname(s.product_id)} ${s.size} ${s.colour}`), { required: true }), h.s('kind', 'Movement', ['production_in', 'purchase_in', 'sale_out', 'return_in', 'adjustment', 'damaged_out'], { required: true }), h.n('quantity', 'Units', { required: true, hint: 'Outgoing types subtract automatically. Adjustments may be negative.' }), h.t('note', 'Note')]}
            onSubmit={async (v) => { const n = parseInt(v.quantity, 10); const quantity = v.kind === 'adjustment' ? n : (v.kind.endsWith('_out') ? -Math.abs(n) : Math.abs(n)); await must(sb.from('inventory_movements').insert({ ...v, quantity, business_id: bid }).select().single()); reload(); }} />}</Card>
        </div>}
      </>}
      {tab === 'Feedback' && <Resource table="feedback" title="Feedback & returns" noun="Feedback" area="work" onChanged={reload}
        fields={[h.s('product_id', 'Product', opt(data.products, (p) => p.name), { required: true }), h.s('customer_id', 'Customer', opt(data.customers, (p) => p.name)), h.s('kind', 'Type', ['return', 'complaint', 'fit', 'quality', 'compliment', 'suggestion'], { required: true }),
          h.t('reason', 'Reason (e.g. too small)'), h.s('rating', 'Rating', ['1', '2', '3', '4', '5']), h.ta('detail', 'What they said', { required: true }), h.d('received_on', 'Date')]}
        columns={[{ key: 'product_id', label: 'Product', render: (r) => pname(r.product_id) }, { key: 'kind', label: 'Type', kind: 'badge' }, { key: 'detail', label: 'Detail' }, { key: 'received_on', label: 'Date', kind: 'date' }]} />}
      {tab === 'Performance' && <>
        <p className="muted">Product Failure Analysis uses only your sales, feedback, quality and cost records.</p>
        <Alert error={action.error} />
        {!data.products.length ? <Card><Empty>No products to analyse.</Empty></Card> : data.products.map((p) => {
          const a = failureAnalysis({ product: p, ...data });
          return <Card key={p.id} title={p.name} actions={can('work') && <button onClick={() => action.run(async () => { const s = await must<Row>(sb.from('assessments').insert({ business_id: bid, kind: 'failure_analysis', subject_id: p.id, title: `${p.name} performance`, result: { sections: [{ title: 'Signals', items: a.signals }], summary: a } }).select().single()); location.hash = `#/doc/report/${s.id}`; })}>Report</button>}>
            <p>{a.units} sold · {a.made} made · {a.returns} returns {can('money_read') && `· revenue ${money(a.revenue, business!.currency)}`}</p>
            {a.signals.length ? <ul className="feed">{a.signals.map((s, i) => <li key={i}><Badge value={s.basis} />{label(s.text)}</li>)}</ul> : <Empty>No warning signals in current records.</Empty>}
          </Card>;
        })}
      </>}
      {tab === 'Marketing' && <Resource table="campaigns" title="Marketing campaigns" noun="Campaign" area="sales"
        fields={[h.t('name', 'Campaign', { required: true }), h.t('channel', 'Channel'), h.ta('objective', 'Objective (measurable)'), h.ta('message', 'One clear message'), h.s('collection_id', 'Collection', opt(data.collections, (c) => c.name)),
          h.n('budget', 'Budget'), h.n('spend', 'Actual spend'), h.s('currency', 'Currency', CURRENCIES, { required: true, def: business!.currency }), h.d('starts_on', 'Starts'), h.d('ends_on', 'Ends'), h.s('status', 'Status', ['planned', 'active', 'finished', 'cancelled'], { required: true, def: 'planned' }), h.ta('results', 'Results measured')]}
        columns={[{ key: 'name', label: 'Campaign' }, { key: 'channel', label: 'Channel' }, { key: 'budget', label: 'Budget', kind: 'money' }, { key: 'spend', label: 'Spend', kind: 'money' }, { key: 'status', label: 'Status', kind: 'badge' }]} />}
    </Page>
  );
}

export function Sale() {
  const { id = '' } = useParams();
  const { bid, can } = useApp();
  const { data, error, reload } = useLoad(async () => {
    const [sale, payments, products, items] = await Promise.all([
      must<Row>(sb.from('sales').select('*').eq('id', id).eq('business_id', bid).single()), list('payments', bid, { sale_id: id }), list('products', bid, {}, 'name'), list('sale_items', bid, { sale_id: id })]);
    return { sale, payments, products, items };
  }, [id, bid]);
  const action = useAction(reload);
  if (!data) return <Page title="Sale" back="/customers?tab=Sales"><Loading error={error} /></Page>;
  const { sale, payments, products, items } = data;
  const paid = sum(payments.map((p) => p.amount));
  const balance = sum([sale.total]).minus(paid);
  const m = (v: unknown) => money(v, sale.currency);
  const go = (status: string, q: string) => confirm(q) && action.run(() => must(sb.from('sales').update({ status }).eq('id', id).select().single()));
  return (
    <Page title={sale.number} kicker={`Sale · ${date(sale.sale_date)} · ${sale.channel ?? ''}`} back="/customers?tab=Sales">
      <div className="stats"><Stat name="Total" value={m(sale.total)} /><Stat name="Paid" value={m(paid)} /><Stat name="Owing" value={m(balance)} tone={balance.gt(0) ? 'warn' : ''} /><Stat name="Status" value={<Badge value={sale.status} />} /></div>
      {can('sales') && <div className="actions">
        {sale.status === 'draft' && <button className="primary" disabled={!items.length} onClick={() => go('confirmed', 'Confirm this sale? Items and totals become permanent.')}>Confirm sale</button>}
        {sale.status === 'confirmed' && <button className="primary" onClick={() => go('fulfilled', 'Mark as fulfilled? Remember to record the stock movement.')}>Mark fulfilled</button>}
        {sale.status !== 'cancelled' && <button className="danger" onClick={() => go('cancelled', 'Cancel this sale? The record is kept.')}>Cancel sale</button>}
      </div>}
      <Alert error={action.error} />
      <Resource table="sale_items" title="Items" noun="Item" area="sales" match={{ sale_id: id }} fixed={{ sale_id: id }} readOnly={sale.status !== 'draft'} onChanged={reload}
        fields={[h.s('product_id', 'Product', opt(products, (p) => p.name), { required: true }), h.t('size', 'Size'), h.t('colour', 'Colour'), h.n('quantity', 'Quantity', { required: true, def: '1' }), h.n('unit_price', `Unit price (${sale.currency})`, { required: true })]}
        columns={[{ key: 'product_id', label: 'Product', render: (r) => products.find((p) => p.id === r.product_id)?.name }, { key: 'size', label: 'Size' }, { key: 'quantity', label: 'Qty' }, { key: 'unit_price', label: 'Price', render: (r) => m(r.unit_price) }, { key: 'line_total', label: 'Total', render: (r) => m(r.line_total) }]} />
      <Card title="Payments">
        {payments.length ? <ul className="feed">{payments.map((p) => <li key={p.id}><Badge value={p.method ?? 'payment'} />{m(p.amount)} on {date(p.paid_on)} {p.reference}</li>)}</ul> : <Empty>No payments recorded.</Empty>}
        {can('money_read') && sale.status !== 'draft' && <Form key={payments.length} submit="Record payment" fields={[h.n('amount', 'Amount', { required: true, hint: 'Use a negative amount to record a refund or correction.' }), h.d('paid_on', 'Date', { def: new Date().toISOString().slice(0, 10), required: true }), h.t('method', 'Method'), h.t('reference', 'Reference')]}
          onSubmit={async (v) => { if (!confirm(`Record ${m(v.amount)}? Payments cannot be edited or deleted.`)) return; await must(sb.from('payments').insert({ ...v, currency: sale.currency, sale_id: id, business_id: bid }).select().single()); reload(); }} />}
      </Card>
    </Page>
  );
}
