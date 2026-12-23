import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../lib/context';
import { list, listMaterials, listVersions, must, sb, type Row } from '../lib/supabase';
import { validateProduct } from '../lib/analysis';
import { D, labourCost, materialsCost } from '../lib/calc';
import { date, label, money } from '../lib/format';
import { Alert, Badge, Card, Empty, Form, Loading, Modal, Page, Tabs, useAction, useLoad, type FieldDef } from '../ui/kit';
import { Resource } from '../ui/Resource';
import { CURRENCIES, PRICE_BASIS, R, fieldHelpers as h } from '../resources';

const productFields = (collections: Row[]): FieldDef[] => [
  h.t('name', 'Product name', { required: true }), h.t('sku', 'SKU', { required: true }), h.t('category', 'Category (dress, shirt…)'),
  h.s('collection_id', 'Collection', collections.map((c) => ({ value: c.id, label: c.name }))),
  h.s('collection_role', 'Role in the range', ['signature', 'profit_generator', 'transaction_builder', 'image_enhancer'], { hint: 'What this piece is for.' }),
  h.ta('concept', 'Concept'), h.ta('description', 'Description'), h.t('target_customer', 'Target customer'), h.n('target_retail_price', 'Target retail price'), h.cur(),
  h.s('status', 'Status', ['concept', 'development', 'sampling', 'ready', 'in_production', 'active', 'discontinued'], { required: true, def: 'concept' }),
  h.t('clo3d_reference', 'CLO3D file / render reference', { hint: 'A reference only. FASHION IQ does not connect to CLO3D.' }),
];

export function Products() {
  const { bid, can } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useSearchParams();
  const tab = q.get('tab') ?? 'Library';
  const [history, setHistory] = useState<Row | null>(null);
  const { data: collections } = useLoad(() => list('collections', bid), [bid, tab]);
  return (
    <Page title="Products" kicker="Product development studio">
      <Tabs tabs={['Library', 'Collections', 'Materials']} value={tab} onChange={(x) => setQ({ tab: x }, { replace: true })} />
      {tab === 'Library' && <Resource table="products" title="Product library" noun="Product" area="design" fields={productFields(collections ?? [])} onOpen={(r) => nav(`/products/${r.id}`)}
        empty="No products yet. Add your first style to start a version, tech pack and cost sheet."
        columns={[{ key: 'name', label: 'Product' }, { key: 'sku', label: 'SKU' }, { key: 'collection_id', label: 'Collection', render: (r) => collections?.find((c) => c.id === r.collection_id)?.name ?? '—' }, { key: 'status', label: 'Status', kind: 'badge' }]} />}
      {tab === 'Collections' && <Resource {...R.collections} />}
      {tab === 'Materials' && (can('techpack') ? <Resource {...R.materials} rowActions={(r) => <button className="ghost" onClick={() => setHistory(r)}>Price history</button>} /> : <MaterialSummaries />)}
      {history && <PriceHistory material={history} onClose={() => setHistory(null)} />}
    </Page>
  );
}

function MaterialSummaries() {
  const { bid } = useApp();
  const { data, error } = useLoad(() => listMaterials(bid), [bid]);
  return (
    <Card title="Materials library">
      <p className="muted">Your role does not include purchase prices.</p>
      {!data ? <Loading error={error} /> : !data.length ? <Empty>No materials library yet.</Empty>
        : <ul className="feed">{data.map((m) => <li key={m.id}><Badge value={m.category} /><span><strong>{m.name}</strong>{m.composition && ` · ${m.composition}`}{m.colour && ` · ${m.colour}`}</span>{m.care && <span className="muted">{m.care}</span>}</li>)}</ul>}
    </Card>
  );
}

function PriceHistory({ material, onClose }: { material: Row; onClose: () => void }) {
  const { bid, can } = useApp();
  const { data, error } = useLoad(() => must<Row[]>(sb.from('material_prices').select('*').eq('business_id', bid).eq('material_id', material.id).order('recorded_at', { ascending: false })), [material.id]);
  return (
    <Modal title={`Price history: ${material.name}`} onClose={onClose}>
      {!can('costing') ? <Empty>Your role does not include price history.</Empty> : !data ? <Loading error={error} />
        : !data.length ? <Empty>No prices recorded.</Empty>
        : <ul className="feed">{data.map((p) => <li key={p.id}><Badge value={p.price_basis} /><span>{money(p.unit_price, p.currency)} per {material.unit}</span><span className="muted">{date(p.recorded_at)}</span></li>)}</ul>}
    </Modal>
  );
}

