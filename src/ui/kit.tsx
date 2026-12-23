import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { label } from '../lib/format';

/** Load async data; reload() after writes. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    fn().then((d) => { if (live) { setData(d); setError(''); } }).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, reload };
}

/** Run a write and surface its error. */
export function useAction(after?: () => void) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await fn(); after?.(); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  };
  return { run, error, busy, setError };
}

export const Alert = ({ error }: { error?: string }) => (error ? <p className="alert" role="alert">{error}</p> : null);
export const Loading = ({ error }: { error?: string }) => (error ? <Alert error={error} /> : <p className="muted loading">Loading…</p>);
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;

export function Page({ title, kicker, actions, back, children }: { title: string; kicker?: string; actions?: ReactNode; back?: string; children: ReactNode }) {
  return (
    <div className="page">
      <header className="page-head">
        <div>{back && <Link to={back} className="back">← Back</Link>}{kicker && <p className="kicker">{kicker}</p>}<h1>{title}</h1></div>
        {actions && <div className="actions">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
export const Card = ({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`card ${className}`}>
    {(title || actions) && <div className="card-head"><h2>{title}</h2><div className="actions">{actions}</div></div>}
    {children}
  </section>
);
const TONES: Record<string, string> = {
  approved: 'good', published: 'good', verified: 'good', completed: 'good', pass: 'good', confirmed: 'good', actual: 'good', fulfilled: 'good', issued: 'good', done: 'good', record: 'good', low: 'good',
  pending_approval: 'warn', in_review: 'warn', pending: 'warn', conditional: 'warn', medium: 'warn', major: 'warn', assumption: 'warn', estimated: 'warn', estimate: 'warn', unverified: 'warn', calculation: 'info',
  rejected: 'bad', fail: 'bad', high: 'bad', critical: 'bad', missing: 'bad', cancelled: 'bad',
};
export const Badge = ({ value, tone }: { value: unknown; tone?: string }) => <span className={`badge ${tone ?? TONES[String(value)] ?? ''}`}>{label(value)}</span>;

export function Tabs({ tabs, value, onChange }: { tabs: string[]; value: string; onChange: (t: string) => void }) {
  return <nav className="tabs" role="tablist">{tabs.map((t) => <button key={t} role="tab" aria-selected={t === value} className={t === value ? 'on' : ''} onClick={() => onChange(t)}>{t}</button>)}</nav>;
}
export const Stat = ({ name, value, hint, tone }: { name: string; value: ReactNode; hint?: string; tone?: string }) => (
  <div className={`stat ${tone ?? ''}`}><span>{name}</span><strong>{value}</strong>{hint && <small>{hint}</small>}</div>
);

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="card-head"><h2>{title}</h2><button className="ghost" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}

export interface FieldDef {
  name: string; label: string; type?: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox' | 'email' | 'url' | 'password' | 'color';
  options?: (string | { value: string; label: string })[]; required?: boolean; hint?: string; def?: unknown; wide?: boolean;
}

/** Turns form values into a row: blanks become null; numbers stay as exact strings. */
export function Form({ fields, initial = {}, submit, onSubmit, children }: {
  fields: FieldDef[]; initial?: Record<string, any>; submit: string;
  onSubmit: (values: Record<string, any>) => Promise<unknown>; children?: ReactNode;
}) {
  const start = () => Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? f.def ?? (f.type === 'checkbox' ? false : '')]));
  const [v, setV] = useState<Record<string, any>>(start);
  const { run, error, busy } = useAction();
  const go = (e: FormEvent) => {
    e.preventDefault();
    run(() => onSubmit(Object.fromEntries(fields.map((f) => [f.name, f.type === 'checkbox' ? !!v[f.name] : v[f.name] === '' ? null : v[f.name]]))));
  };
  return (
    <form onSubmit={go} className="form">
      {fields.map((f) => {
        const set = (value: unknown) => setV((s) => ({ ...s, [f.name]: value }));
        const common = { id: f.name, name: f.name, required: f.required, value: v[f.name] ?? '', onChange: (e: any) => set(e.target.value) };
        return (
          <label key={f.name} className={`${f.type === 'textarea' || f.wide ? 'wide' : ''} ${f.type === 'checkbox' ? 'check' : ''}`}>
            <span>{f.label}{f.required && ' *'}</span>
            {f.type === 'textarea' ? <textarea rows={3} {...common} />
              : f.type === 'select' ? (
                <select {...common}>
                  {!f.required && <option value="">—</option>}
                  {f.required && !v[f.name] && <option value="">Choose…</option>}
                  {f.options?.map((o) => typeof o === 'string' ? <option key={o} value={o}>{label(o)}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : f.type === 'checkbox' ? <input type="checkbox" id={f.name} name={f.name} checked={!!v[f.name]} onChange={(e) => set(e.target.checked)} />
                : <input {...common} type={f.type === 'number' ? 'text' : f.type ?? 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined}
                    pattern={f.type === 'number' ? '-?[0-9]*[.]?[0-9]+' : undefined} title={f.type === 'number' ? 'A number, using a dot for decimals' : undefined} />}
            {f.hint && <small>{f.hint}</small>}
          </label>
        );
      })}
      {children}
      <Alert error={error} />
      <div className="form-foot"><button className="primary" disabled={busy}>{busy ? 'Saving…' : submit}</button></div>
    </form>
  );
}
