import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { useApp } from '../lib/context';
import { list, must, sb, type Row } from '../lib/supabase';
import { date } from '../lib/format';
import { Alert, Badge, Card, Empty, Form, Loading, Modal, Page, useAction, useLoad } from '../ui/kit';
import { fieldHelpers as h } from '../resources';

const PUBLIC = [
  h.t('Product', 'Product name', { required: true }), h.t('Brand', 'Brand'), h.ta('Description', 'Description'), h.ta('Materials', 'Materials and composition'),
  h.t('Made in', 'Made in'), h.t('Maker', 'Maker (only with their permission)'), h.ta('Care', 'Care instructions'), h.ta('Repair and end of life', 'Repair, resale and end of life'),
];

function QR({ code }: { code: string }) {
  const [src, setSrc] = useState('');
  const url = `${location.origin}${location.pathname}#/p/${code}`;
  useEffect(() => { QRCode.toDataURL(url, { width: 512, margin: 2, color: { dark: '#14213d', light: '#ffffff' } }).then(setSrc); }, [url]);
  return <div className="qr">{src && <img src={src} width={220} height={220} alt="QR code for this passport" />}<p><a href={url} target="_blank" rel="noreferrer">Open public page</a></p><a className="button" href={src} download={`passport-${code.slice(0, 8)}.png`}>Download QR</a></div>;
}

export function Passports() {
  const { bid, can, business } = useApp();
  const { data, error, reload } = useLoad(() => Promise.all([list('passports', bid), list('products', bid, {}, 'name'), list('product_versions', bid, {}, 'version_no'), list('brands', bid)]), [bid]);
  const [open, setOpen] = useState<Row | null>(null);
  const action = useAction(reload);
  if (!data) return <Page title="Passports"><Loading error={error} /></Page>;
  const [passports, products, versions, brands] = data;
  const approved = versions.filter((v) => ['approved', 'superseded'].includes(v.status));
  const p = passports.find((x) => x.id === open?.id);
  const setStatus = (row: Row, status: string, q: string) => confirm(q) && action.run(() => must(sb.from('passports').update({ status }).eq('id', row.id).select().single()));
  return (
    <Page title="Digital Garment Passports" kicker="Traceability">
      <p className="muted">Only the fields you enter here are ever shown publicly, and only after an Owner or Administrator publishes them. A passport is not a certificate of regulatory compliance.</p>
      <Alert error={action.error} />
      <Card title="Passports">
        {!passports.length ? <Empty>No passports yet.</Empty> : <table className="table"><thead><tr><th>Product</th><th>Version</th><th>Status</th><th /></tr></thead><tbody>
          {passports.map((x) => <tr key={x.id}><td data-label="Product"><button className="link" onClick={() => setOpen(x)}>{products.find((q) => q.id === x.product_id)?.name}</button></td>
            <td data-label="Version">V{versions.find((v) => v.id === x.version_id)?.version_no}</td><td data-label="Status"><Badge value={x.status} /></td>
            <td className="row-actions"><button className="ghost" onClick={() => setOpen(x)}>Edit & QR</button><Link to={`/doc/passport/${x.id}`}>Export</Link></td></tr>)}
        </tbody></table>}
      </Card>
      {can('design') && <Card title="New passport">
        {!approved.length ? <Empty>Passports are built from approved versions. Approve a product version first.</Empty> :
          <Form key={passports.length} submit="Create draft passport" fields={[h.s('version_id', 'Approved version', approved.map((v) => ({ value: v.id, label: `${products.find((x) => x.id === v.product_id)?.name} · V${v.version_no}` })), { required: true })]}
            onSubmit={async ({ version_id }) => {
              const v = versions.find((x) => x.id === version_id)!, pr = products.find((x) => x.id === v.product_id)!;
              const bom = await list('bom_lines', bid, { version_id });
              // Suggested values come only from recorded data; supplier, cost and internal notes are never copied.
              const mats = bom.filter((l) => l.category === 'fabric').map((l) => l.component).join(', ');
              const row = await must<Row>(sb.from('passports').insert({ business_id: bid, product_id: pr.id, version_id,
                public_fields: { Product: pr.name, Brand: brands[0]?.name ?? business!.name, Description: pr.description, Materials: mats || null, Care: v.care_instructions } }).select().single());
              reload(); setOpen(row);
            }} />}
      </Card>}
      {p && <Modal title="Passport" onClose={() => setOpen(null)}>
        <p><Badge value={p.status} /> {p.approved_at && `Published ${date(p.approved_at)}`}</p>
        <div className="actions">
          {can('admin') && p.status !== 'published' && <button className="primary" onClick={() => setStatus(p, 'published', 'Publish? Anyone with the link or QR code can see the public fields.')}>Publish</button>}
          {can('admin') && p.status === 'published' && <button className="danger" onClick={() => setStatus(p, 'withdrawn', 'Withdraw this passport from public view?')}>Withdraw</button>}
        </div>
        <Alert error={action.error} />
        {p.status === 'published' ? <QR code={p.code} /> : <p className="muted">The QR code appears once published.</p>}
        {can('design') && <><h3>Public fields</h3><Form key={p.updated_at} fields={PUBLIC} initial={p.public_fields} submit="Save public fields"
          onSubmit={async (v) => { await must(sb.from('passports').update({ public_fields: Object.fromEntries(Object.entries(v).filter(([, x]) => x)) }).eq('id', p.id).select().single()); reload(); }} /></>}
      </Modal>}
    </Page>
  );
}

export function PublicPassport() {
  const { code = '' } = useParams();
  const { data, error } = useLoad<Row | null>(() => must(sb.rpc('get_public_passport', { p_code: code })), [code]);
  return (
    <div className="public">
      <p className="wordmark dark">FASHION <em>IQ</em></p>
      {data === undefined ? <Loading error={error} /> : data === null ? <Card><Empty>This passport is not available.</Empty></Card> :
        <Card>
          <p className="kicker">Digital Garment Passport · version {data.version_no}</p>
          <h1>{data.fields.Product}</h1>
          <dl className="facts stack">{PUBLIC.filter((f) => f.name !== 'Product' && data.fields[f.name]).map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{data.fields[f.name]}</dd></div>)}</dl>
          <p className="muted">Information provided and approved by the brand on {date(data.approved_at)}. Not independently verified and not a compliance certificate.</p>
        </Card>}
    </div>
  );
}