const SPEC: FieldDef[] = [
  h.ta('design_spec', 'Design: silhouette, details, colourways'), h.ta('construction_spec', 'Construction: assembly, seams, finishes'),
  h.ta('material_spec', 'Materials: fabric requirements and substitutes'), h.ta('technical_spec', 'Technical: pattern notes, artwork, labels, placement'),
  h.ta('colour_spec', 'Colours and colourway references'), h.ta('label_trim_spec', 'Labels and trims'), h.ta('packaging_spec', 'Packaging'),
  h.ta('care_instructions', 'Care instructions'), h.s('measurement_unit', 'Measurements are in', [{ value: 'cm', label: 'Centimetres' }, { value: 'in', label: 'Inches' }], { required: true, def: 'cm', hint: 'Changing this relabels the figures. It does not convert them.' }), h.t('size_range', 'Sizes (comma separated)', { hint: 'e.g. XS,S,M,L,XL' }), h.t('base_size', 'Base / sample size'), h.ta('notes', 'Notes'),
];
export const sizesOf = (v: Row) => String(v.size_range ?? '').split(',').map((s) => s.trim()).filter(Boolean);
export const graded = (p: Row, sizes: string[], base: string, unit = 'cm') => {
  const places = unit === 'in' ? 2 : 1;
  const b = Math.max(sizes.indexOf(base), 0);
  return sizes.map((_, i) => D(p.base_value).plus(D(p.grade_step).times(i - b)).toFixed(places));
};

function Image({ product, reload }: { product: Row; reload: () => void }) {
  const { bid, can } = useApp();
  const action = useAction(reload);
  const { data: url } = useLoad(async () => product.image_path ? (await sb.storage.from('business-files').createSignedUrl(product.image_path, 3600)).data?.signedUrl : undefined, [product.image_path]);
  // Downscale before upload to save data on mobile connections.
  const upload = (file: File) => action.run(async () => {
    const img = await createImageBitmap(file);
    const k = Math.min(1, 1200 / Math.max(img.width, img.height));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => b ? ok(b) : no(new Error('Could not read that image.')), 'image/jpeg', 0.82));
    const path = `${bid}/products/${product.id}-${Date.now()}.jpg`;
    const { error } = await sb.storage.from('business-files').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw new Error(error.message);
    await must(sb.from('products').update({ image_path: path }).eq('id', product.id).select().single());
  });
  return (
    <div className="product-image">
      {url ? <img src={url} alt={product.name} loading="lazy" /> : <span className="muted">No image</span>}
      {can('design') && <label className="button">{action.busy ? 'Uploading…' : 'Upload image'}<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>}
      <Alert error={action.error} />
    </div>
  );
}

