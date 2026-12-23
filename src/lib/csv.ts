import type { Row } from './supabase';

const HIDDEN = ['id', 'business_id', 'created_by', 'deleted_at', 'snapshot'];

/** Spreadsheet-safe CSV: quoted, and text that a spreadsheet would run as a formula is neutralised. */
export function toCsv(rows: Row[]) {
  const keys = Object.keys(rows[0] ?? {}).filter((k) => !HIDDEN.includes(k));
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return [keys.map(cell).join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join('\r\n');
}

export function downloadCsv(name: string, rows: Row[]) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['\ufeff' + toCsv(rows)], { type: 'text/csv' })), download: `fashioniq-${name}.csv` });
  a.click();
  URL.revokeObjectURL(a.href);
}
