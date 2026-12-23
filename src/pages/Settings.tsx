import { useState } from 'react';
import { useApp } from '../lib/context';
import { list, must, sb, type Row } from '../lib/supabase';
import { ROLES, type Role } from '../lib/roles';
import { date, label } from '../lib/format';
import { CURRENCIES } from '../resources';
import { fieldHelpers as h } from '../resources';
import { Alert, Badge, Card, Form, Loading, Modal, Page, useAction, useLoad } from '../ui/kit';
import { Invitations, NewBusinessForm } from './Auth';

function Logo() {
  const { business, bid, refresh } = useApp();
  const action = useAction(() => { refresh(); });
  const { data: url } = useLoad(async () => business!.logo_path ? (await sb.storage.from('business-files').createSignedUrl(business!.logo_path, 3600)).data?.signedUrl : '', [business!.logo_path]);
  const save = (logo_path: string | null) => must(sb.from('businesses').update({ logo_path }).eq('id', bid).select().single());
  // Shrunk before upload to save mobile data; PNG keeps a transparent background.
  const upload = (file: File) => action.run(async () => {
    const img = await createImageBitmap(file);
    const k = Math.min(1, 600 / Math.max(img.width, img.height));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => b ? ok(b) : no(new Error('Could not read that image.')), 'image/png'));
    const path = `${bid}/brand/logo-${Date.now()}.png`;
    const { error } = await sb.storage.from('business-files').upload(path, blob, { contentType: 'image/png' });
    if (error) throw new Error(error.message);
    await save(path);
  });
  return (
    <div className="logo-setting">
      {url && business!.logo_path ? <img src={url} alt="Business logo" /> : <span className="muted">No logo</span>}
      <div className="actions">
        <label className="button">{action.busy ? 'Uploading…' : 'Upload logo'}<input type="file" name="logo" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>
        {business!.logo_path && <button onClick={() => action.run(() => save(null))}>Remove logo</button>}
      </div>
      <Alert error={action.error} />
    </div>
  );
}

function PricingDefaults() {
  const { bid } = useApp();
  const { data, error, reload } = useLoad(() => must<Row[]>(sb.from('pricing_defaults').select('*').eq('business_id', bid)), [bid]);
  const [saved, setSaved] = useState(false);
  return (
    <Card title="Pricing defaults">
      <p className="muted">These pre-fill each new cost sheet. Existing cost sheets do not change.</p>
      {!data ? <Loading error={error} /> : <Form key={data[0]?.updated_at ?? 'new'} submit="Save pricing defaults" initial={data[0]} fields={[
        h.s('pricing_method', 'Set prices by', [{ value: 'markup', label: 'Markup' }, { value: 'margin', label: 'Target margin' }], { required: true, def: 'markup' }),
        h.n('wholesale_markup', 'Wholesale markup (× cost)', { required: true, def: '2' }), h.n('retail_markup', 'Retail markup (× wholesale)', { required: true, def: '2' }),
        h.n('target_wholesale_margin', 'Target wholesale margin %'), h.n('target_retail_margin', 'Target retail margin %'),
        h.n('overhead_per_unit', 'Overhead per garment', { required: true, def: '0' }),
      ]} onSubmit={async (v) => {
        await must(sb.from('pricing_defaults').upsert({ ...v, business_id: bid, updated_at: new Date().toISOString() }, { onConflict: 'business_id' }).select().single());
        setSaved(true); reload();
      }} />}
      {saved && <p className="muted" role="status">Pricing defaults saved.</p>}
    </Card>
  );
}

/** Permissions add up across roles. Viewer means read only, so it stands alone. */
function RolePicker({ options, value, onChange }: { options: readonly Role[]; value: Role[]; onChange: (r: Role[]) => void }) {
  const toggle = (r: Role, on: boolean) => onChange(!on ? value.filter((x) => x !== r) : r === 'viewer' ? ['viewer'] : [...value.filter((x) => x !== 'viewer'), r]);
  return (
    <fieldset className="roles">
      <legend>Roles</legend>
      {options.map((r) => <label key={r} className="check"><input type="checkbox" name={`role_${r}`} checked={value.includes(r)} onChange={(e) => toggle(r, e.target.checked)} /><span>{label(r)}</span></label>)}
      <small>A person gets everything any of their roles allows. Viewer is read-only and cannot be combined.</small>
    </fieldset>
  );
}

