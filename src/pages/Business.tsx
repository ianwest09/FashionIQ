import { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useApp } from '../lib/context';
import { list, must, sb } from '../lib/supabase';
import { loadBusinessData } from '../lib/data';
import { realityCheck } from '../lib/analysis';
import { breakEvenUnits, D, sum } from '../lib/calc';
import { money } from '../lib/format';
import { Alert, Badge, Card, Empty, Form, Loading, Page, Stat, Tabs, useAction, useLoad, type FieldDef } from '../ui/kit';
import { Resource } from '../ui/Resource';
import { R } from '../resources';
import { CashFlow, Overhead } from './Planning';

const TABS = ['Builder', 'Brand', 'Customers', 'Research', 'Strategy', 'Finances', 'Reality Check'];
const t = (name: string, label: string, hint?: string): FieldDef => ({ name, label, type: 'textarea', hint });

const BUILDER: FieldDef[] = [
  { name: 'name', label: 'Business name', required: true }, { name: 'legal_name', label: 'Legal name' },
  { name: 'business_type', label: 'Business type', type: 'select', options: ['sole_proprietor', 'private_company', 'partnership', 'cooperative', 'non_profit', 'other'] },
  { name: 'registration_number', label: 'Registration number' }, { name: 'tax_reference', label: 'Tax reference' }, { name: 'website', label: 'Website', type: 'url' },
  { name: 'stage', label: 'Stage', type: 'select', options: ['idea', 'pre_launch', 'launched', 'growing', 'established'] },
  { name: 'business_model', label: 'Business model', type: 'select', options: ['made_to_order', 'ready_to_wear', 'bespoke', 'wholesale', 'manufacturer', 'studio_service'] },
  t('description', 'The idea: what do you make?'), t('problem_solved', 'What customer problem does it solve?'),
  t('target_market', 'Who is the target market?', 'One specific group is easier to serve than everyone.'), t('revenue_model', 'How will it earn money?'),
];
const BRAND: FieldDef[] = [
  { name: 'name', label: 'Brand name', required: true }, t('mission', 'Mission'), t('vision', 'Vision'), t('brand_values', 'Core values', 'Three words that are easy to explain and keep.'),
  t('positioning', 'Positioning', 'Where you sit on price and quality against competitors.'), t('differentiation', 'What makes you different?'),
  t('target_customer', 'Target customer'), t('tone_of_voice', 'Tone of voice'), t('visual_identity', 'Visual identity (colours, type, packaging)'), t('story', 'Brand story'),
  t('personality', 'Brand personality'), t('colour_palette', 'Colour palette', 'Names and hex or Pantone codes.'), t('typography', 'Typography'), t('guidelines', 'Brand guidelines'),
];

function Builder() {
  const { business, bid, can, refresh } = useApp();
  return (
    <Card title="Business builder" actions={<Link className="button" to={`/doc/business_plan/${bid}`}>Business plan</Link>}>
      {can('admin') ? <Form key={business!.updated_at} fields={BUILDER} initial={business!} submit="Save" onSubmit={async (v) => { await must(sb.from('businesses').update(v).eq('id', bid).select().single()); await refresh(); }} />
        : <dl className="facts">{BUILDER.map((f) => <div key={f.name}><dt>{f.label}</dt><dd>{business![f.name] || '—'}</dd></div>)}</dl>}
    </Card>
  );
}

function Brand() {
  const { bid, can } = useApp();
  const { data, error, reload } = useLoad(() => list('brands', bid), [bid]);
  const [chosen, setChosen] = useState<string>();
  if (!data) return <Loading error={error} />;
  const brand = chosen === 'new' ? undefined : data.find((b) => b.id === chosen) ?? data[data.length - 1];
  return (
    <Card title="Brand foundation">
      {(data.length > 1 || (data.length > 0 && can('brand'))) && <div className="versions">
        {data.map((b) => <button key={b.id} className={b.id === brand?.id ? 'chip on' : 'chip'} onClick={() => setChosen(b.id)}>{b.name}</button>)}
        {can('brand') && <button className={chosen === 'new' ? 'chip on' : 'chip'} onClick={() => setChosen('new')}>+ New brand</button>}
      </div>}
      {can('brand') ? <Form key={brand ? brand.id + brand.updated_at : 'new'} fields={BRAND} initial={brand} submit="Save brand" onSubmit={async (v) => {
        await must(brand ? sb.from('brands').update(v).eq('id', brand.id).select().single() : sb.from('brands').insert({ ...v, business_id: bid }).select().single()); setChosen(brand?.id); reload();
      }} /> : brand ? <dl className="facts">{BRAND.map((f) => <div key={f.name}><dt>{f.label}</dt><dd>{brand[f.name] || '—'}</dd></div>)}</dl> : <Empty>No brand recorded.</Empty>}
    </Card>
  );
}

