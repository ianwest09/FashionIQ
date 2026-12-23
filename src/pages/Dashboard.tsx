import { Link } from 'react-router-dom';
import { useApp } from '../lib/context';
import { loadBusinessData } from '../lib/data';
import { productionRisk, realityCheck, today } from '../lib/analysis';
import { list, must, sb, type Row } from '../lib/supabase';
import { D, sum } from '../lib/calc';
import { date, label, money } from '../lib/format';
import { Badge, Card, Empty, Loading, Page, Stat, useLoad } from '../ui/kit';
import { Resource } from '../ui/Resource';
import { R } from '../resources';

type Item = { kind: 'Approval' | 'Risk' | 'Issue' | 'Warning'; text: string; to: string; tone: string };

export default function Dashboard() {
  const { business, bid, can } = useApp();
  const { data, error, reload } = useLoad(async () => {
    const d = await loadBusinessData(business!, ['inspections', 'defects', 'samples', 'production_events', 'purchase_orders', 'quotations', 'tasks', 'approval_requests', 'payments', 'collections', 'sale_items', 'supplier_payments']);
    const [levels, balances] = await Promise.all([
      must<Row[]>(sb.from('inventory_levels').select('*').eq('business_id', bid)),
      must<Row[]>(sb.from('sale_balances').select('*').eq('business_id', bid)),
    ]);
    return { ...d, levels: levels ?? [], balances: balances ?? [] };
  }, [bid]);
  if (!data) return <Page title="Dashboard"><Loading error={error} /></Page>;
  const x = data.all, cur = business!.currency;
  const name = (id: string) => data.products.find((p) => p.id === id)?.name ?? 'Product';

  const items: Item[] = [];
  const add = (kind: Item['kind'], text: string, to: string) => items.push({ kind, text, to, tone: kind === 'Approval' ? 'info' : kind === 'Warning' ? 'warn' : 'bad' });
  data.versions.filter((v) => v.status === 'in_review').forEach((v) => add('Approval', `${name(v.product_id)} version ${v.version_no} awaits approval`, `/products/${v.product_id}`));
  x.purchase_orders.filter((p) => p.status === 'pending_approval').forEach((p) => add('Approval', `${p.number} for ${money(p.total, p.currency)} awaits approval`, `/po/${p.id}`));
  data.orders.filter((o) => o.status === 'pending_approval').forEach((o) => add('Approval', `${o.number}: ${o.quantity} × ${name(o.product_id)} awaits approval`, `/production/${o.id}`));
  x.approval_requests.filter((a) => a.status === 'pending').forEach((a) => add('Approval', `Recommendation: ${a.title}`, '/assistant'));
  for (const o of data.orders.filter((o) => !['completed', 'cancelled'].includes(o.status))) {
    const r = productionRisk(o, { version: data.versions.find((v) => v.id === o.version_id), manufacturer: data.suppliers.find((s) => s.id === o.manufacturer_id),
      inspections: x.inspections.filter((i) => i.order_id === o.id), defects: x.defects.filter((i) => i.order_id === o.id), samples: can('techpack') ? x.samples : undefined, events: x.production_events.filter((i) => i.order_id === o.id) });
    if (r.level !== 'low') add('Risk', `${o.number} ${name(o.product_id)}: ${r.risks[0].text}`, `/production/${o.id}`);
  }
  const openDefects = x.defects.filter((d) => d.action_status !== 'closed');
  if (openDefects.length) add('Issue', `${openDefects.length} quality defect record(s) need corrective action`, `/production/${openDefects[0].order_id}`);
  const overdue = data.balances.filter((s) => s.status !== 'cancelled' && s.status !== 'draft' && D(s.balance).gt(0) && s.due_date && s.due_date < today());
  overdue.forEach((s) => add('Issue', `${s.number}: ${money(s.balance, s.currency)} overdue`, `/sales/${s.id}`));
  data.levels.filter((l) => l.on_hand <= l.reorder_level).slice(0, 5).forEach((l) => add('Warning', `Low stock: ${name(l.product_id)} ${l.size} ${l.colour} (${l.on_hand})`, '/customers'));
  const uncosted = data.products.filter((p) => !data.sheets.some((s) => s.product_id === p.id));
  if (can('costing') && uncosted.length) add('Warning', `${uncosted.length} product(s) without a cost sheet`, '/costing');
  x.quotations.filter((q) => q.status === 'received' && q.valid_until && q.valid_until < today()).forEach((q) => add('Warning', `Quote "${q.description}" has expired`, '/production'));

  const deadlines: { on: string; text: string; to: string }[] = [
    ...data.orders.filter((o) => o.due_date && !['completed', 'cancelled'].includes(o.status)).map((o) => ({ on: o.due_date, text: `${o.number} production due`, to: `/production/${o.id}` })),
    ...x.tasks.filter((t) => t.due_date && t.status === 'open').map((t) => ({ on: t.due_date, text: t.title, to: '/' })),
    ...x.collections.flatMap((c) => [['design_deadline', 'design'], ['production_deadline', 'production'], ['launch_date', 'launch']].filter(([k]) => c[k] && c[k] >= today()).map(([k, w]) => ({ on: c[k], text: `${c.name} ${w}`, to: '/products' }))),
  ].sort((a, b) => a.on.localeCompare(b.on)).slice(0, 8);

  const month = today().slice(0, 7);
  const confirmed = data.sales.filter((s) => ['confirmed', 'fulfilled'].includes(s.status) && s.currency === cur);
  const revenue = sum(confirmed.filter((s) => s.sale_date?.startsWith(month)).map((s) => s.total));
  const owed = sum(data.balances.filter((s) => ['confirmed', 'fulfilled'].includes(s.status) && s.currency === cur).map((s) => s.balance));
  const actions = realityCheck(data).find((s) => s.title === 'Recommended next actions')!.items;
  const active = data.orders.filter((o) => !['completed', 'cancelled'].includes(o.status));
  const totalSales = sum(confirmed.map((s) => s.total));
  const committed = x.purchase_orders.filter((p) => ['approved', 'issued', 'received'].includes(p.status) && p.currency === cur);
  const payable = sum(committed.map((p) => p.total)).minus(sum(x.supplier_payments.filter((p) => committed.some((o) => o.id === p.po_id)).map((p) => p.amount)));
  // Gross profit is an estimate: sold quantity against the newest cost sheet of each product.
  const sold = x.sale_items.filter((i) => confirmed.some((s) => s.id === i.sale_id));
  const costOf = (id: string) => [...data.sheets].filter((s) => s.product_id === id && s.currency === cur).sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.total_cost;
  const costed = sold.filter((i) => costOf(i.product_id) !== undefined);
  const costedSales = sum(costed.map((i) => i.line_total));
  const grossProfit = costedSales.minus(sum(costed.map((i) => D(i.quantity).times(D(costOf(i.product_id))))));

  return (
    <Page title="Dashboard" kicker={business!.name}>
      <div className="actions">
        {([['Product', '/products', 'design'], ['Collection', '/products?tab=Collections', 'brand'], ['Cost sheet', '/costing', 'finance'], ['Supplier', '/production?tab=Suppliers', 'production'], ['Production order', '/production', 'production'], ['Customer', '/customers', 'sales'], ['Document', '/documents', 'work']] as const)
          .filter(([, , area]) => can(area)).map(([text, to]) => <Link key={text} className="button" to={to}>+ {text}</Link>)}
      </div>
      {can('money_read') && <div className="stats">
        <Stat name="Total sales" value={money(totalSales, cur)} hint={`${confirmed.length} confirmed orders`} />
        <Stat name="Gross profit (estimate)" value={costed.length ? money(grossProfit, cur) : '—'} hint={costed.length ? `margin ${costedSales.gt(0) ? grossProfit.times(100).div(costedSales).toFixed(1) : '—'}%${sold.length > costed.length ? `, ${sold.length - costed.length} line(s) uncosted` : ''}` : 'Needs sales of costed products'} />
        {can('costing') && <Stat name="Owed to suppliers" value={money(payable, cur)} />}
      </div>}
      <div className="stats">
        <Stat name="Collections" value={x.collections.filter((c) => c.status !== 'archived').length} />
        <Stat name="Awaiting approval" value={data.versions.filter((v) => v.status === 'in_review').length} />
        {can('costing') && <Stat name="Open quotes" value={x.quotations.filter((q) => ['requested', 'received'].includes(q.status) && !(q.valid_until && q.valid_until < today())).length} />}
        <Stat name="Quality issues" value={openDefects.length} />
      </div>
      <div className="stats">
        <Stat name="Needs attention" value={items.length} tone={items.length ? 'warn' : ''} />
        <Stat name="Products" value={data.products.length} hint={`${data.versions.filter((v) => v.status === 'approved').length} approved versions`} />
        <Stat name="In production" value={active.length} hint={`${active.reduce((a, o) => a + o.quantity, 0)} units`} />
        {can('money_read') && <><Stat name="Sales this month" value={money(revenue, cur)} hint="Confirmed sales" /><Stat name="Owed to you" value={money(owed, cur)} hint={`${overdue.length} overdue`} /></>}
      </div>
      <Card title="Decision Centre" className="decision">
        {!items.length ? <Empty>Nothing is waiting for a decision.</Empty> : (
          <ul className="feed">{items.slice(0, 20).map((i, k) => <li key={k}><Badge value={i.kind} tone={i.tone} /><Link to={i.to}>{i.text}</Link></li>)}</ul>
        )}
      </Card>
      <div className="grid2">
        <Card title="What to do next">
          {actions.length ? <ol className="next">{actions.map((a, i) => <li key={i}>{a.text}</li>)}</ol> : <Empty>No gaps found by the rule checks.</Empty>}
          <Link to="/business?tab=Reality+Check" className="button">Run Business Reality Check</Link>
        </Card>
        <Card title="Upcoming deadlines">
          {deadlines.length ? <ul className="feed">{deadlines.map((d, i) => <li key={i}><Badge value={date(d.on)} tone={d.on < today() ? 'bad' : ''} /><Link to={d.to}>{label(d.text)}</Link></li>)}</ul> : <Empty>No dated work yet.</Empty>}
        </Card>
      </div>
      <Resource {...R.tasks} onChanged={reload} />
    </Page>
  );
}
export { list };