export function ProductDetail() {
  const { id = '' } = useParams();
  const { bid, can, business } = useApp();
  const [vid, setVid] = useState('');
  const [tab, setTab] = useState('Specification');
  const { data, error, reload } = useLoad(async () => {
    const [product, versions, samples, sheets, materials, suppliers, points, bom, ops] = await Promise.all([
      must<Row>(sb.from('products').select('*').eq('id', id).eq('business_id', bid).single()),
      listVersions(bid, id), list('samples', bid, { product_id: id }), list('cost_sheets', bid, { product_id: id }),
      list('materials', bid, {}, 'name'), list('suppliers', bid, {}, 'name'), list('measurement_points', bid, {}, 'code'), list('bom_lines', bid, {}, 'component'), list('operations', bid, {}, 'seq'),
    ]);
    return { product, versions, samples, sheets, materials, suppliers, points, bom, ops };
  }, [id, bid]);
  const action = useAction(reload);
  const nav = useNavigate();
  if (!data) return <Page title="Product" back="/products"><Loading error={error} /></Page>;
  const { product, versions } = data;
  const v: Row | undefined = versions.find((x) => x.id === vid) ?? versions[versions.length - 1];
  const bom = data.bom.filter((x) => x.version_id === v?.id), ops = data.ops.filter((x) => x.version_id === v?.id), points = data.points.filter((x) => x.version_id === v?.id);
  const locked = !!v && !['draft', 'rejected'].includes(v.status);
  const unit: string = v?.measurement_unit ?? 'cm';

  const newVersion = () => action.run(async () => {
    const next = Math.max(0, ...versions.map((x) => x.version_no)) + 1;
    const keep = v ? Object.fromEntries(['design_spec', 'construction_spec', 'material_spec', 'technical_spec', 'colour_spec', 'label_trim_spec', 'packaging_spec', 'care_instructions', 'base_size', 'size_range', 'measurement_unit'].map((k) => [k, v[k]])) : {};
    const created = await must<Row>(sb.from('product_versions').insert({ ...keep, business_id: bid, product_id: id, version_no: next }).select().single());
    const copy = async (table: string, rows: Row[]) => rows.length && must(sb.from(table).insert(rows.map(({ id: _i, created_at, updated_at, created_by, deleted_at, ...r }) => ({ ...r, version_id: created.id }))).select());
    await copy('bom_lines', bom); await copy('operations', ops); await copy('measurement_points', points);
    setVid(created.id);
  });
  // Copies the product record only: versions and approvals belong to the original.
  const duplicate = () => {
    const sku = prompt('SKU for the copy (must be unique)', `${product.sku}-COPY`)?.trim();
    if (!sku) return;
    action.run(async () => {
      const { id: _i, business_id, created_at, updated_at, created_by, deleted_at, ...rest } = product;
      const copy = await must<Row>(sb.from('products').insert({ ...rest, business_id: bid, sku, name: `${product.name} (copy)`, status: 'concept' }).select().single());
      nav(`/products/${copy.id}`);
    });
  };
  const setStatus = (status: string, question: string) => confirm(question) && action.run(() => must(sb.from('product_versions').update({ status }).eq('id', v!.id).select().single()));
  const lock = { readOnly: locked, fixed: { version_id: v?.id }, match: { version_id: v?.id } };
  const check = v && validateProduct({ product, version: v, bom, ops, points, samples: data.samples, sheets: data.sheets });
  const sizes = v ? sizesOf(v) : [];

  return (
    <Page title={product.name} kicker={`${product.sku} · ${label(product.status)}`} back="/products"
      actions={<>{can('design') && <button onClick={duplicate}>Duplicate</button>}{v && can('techpack') && <Link className="button" to={`/doc/tech_pack/${v.id}`}>Tech pack</Link>}{v && <Link className="button" to={`/doc/product_brief/${product.id}`}>Brief</Link>}</>}>
      <Card><div className="product-top"><Image product={product} reload={reload} />
        <div>
          <dl className="facts">
            <div><dt>Concept</dt><dd>{product.concept || '—'}</dd></div><div><dt>Category</dt><dd>{product.category || '—'}</dd></div>
            <div><dt>Range role</dt><dd>{label(product.collection_role)}</dd></div><div><dt>Target retail</dt><dd>{money(product.target_retail_price, product.currency)}</dd></div>
            <div><dt>CLO3D reference</dt><dd>{product.clo3d_reference || '—'}</dd></div>
          </dl>
          <div className="versions">
            {versions.map((x) => <button key={x.id} className={x.id === v?.id ? 'chip on' : 'chip'} onClick={() => setVid(x.id)}>V{x.version_no} <Badge value={x.status} /></button>)}
            {can('design') && <button className="chip" disabled={action.busy} onClick={newVersion}>+ {versions.length ? 'New version from this' : 'Start version 1'}</button>}
          </div>
          {v && <div className="actions">
            {can('design') && ['draft', 'rejected'].includes(v.status) && <button className="primary" onClick={() => setStatus('in_review', 'Submit for approval? Specifications lock while in review.')}>Submit for approval</button>}
            {can('admin') && v.status === 'in_review' && <>
              <button className="primary" onClick={() => setStatus('approved', `Approve version ${v.version_no}? It becomes permanent and supersedes any earlier approved version.${check!.specComplete ? '' : `\n\nWarning: only ${check!.passed}/${check!.total} required checks pass.`}`)}>Approve</button>
              <button onClick={() => setStatus('rejected', 'Return this version for changes?')}>Reject</button></>}
          </div>}
          {v?.approved_at && <p className="muted">Approved {date(v.approved_at)}. Changes need a new version.</p>}
          <Alert error={action.error} />
        </div></div>
      </Card>
      {!v ? <Card><Empty>{can('design') ? 'Start version 1 to record specifications.' : 'No versions yet.'}</Empty></Card>
        : !can('techpack') ? <Card><Empty>Your role does not include tech packs, specifications, measurements or samples.</Empty></Card> : <>
        <Tabs tabs={['Specification', 'Materials (BOM)', 'Construction', 'Measurements', 'Samples', 'Validator']} value={tab} onChange={setTab} />
        {tab === 'Specification' && <Card title={`Version ${v.version_no} specification`}>
          {locked || !can('design') ? <dl className="facts stack">{SPEC.map((f) => <div key={f.name}><dt>{f.label}</dt><dd>{(f.name === 'measurement_unit' ? (unit === 'in' ? 'Inches' : 'Centimetres') : v[f.name]) || '—'}</dd></div>)}</dl>
            : <Form key={v.id + v.updated_at} fields={SPEC} initial={v} submit="Save specification" onSubmit={async (x) => { await must(sb.from('product_versions').update(x).eq('id', v.id).select().single()); reload(); }} />}
        </Card>}
        {tab === 'Materials (BOM)' && <Resource {...lock} key={v.id} table="bom_lines" title="Bill of materials" noun="Line" area="costing" order="component" onChanged={reload}
          intro={<p className="muted">Materials per garment: {money(materialsCost(bom as never), business!.currency)} (consumption × (1 + wastage) × price). Removing a line here archives it.</p>}
          fields={[h.t('component', 'Component (shell, lining, zip…)', { required: true }),
            h.s('category', 'Category', ['fabric', 'trim', 'label', 'packaging', 'other'], { required: true, def: 'fabric' }),
            h.s('material_id', 'From materials library', data.materials.map((m) => ({ value: m.id, label: `${m.name} (${money(m.unit_price, m.currency)}/${m.unit})` })), { hint: 'Optional. Leave the price blank, then tap “Use library price”.' }),
            h.n('consumption', 'Consumption per garment', { required: true }), h.t('unit', 'Unit', { def: 'm', required: true }), h.n('wastage_pct', 'Wastage %', { def: '0', required: true }),
            h.n('unit_price', 'Unit price'), h.s('currency', 'Currency', CURRENCIES, { required: true, def: business!.currency }), h.s('price_basis', 'Price is', PRICE_BASIS, { required: true, def: 'estimated' })]}
          columns={[{ key: 'component', label: 'Component' }, { key: 'consumption', label: 'Qty', render: (r) => `${D(r.consumption)} ${r.unit}` }, { key: 'wastage_pct', label: 'Waste %', render: (r) => `${D(r.wastage_pct)}%` }, { key: 'unit_price', label: 'Price', kind: 'money' }, { key: 'price_basis', label: 'Basis', kind: 'badge' }]}
          rowActions={(r, refresh) => !r.unit_price || D(r.unit_price).eq(0) ? (data.materials.find((m) => m.id === r.material_id)?.unit_price && !locked && can('costing') ?
            <button className="ghost" onClick={() => { const m = data.materials.find((x) => x.id === r.material_id)!; action.run(async () => { await must(sb.from('bom_lines').update({ unit_price: m.unit_price, currency: m.currency, price_basis: m.price_basis }).eq('id', r.id).select().single()); refresh(); }); }}>Use library price</button> : null) : null} />}
        {tab === 'Construction' && <Resource {...lock} key={v.id} table="operations" title="Construction & labour operations" noun="Operation" area="costing" order="seq" onChanged={reload}
          intro={<p className="muted">Labour per garment: {money(labourCost(ops as never), business!.currency)} (standard minutes × rate per minute).</p>}
          fields={[h.n('seq', 'Step number', { def: '10', required: true }), h.t('name', 'Operation', { required: true }), h.t('seam_type', 'Seam type (French, overlocked…)'), h.t('stitch_type', 'Stitch type (301 lockstitch, 504…)'),
            h.n('stitches_per_inch', 'Stitches per inch'), h.n('minutes', 'Standard minutes', { required: true, def: '0' }), h.n('rate_per_minute', `Labour rate per minute (${business!.currency})`, { required: true, def: '0' })]}
          columns={[{ key: 'seq', label: 'Step' }, { key: 'name', label: 'Operation' }, { key: 'seam_type', label: 'Seam' }, { key: 'stitch_type', label: 'Stitch' }, { key: 'minutes', label: 'Min' }]} />}
        {tab === 'Measurements' && <>
          {points.length > 0 && sizes.length > 0 && <Card title={`Graded measurement chart (${unit})`} actions={<Link className="button" to={`/doc/measurement_chart/${v.id}`}>Export</Link>}>
            <div className="scroll"><table className="chart"><thead><tr><th>Point</th><th>±</th>{sizes.map((s) => <th key={s} className={s === v.base_size ? 'base' : ''}>{s}</th>)}</tr></thead>
              <tbody>{points.map((p) => <tr key={p.id}><th>{p.code} {p.name}</th><td>{D(p.tolerance).toString()}</td>{graded(p, sizes, v.base_size, unit).map((x, i) => <td key={i} className={sizes[i] === v.base_size ? 'base' : ''}>{x}</td>)}</tr>)}</tbody></table></div>
          </Card>}
          <Resource {...lock} key={v.id} table="measurement_points" title="Points of measure" noun="Point" area="design" order="code" onChanged={reload}
            intro={!sizes.length && <p className="notice">Add a size range and base size under Specification to see grading.</p>}
            fields={[h.t('code', 'Code (A, B…)', { required: true }), h.t('name', 'Point of measure', { required: true }), h.ta('how_to_measure', 'How to measure'), h.n('base_value', `Base size value (${unit})`, { required: true }),
              h.n('grade_step', `Grade step per size (${unit})`, { def: '0', required: true }), h.n('tolerance', `Tolerance ± (${unit})`, { def: unit === 'in' ? '0.25' : '0.5', required: true })]}
            columns={[{ key: 'code', label: 'Code' }, { key: 'name', label: 'Point' }, { key: 'base_value', label: 'Base' }, { key: 'grade_step', label: 'Grade' }, { key: 'tolerance', label: 'Tol ±' }]} />
        </>}
        {tab === 'Samples' && <Resource key={v.id} table="samples" title="Samples & fittings" noun="Sample" area="design" fixed={{ product_id: id, version_id: v.id }} match={{ version_id: v.id }} onChanged={reload}
          fields={[h.t('reference', 'Sample reference'), h.s('supplier_id', 'Made by', data.suppliers.map((s) => ({ value: s.id, label: s.name }))), h.s('sample_type', 'Sample type', ['prototype', 'fit', 'size_set', 'pre_production', 'salesman'], { required: true, def: 'prototype' }), h.s('status', 'Status', ['requested', 'received', 'fitted', 'approved', 'rejected'], { required: true, def: 'requested' }),
            h.d('requested_on', 'Requested'), h.d('due_on', 'Due'), h.ta('fit_notes', 'Fit notes'), h.ta('corrections', 'Corrections required'), h.ta('decision_note', 'Approval or rejection note')]}
          columns={[{ key: 'reference', label: 'Ref' }, { key: 'sample_type', label: 'Sample', kind: 'badge' }, { key: 'status', label: 'Status', kind: 'badge' }, { key: 'due_on', label: 'Due', kind: 'date' }, { key: 'fit_notes', label: 'Fit notes' }, { key: 'decided_at', label: 'Decided', kind: 'date' }]} />}
        {tab === 'Validator' && <Card title="Product Development Validator" actions={can('work') && <button onClick={() => action.run(() => must(sb.from('assessments').insert({ business_id: bid, kind: 'development_validation', subject_id: v.id, title: `${product.name} V${v.version_no} validation`, result: check }).select().single()))}>Save result</button>}>
          <p><Badge value={check!.ready ? 'Ready for production' : check!.specComplete ? 'Specification complete, awaiting approval' : 'Not ready'} tone={check!.ready ? 'good' : 'warn'} /> {check!.passed} of {check!.total} required checks pass.</p>
          <ul className="checks">{check!.checks.map((c) => <li key={c.label} className={c.ok ? 'ok' : c.required ? 'no' : 'opt'}><strong>{c.label}</strong>{!c.required && <em> (recommended)</em>}{!c.ok && <span>{c.fix}</span>}</li>)}</ul>
        </Card>}
      </>}
    </Page>
  );
}
