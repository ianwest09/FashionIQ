// Overhead per garment and cash flow from the Financial plan figures. Exact decimals; assumptions returned with results.
import Decimal from 'decimal.js';
import { D, sum } from './calc';

type Entry = Record<string, any>;

/** Monthly fixed costs shared over planned output, rounded up to the cent so costs are never under-recovered. */
export function overheadPerUnit(entries: Entry[], currency: string, units: string) {
  const fixed = entries.filter((e) => e.kind === 'monthly_fixed_cost');
  const lines = fixed.filter((e) => e.currency === currency);
  const monthly = sum(lines.map((e) => e.amount));
  const valid = /^[1-9]\d{0,8}$/.test(units);
  return {
    lines, monthly,
    perUnit: valid && lines.length ? monthly.div(units).toDecimalPlaces(2, Decimal.ROUND_UP) : null,
    estimated: lines.filter((e) => e.basis === 'estimated').length,
    otherCurrency: fixed.length - lines.length,
  };
}

const addMonths = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

/**
 * Month-by-month projection. Monthly figures repeat from the month they are dated; one-off figures count in their
 * month. One-offs dated before the first month are taken to be reflected in cash on hand already.
 */
export function cashFlow(entries: Entry[], currency: string, start: string, months = 12) {
  const mine = entries.filter((e) => e.currency === currency);
  const month = (e: Entry) => String(e.entry_date).slice(0, 7);
  const of = (kind: string) => mine.filter((e) => e.kind === kind);
  const opening = sum(of('cash_on_hand').map((e) => e.amount));
  let balance = opening;
  const rows = Array.from({ length: months }, (_, i) => {
    const m = addMonths(start, i);
    const repeating = (k: string) => sum(of(k).filter((e) => month(e) <= m).map((e) => e.amount));
    const once = (k: string) => sum(of(k).filter((e) => month(e) === m).map((e) => e.amount));
    const moneyIn = repeating('monthly_revenue_forecast').plus(once('funding'));
    const moneyOut = repeating('monthly_fixed_cost').plus(once('startup_cost')).plus(once('expense'));
    balance = balance.plus(moneyIn).minus(moneyOut);
    return { month: m, moneyIn, moneyOut, closing: balance };
  });
  return {
    opening, rows,
    firstShortfall: rows.find((r) => r.closing.lt(0))?.month ?? null,
    lowest: rows.reduce((a, r) => Decimal.min(a, r.closing), D(opening)),
    leftOut: mine.filter((e) => ['funding', 'startup_cost', 'expense'].includes(e.kind) && month(e) < start).length,
    otherCurrency: entries.length - mine.length,
  };
}
