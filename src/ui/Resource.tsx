import { useState, type ReactNode } from 'react';
import { list, must, sb, type Row } from '../lib/supabase';
import { useApp } from '../lib/context';
import { date, label, money } from '../lib/format';
import { Alert, Badge, Card, Empty, Form, Loading, Modal, useAction, useLoad, type FieldDef } from './kit';

import { downloadCsv } from '../lib/csv';
export type Col = { key: string; label: string; kind?: 'money' | 'date' | 'badge' | 'text'; render?: (r: Row) => ReactNode };

export interface ResourceProps {
  table: string; title: string; noun: string; area: string; fields: FieldDef[]; columns: Col[];
  match?: Row; fixed?: Row; order?: string; empty?: string; intro?: ReactNode; onOpen?: (r: Row) => void;
  rowActions?: (r: Row, reload: () => void) => ReactNode; readOnly?: boolean; appendOnly?: boolean; onChanged?: () => void;
}

/** One list + form for any business table. Removal archives the row (soft delete). */
export function Resource(p: ResourceProps) {
  const { bid, can, business } = useApp();
  const key = JSON.stringify(p.match ?? {});
  const { data, error, reload } = useLoad(() => list(p.table, bid, p.match, p.order), [p.table, bid, key]);
  const [editing, setEditing] = useState<Row | null>(null);
  const [filter, setFilter] = useState('');
  const changed = () => { reload(); p.onChanged?.(); };
  const action = useAction(changed);
  const writable = can(p.area) && !p.readOnly;

  const save = async (values: Row) => {
    const row = { ...values };
    // Columns with database defaults must be omitted rather than sent as null.
    for (const k of Object.keys(row)) if (row[k] === null && !editing?.id) delete row[k];
    if (editing?.id) await must(sb.from(p.table).update(row).eq('id', editing.id).select().single());
    else await must(sb.from(p.table).insert({ ...row, ...p.fixed, business_id: bid }).select().single());
    setEditing(null); changed();
  };

  const cell = (r: Row, c: Col) => c.render ? c.render(r)
    : c.kind === 'money' ? money(r[c.key], r.currency ?? business?.currency)
    : c.kind === 'date' ? date(r[c.key])
    : c.kind === 'badge' ? <Badge value={r[c.key]} />
    : String(r[c.key] ?? '—');

  const shown = data?.filter((r) => !filter || Object.values(r).some((v) => String(v).toLowerCase().includes(filter.toLowerCase())));

  return (
    <Card title={p.title} actions={<>{!!data?.length && <button onClick={() => downloadCsv(p.table, data)}>CSV</button>}{writable && <button className="primary" onClick={() => setEditing({})}>+ {p.noun}</button>}</>}>
      {p.intro}
      <Alert error={action.error} />
      {!data ? <Loading error={error} /> : data.length === 0 ? <Empty>{p.empty ?? `No ${p.title.toLowerCase()} yet.`}</Empty> : (
        <>
          {data.length > 6 && <input className="search" type="search" placeholder={`Search ${p.title.toLowerCase()}…`} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Search" />}
          <table className="table">
            <thead><tr>{p.columns.map((c) => <th key={c.key}>{c.label}</th>)}<th /></tr></thead>
            <tbody>
              {shown!.map((r) => (
                <tr key={r.id}>
                  {p.columns.map((c, i) => (
                    <td key={c.key} data-label={c.label}>{i === 0 && p.onOpen ? <button className="link" onClick={() => p.onOpen!(r)}>{cell(r, c)}</button> : cell(r, c)}</td>
                  ))}
                  <td className="row-actions">
                    {p.rowActions?.(r, changed)}
                    {writable && !p.appendOnly && <>
                      <button className="ghost" onClick={() => setEditing(r)}>Edit</button>
                      <button className="ghost danger" onClick={() => confirm(`Archive this ${p.noun.toLowerCase()}?`) && action.run(() => must(sb.from(p.table).update({ deleted_at: new Date().toISOString() }).eq('id', r.id).select().single()))}>Archive</button>
                    </>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {editing && (
        <Modal title={`${editing.id ? 'Edit' : 'New'} ${label(p.noun).toLowerCase()}`} onClose={() => setEditing(null)}>
          <Form fields={p.fields} initial={editing} submit="Save" onSubmit={save} />
        </Modal>
      )}
    </Card>
  );
}