export default function Settings() {
  const { business, bid, roles, can, session, refresh } = useApp();
  const owner = roles.includes('owner'), mine = roles.join();
  const [editing, setEditing] = useState<Row | null>(null);
  const [picked, setPicked] = useState<Role[]>([]);
  const [inviteRoles, setInviteRoles] = useState<Role[]>(['viewer']);
  const team = useLoad(async () => {
    const members = await must<Row[]>(sb.from('memberships').select('*, profiles(full_name,email)').eq('business_id', bid).order('created_at'));
    const invites = can('admin') ? await must<Row[]>(sb.from('invitations').select('*').eq('business_id', bid).eq('status', 'pending')) : [];
    return { members, invites };
  }, [bid, mine]);
  const action = useAction(() => { team.reload(); refresh(); });
  const audit = useLoad(async () => can('admin') ? must<Row[]>(sb.from('audit_logs').select('*').eq('business_id', bid).order('id', { ascending: false }).limit(30)) : [], [bid, mine]);
  const assignable = ROLES.filter((r) => owner || (r !== 'owner' && r !== 'administrator'));
  const exportData = () => action.run(async () => {
    const tables = ['brands', 'collections', 'products', 'product_versions', 'materials', 'bom_lines', 'operations', 'measurement_points', 'samples', 'cost_sheets', 'suppliers', 'quotations', 'purchase_orders', 'po_lines', 'production_orders', 'inspections', 'defects', 'customers', 'sales', 'sale_items', 'payments', 'inventory_items', 'inventory_movements', 'feedback', 'passports', 'financial_entries', 'research_notes', 'strategy_items', 'customer_personas', 'documents', 'pricing_scenarios'];
    const out: Row = { business, exported_at: new Date().toISOString(), pricing_defaults: await must(sb.from('pricing_defaults').select('*').eq('business_id', bid)) };
    for (const t of tables) out[t] = await list(t, bid);
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })), download: 'fashioniq-export.json' });
    a.click(); URL.revokeObjectURL(a.href);
  });

  return (
    <Page title="Settings" kicker={`${business!.name} · ${roles.map(label).join(', ')}`}>
      <Invitations />
      {can('admin') && <Card title="Business settings">
        <Form key={business!.updated_at} submit="Save settings" initial={business!} fields={[
          { name: 'currency', label: 'Default currency', type: 'select', options: CURRENCIES, required: true }, { name: 'country', label: 'Country' },
          { name: 'vat_registered', label: 'VAT registered', type: 'checkbox' }, { name: 'vat_rate', label: 'VAT rate %', type: 'number', required: true },
          { name: 'email', label: 'Business email', type: 'email' }, { name: 'phone', label: 'Phone' }, { name: 'address', label: 'Address', type: 'textarea' },
        ]} onSubmit={async (v) => { await must(sb.from('businesses').update(v).eq('id', bid).select().single()); await refresh(); }} />
      </Card>}
      {can('admin') && <Card title="Documents and branding">
        <Logo />
        <Form key={`doc${business!.updated_at}`} submit="Save document settings" initial={business!} fields={[
          { name: 'document_prefix', label: 'Reference prefix', required: true, hint: 'Up to 8 letters or numbers, e.g. FIQ gives FIQ-PO-0001.' },
          { name: 'document_start', label: 'Start numbering at', type: 'number', required: true, hint: 'Numbers already issued do not change.' },
          { name: 'brand_primary', label: 'Header colour', type: 'color', required: true }, { name: 'brand_accent', label: 'Section line colour', type: 'color', required: true },
          { name: 'measurement_unit', label: 'Measurements for new products', type: 'select', required: true, options: [{ value: 'cm', label: 'Centimetres' }, { value: 'in', label: 'Inches' }], hint: 'Existing versions keep their unit.' },
          { name: 'default_payment_terms', label: 'Default payment terms', type: 'textarea', hint: 'Pre-fills new purchase orders.' },
          { name: 'document_footer', label: 'Document footer', type: 'textarea' },
        ]} onSubmit={async (v) => {
          const prefix = String(v.document_prefix).trim().toUpperCase();
          if (!/^[A-Z0-9]{1,8}$/.test(prefix)) throw new Error('The prefix can only have 1 to 8 letters or numbers.');
          if (!/^[1-9]\d{0,5}$/.test(String(v.document_start))) throw new Error('Start numbering at a whole number from 1 to 999999.');
          await must(sb.from('businesses').update({ ...v, document_prefix: prefix }).eq('id', bid).select().single()); await refresh();
        }} />
      </Card>}
      {can('finance') && <PricingDefaults />}
      <Card title="Team">
        <ul className="feed">{team.data?.members.map((m) => {
          const editable = can('admin') && m.user_id !== session!.user.id && (owner || !m.roles.some((r: Role) => r === 'owner' || r === 'administrator'));
          return <li key={m.id}><span><strong>{m.profiles?.full_name || m.profiles?.email}</strong> <span className="muted">{m.profiles?.email}</span></span>
            <span className="badges">{m.roles.map((r: Role) => <Badge key={r} value={r} />)}</span>
            {editable && <>
              <button className="ghost" onClick={() => { action.setError(''); setPicked(m.roles); setEditing(m); }}>Edit roles</button>
              <button className="ghost danger" onClick={() => confirm('Remove this member?') && action.run(() => must(sb.from('memberships').delete().eq('id', m.id).select().single()))}>Remove</button>
            </>}</li>;
        })}</ul>
        <Alert error={action.error || team.error} />
        {can('admin') && <>
          <h3>Invite someone</h3>
          <p className="muted">They create an account with this email, confirm it, then accept. FASHION IQ does not send the invitation email: share the app link yourself.</p>
          <Form key={team.data?.invites.length} submit="Create invitation" fields={[{ name: 'email', label: 'Email', type: 'email', required: true }]}
            onSubmit={async (v) => {
              if (!inviteRoles.length) throw new Error('Choose at least one role.');
              await must(sb.from('invitations').insert({ business_id: bid, email: v.email.trim().toLowerCase(), roles: inviteRoles, created_by: session!.user.id }).select().single());
              setInviteRoles(['viewer']); team.reload();
            }}>
            <RolePicker options={assignable.filter((r) => r !== 'owner')} value={inviteRoles} onChange={setInviteRoles} />
          </Form>
          <ul className="feed">{team.data?.invites.map((i) => <li key={i.id}>{i.email} · {i.roles.map(label).join(', ')} · expires {date(i.expires_at)}<button className="ghost danger" onClick={() => action.run(() => must(sb.from('invitations').update({ status: 'revoked' }).eq('id', i.id).select().single()))}>Revoke</button></li>)}</ul>
        </>}
      </Card>
      {editing && <Modal title={`Roles: ${editing.profiles?.full_name || editing.profiles?.email}`} onClose={() => setEditing(null)}>
        <RolePicker options={assignable} value={picked} onChange={setPicked} />
        <Alert error={action.error} />
        <div className="form-foot"><button className="primary" disabled={action.busy || !picked.length}
          onClick={async () => { if (await action.run(() => must(sb.from('memberships').update({ roles: picked }).eq('id', editing.id).select().single()))) setEditing(null); }}>Save roles</button></div>
      </Modal>}
      <Card title="Your profile">
        <Form submit="Save profile" initial={{ full_name: session!.user.user_metadata?.full_name }} fields={[{ name: 'full_name', label: 'Name', required: true }]}
          onSubmit={async (v) => { await must(sb.from('profiles').update(v).eq('id', session!.user.id).select().single()); team.reload(); }} />
        <h3>Change password</h3>
        <Form submit="Update password" fields={[{ name: 'password', label: 'New password', type: 'password', required: true }]}
          onSubmit={async (v) => { if (v.password.length < 8) throw new Error('Use at least 8 characters.'); const { error } = await sb.auth.updateUser({ password: v.password }); if (error) throw new Error(error.message); alert('Password updated.'); }} />
        <div className="actions"><button onClick={() => sb.auth.signOut()}>Sign out</button>{can('admin') && <button onClick={exportData}>Export business data (JSON)</button>}</div>
      </Card>
      <Card title="Add another business"><NewBusinessForm /></Card>
      {can('admin') && <Card title="Audit trail (latest 30)">
        <ul className="feed">{audit.data?.map((a) => <li key={a.id}><Badge value={a.action} /><span>{label(a.entity)}{a.new_row?.status && ` → ${label(a.new_row.status)}`}</span><span className="muted">{team.data?.members.find((m) => m.user_id === a.user_id)?.profiles?.full_name ?? 'System'} · {new Date(a.created_at).toLocaleString('en-ZA')}</span></li>)}</ul>
      </Card>}
    </Page>
  );
}
