import { useState } from 'react';
import { cashFlow, overheadPerUnit } from '../lib/plan';
import { downloadCsv } from '../lib/csv';
import { useApp } from '../lib/context';
import { must, sb, type Row } from '../lib/supabase';
import { money } from '../lib/format';
import { Alert, Badge, Card, Empty, Loading, Stat, useAction, useLoad } from '../ui/kit';

const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-ZA', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export function Overhead({ entries }: { entries: Row[] }) {
  const { bid, business } = useApp();
  const cur = business!.currency;
  const saved = useLoad(() => must<Row[]>(sb.from('pricing_defaults').select('*').eq('business_id', bid)), [bid]);
  const [typed, setTyped] = useState<string>();
  const action = useAction(saved.reload);
  if (!saved.data) return <Card title="Overhead per garment"><Loading error={saved.error} /></Card>;
  const current = saved.data[0];
  const units = typed ?? String(current?.planned_units_per_month ?? '');
  const r = overheadPerUnit(entries, cur, units);
  return (
    <Card title="Overhead per garment">
      <p className="muted">Your monthly fixed costs shared over the garments you plan to make in a month.</p>
      {!r.lines.length ? <Empty>Add your monthly fixed costs (rent, electricity, software…) below first.</Empty> : <>
        <ul className="feed">{r.lines.map((e) => <li key={e.id}><Badge value={e.basis} /><span>{e.description}</span><span>{money(e.amount, cur)}</span></li>)}</ul>
        <label className="wide"><span>Garments you plan to make per month</span><input name="planned_units" inputMode="numeric" value={units} onChange={(e) => setTyped(e.target.value.trim())} /></label>
        <div className="stats">
          <Stat name="Monthly fixed costs" value={money(r.monthly, cur)} />
          <Stat name="Overhead per garment" value={r.perUnit ? money(r.perUnit, cur) : '—'} hint={r.perUnit ? 'rounded up to the cent' : 'enter a whole number above 0'} />
        </div>
        <p className="muted">Assumes you make and sell that number every month. Make fewer and each garment carries more.
          {r.estimated > 0 && ` ${r.estimated} of these costs ${r.estimated === 1 ? 'is an estimate' : 'are estimates'}.`}
          {r.otherCurrency > 0 && ` ${r.otherCurrency} in another currency left out.`}</p>
        <button className="primary" disabled={!r.perUnit || action.busy} onClick={() => action.run(() => must(sb.from('pricing_defaults')
          .upsert({ business_id: bid, planned_units_per_month: units, overhead_per_unit: r.perUnit!.toFixed(2), updated_at: new Date().toISOString() }, { onConflict: 'business_id' }).select().single()))}>Use for new cost sheets</button>
        {current && <p className="muted" role="status">New cost sheets currently start with {money(current.overhead_per_unit, cur)} overhead.</p>}
        <Alert error={action.error} />
      </>}
    </Card>
  );
}

export function CashFlow({ entries }: { entries: Row[] }) {
  const { business } = useApp();
  const cur = business!.currency;
  if (!entries.length) return null;
  const f = cashFlow(entries, cur, new Date().toISOString().slice(0, 7));
  return (
    <Card title="12-month cash flow plan" actions={<button onClick={() => downloadCsv('cash-flow', f.rows.map((r) => ({ month: r.month, currency: cur, money_in: r.moneyIn.toFixed(2), money_out: r.moneyOut.toFixed(2), closing_balance: r.closing.toFixed(2) })))}>CSV</button>}>
      <p>{f.firstShortfall ? <><Badge value="Shortfall" tone="bad" /> Cash runs out in {monthName(f.firstShortfall)} on these figures. Lowest point: {money(f.lowest, cur)}.</>
        : <><Badge value="No shortfall" tone="good" /> Lowest balance in the 12 months: {money(f.lowest, cur)}.</>}</p>
      <div className="scroll"><table className="chart"><thead><tr><th>Month</th><th>In</th><th>Out</th><th>Closing</th></tr></thead><tbody>
        {f.rows.map((r) => <tr key={r.month}><th>{monthName(r.month)}</th><td>{money(r.moneyIn, cur)}</td><td>{money(r.moneyOut, cur)}</td><td>{money(r.closing, cur)}</td></tr>)}
      </tbody></table></div>
      <p className="muted">A projection, not a record. {entries.some((e) => e.kind === 'cash_on_hand') ? `Starts from ${money(f.opening, cur)} cash on hand.` : 'No cash on hand is recorded, so this starts from zero.'} Monthly costs and forecast revenue repeat from the month they are dated; funding, startup costs and expenses count once. Customer orders and purchase orders are not included.
        {f.leftOut > 0 && ` ${f.leftOut} one-off ${f.leftOut === 1 ? 'figure' : 'figures'} dated before this month ${f.leftOut === 1 ? 'is' : 'are'} assumed to be in your cash already.`}
        {f.otherCurrency > 0 && ` ${f.otherCurrency} in another currency left out.`}</p>
    </Card>
  );
}