function Finances() {
  const { bid, business, can } = useApp();
  const { data, reload } = useLoad(() => Promise.all([list('financial_entries', bid), list('cost_sheets', bid), list('products', bid)]), [bid]);
  const [entries, sheets, products] = data ?? [[], [], []];
  const cur = business!.currency;
  const total = (k: string) => sum(entries.filter((e) => e.kind === k && e.currency === cur).map((e) => e.amount));
  const fixed = total('monthly_fixed_cost'), revenue = total('monthly_revenue_forecast'), cash = total('cash_on_hand').plus(total('funding')), startup = total('startup_cost');
  return (
    <>
      <div className="stats">
        <Stat name="Startup costs" value={money(startup, cur)} />
        <Stat name="Monthly fixed" value={money(fixed, cur)} />
        <Stat name="Forecast revenue / month" value={money(revenue, cur)} hint="Estimate" />
        <Stat name="Runway" value={fixed.gt(0) ? `${D(cash).minus(startup).div(fixed).toFixed(1)} mo` : '—'} hint="(cash + funding − startup) ÷ fixed" />
      </div>
      {sheets.filter((s) => s.status !== 'superseded').length > 0 && fixed.gt(0) && (
        <Card title="Break-even against monthly fixed costs">
          <ul className="feed">{sheets.filter((s) => s.status !== 'superseded' && s.currency === cur).map((s) => {
            const u = breakEvenUnits(fixed, s.retail_price, s.total_cost);
            return <li key={s.id}><Badge value={s.status} />{products.find((p) => p.id === s.product_id)?.name}: {u === null ? 'never breaks even at this price' : `${u} units / month at ${money(s.retail_price, cur)}`}</li>;
          })}</ul>
        </Card>
      )}
      {can('finance') && <Overhead entries={entries} />}
      <Resource {...R.finance} onChanged={reload} intro={<p className="muted">Totals above include only {cur} figures. Other currencies are never converted silently.</p>} />
      <CashFlow entries={entries} />
    </>
  );
}

function Reality() {
  const { business, bid, can } = useApp();
  const { data, error } = useLoad(() => loadBusinessData(business!), [bid]);
  const action = useAction();
  if (!data) return <Loading error={error} />;
  const sections = realityCheck(data);
  return (
    <>
      <Card title="Business Reality Check" actions={can('work') && <button className="primary" disabled={action.busy} onClick={() => action.run(async () => {
        const a = await must<{ id: string }>(sb.from('assessments').insert({ business_id: bid, kind: 'reality_check', title: `Reality check ${new Date().toLocaleDateString('en-ZA')}`, result: { sections } }).select().single());
        location.hash = `#/doc/report/${a.id}`;
      })}>Save as report</button>}>
        <p className="muted">Built only from your records, using fixed rules. It is not market data. <Badge value="record" /> from your entries · <Badge value="calculation" /> computed · <Badge value="assumption" /> unverified · <Badge value="missing" /> not recorded.</p>
        <Alert error={action.error} />
      </Card>
      <div className="grid2">
        {sections.map((s) => (
          <Card key={s.title} title={s.title} className={`tone-${s.tone}`}>
            {s.items.length ? <ul className="feed">{s.items.map((i, k) => <li key={k}><Badge value={i.basis} /><span>{i.text}</span></li>)}</ul> : <Empty>Nothing identified from current records.</Empty>}
          </Card>
        ))}
      </div>
    </>
  );
}

export default function Business() {
  const [q, setQ] = useSearchParams();
  const tab = q.get('tab') ?? TABS[0];
  return (
    <Page title="My Business" kicker="Business intelligence">
      <Tabs tabs={TABS} value={tab} onChange={(x) => setQ({ tab: x }, { replace: true })} />
      {tab === 'Builder' && <Builder />}
      {tab === 'Brand' && <Brand />}
      {tab === 'Customers' && <Resource {...R.personas} />}
      {tab === 'Research' && <Resource {...R.research} />}
      {tab === 'Strategy' && <Resource {...R.strategy} />}
      {tab === 'Finances' && <Finances />}
      {tab === 'Reality Check' && <Reality />}
    </Page>
  );
}
