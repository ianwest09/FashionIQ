import type { Row } from './supabase';

const HIDDEN = ['id', 'business_id', 'created_by', 'deleted_at', 'snapshot'];

const cell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
/** Rows of differing lengths, for documents. */
export const gridCsv = (grid: unknown[][]) => grid.map((r) => r.map(cell).join(',')).join('\r\n');

/** Spreadsheet-safe CSV: quoted, and text that a spreadsheet would run as a formula is neutralised. */
export function toCsv(rows: Row[]) {
  const keys = Object.keys(rows[0] ?? {}).filter((k) => !HIDDEN.includes(k));
  return [keys.map(cell).join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join('\r\n');
}

export const downloadCsv = (name: string, rows: Row[]) => downloadText(`fashioniq-${name}.csv`, toCsv(rows));
export function downloadText(filename: string, csv: string) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })), download: filename });
  a.click();
  URL.revokeObjectURL(a.href);
}
