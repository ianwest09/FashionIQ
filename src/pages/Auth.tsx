import { useEffect, useState } from 'react';
import { must, sb, SUPABASE_KEY, SUPABASE_URL, friendly, type Row } from '../lib/supabase';
import { useApp } from '../lib/context';
import { label } from '../lib/format';
import { CURRENCIES } from '../resources';
import { Alert, Form, useAction, useLoad } from '../ui/kit';

const here = () => window.location.origin + window.location.pathname;
const check = <T extends { error: { message: string } | null }>(r: T) => { if (r.error) throw new Error(friendly(r.error.message)); return r; };

export function AuthScreen() {
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [notice, setNotice] = useState('');
  const [google, setGoogle] = useState(false);
  const action = useAction();
  useEffect(() => {
    fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } }).then((r) => r.json()).then((s) => setGoogle(!!s.external?.google)).catch(() => {});
  }, []);
  const email = { name: 'email', label: 'Email', type: 'email' as const, required: true, wide: true };
  const password = { name: 'password', label: 'Password', type: 'password' as const, required: true, wide: true, hint: mode === 'up' ? 'At least 8 characters.' : undefined };
  const fields = mode === 'up' ? [{ name: 'full_name', label: 'Your name', required: true, wide: true }, email, password, { ...password, name: 'confirm', label: 'Confirm password', hint: undefined }] : mode === 'in' ? [email, password] : [email];
  const submit = async (v: Row) => {
    setNotice('');
    if (mode === 'in') check(await sb.auth.signInWithPassword({ email: v.email, password: v.password }));
    else if (mode === 'up') {
      if (v.password.length < 8) throw new Error('Use at least 8 characters.');
      if (v.password !== v.confirm) throw new Error('The passwords do not match.');
      const { data } = check(await sb.auth.signUp({ email: v.email, password: v.password, options: { data: { full_name: v.full_name }, emailRedirectTo: here() } }));
      if (!data.session) setNotice('Check your email and confirm your address, then come back here and sign in.');
    } else {
      check(await sb.auth.resetPasswordForEmail(v.email, { redirectTo: here() }));
      setNotice('If that address has an account, a reset link is on its way. Open it in this browser.');
    }
  };
  return (
    <div className="auth">
      <div className="auth-hero">
        <p className="wordmark">FASHION <em>IQ</em></p>
        <h1>The intelligent operating system for independent fashion businesses.</h1>
        <p>Verified information. Accurate calculations. Controlled commitments. Traceable decisions.</p>
      </div>
      <div className="auth-card">
        <h2>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create your account' : 'Reset password'}</h2>
        <Form key={mode} fields={fields} submit={mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'} onSubmit={submit} />
        {notice && <p className="notice" role="status">{notice}</p>}
        {google && mode !== 'reset' && <button className="wide-btn" onClick={() => action.run(async () => check(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: here() } })))}>Continue with Google</button>}
        <Alert error={action.error} />
        <p className="switch">
          {mode !== 'in' && <button className="link" onClick={() => setMode('in')}>I have an account</button>}
          {mode !== 'up' && <button className="link" onClick={() => setMode('up')}>Create account</button>}
          {mode !== 'reset' && <button className="link" onClick={() => setMode('reset')}>Forgot password?</button>}
        </p>
      </div>
    </div>
  );
}

export function NewPassword() {
  const { doneRecovering } = useApp();
  return (
    <div className="auth"><div className="auth-card">
      <h2>Choose a new password</h2>
      <Form fields={[{ name: 'password', label: 'New password', type: 'password', required: true, wide: true }]} submit="Save password"
        onSubmit={async (v) => { if (v.password.length < 8) throw new Error('Use at least 8 characters.'); check(await sb.auth.updateUser({ password: v.password })); doneRecovering(); }} />
    </div></div>
  );
}

export function Invitations({ onAccepted }: { onAccepted?: (business: string) => void }) {
  const { refresh, select } = useApp();
  const { data } = useLoad<Row[]>(() => must(sb.rpc('my_invitations')), []);
  const action = useAction();
  if (!data?.length) return null;
  return (
    <div className="notice">
      <strong>Invitations for you</strong>
      {data.map((i) => (
        <p key={i.id}>{i.business_name} as {i.roles.map(label).join(', ')}{' '}
          <button className="primary" disabled={action.busy} onClick={() => action.run(async () => { const b = await must<string>(sb.rpc('accept_invitation', { p_id: i.id })); select(b); await refresh(); onAccepted?.(b); })}>Accept</button></p>
      ))}
      <Alert error={action.error} />
    </div>
  );
}

export function NewBusinessForm({ done }: { done?: () => void }) {
  const { refresh, select } = useApp();
  return (
    <Form submit="Create business" fields={[
      { name: 'name', label: 'Business name', required: true, wide: true },
      { name: 'country', label: 'Country', def: 'South Africa', required: true },
      { name: 'currency', label: 'Currency', type: 'select', options: CURRENCIES, def: 'ZAR', required: true },
      { name: 'business_type', label: 'Business type', type: 'select', options: ['sole_proprietor', 'private_company', 'partnership', 'cooperative', 'non_profit', 'other'] },
      { name: 'email', label: 'Business email', type: 'email' }, { name: 'phone', label: 'Business phone' },
    ]} onSubmit={async (v) => {
      const id = await must<string>(sb.rpc('create_business', { p_name: v.name, p_currency: v.currency, p_country: v.country }));
      const extra = { business_type: v.business_type, email: v.email, phone: v.phone };
      if (Object.values(extra).some(Boolean)) await must(sb.from('businesses').update(extra).eq('id', id).select().single());
      select(id); await refresh(); done?.(); }} />
  );
}

export function Onboarding() {
  return (
    <div className="auth"><div className="auth-card">
      <p className="wordmark dark">FASHION <em>IQ</em></p>
      <h2>Set up your business</h2>
      <p className="muted">You will be its Owner. You can invite your team later.</p>
      <Invitations />
      <NewBusinessForm />
      <p className="switch"><button className="link" onClick={() => sb.auth.signOut()}>Sign out</button></p>
    </div></div>
  );
}
