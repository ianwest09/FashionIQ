import { D } from './calc';
export const money = (v: unknown, currency = 'ZAR') => {
  if (v === null || v === undefined || v === '') return '—';
  const [int, dec] = D(v).abs().toFixed(2).split('.');
  return `${D(v).lt(0) ? '−' : ''}${currency === 'ZAR' ? 'R' : currency + ' '}${int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.${dec}`;
};
export const date = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const label = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()));
