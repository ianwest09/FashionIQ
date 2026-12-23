import { useState } from 'react';
import { useApp } from '../lib/context';
import { list, must, sb, type Row } from '../lib/supabase';
import { ROLES, type Role } from '../lib/roles';
import { date, label } from '../lib/format';
import { CURRENCIES } from '../resources';
import { Alert, Badge, Card, Form, Modal, Page, useAction, useLoad } from '../ui/kit';
import { Invitations, NewBusinessForm } from './Auth';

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
    const tables = ['brands', 'collections', 'products', 'product_versions', 'materials', 'bom_lines', 'operations', 'measurement_points', 'samples', 'cost_sheets', 'suppliers', 'quotations', 'purchase_orders', 'po_lines', 'production_orders', 'inspections', 'defects', 'customers', 'sales', 'sale_items', 'payments', 'inventory_items', 'inventory_movements', 'feedback', 'passports', 'financial_entries', 'research_notes', 'strategy_items', 'customer_personas'];
    const out: Row = { business, exported_at: new Date().toISOString() };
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
