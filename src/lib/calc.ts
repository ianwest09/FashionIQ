// Deterministic money maths. Mirrors private.cost_sheet_calc() in the database (ROUND_HALF_UP, 2dp).
import Decimal from 'decimal.js';

export const D = (v: unknown) => new Decimal(v === null || v === undefined || v === '' ? 0 : String(v));
export const r2 = (d: Decimal) => d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
export const sum = (xs: unknown[]) => xs.reduce<Decimal>((a, x) => a.plus(D(x)), new Decimal(0));

export interface BomLine { consumption: unknown; wastage_pct: unknown; unit_price: unknown; category?: string }
export interface Operation { minutes: unknown; rate_per_minute: unknown }

export const materialsCost = (lines: BomLine[]) =>
  r2(lines.reduce((a, l) => a.plus(D(l.consumption).times(D(1).plus(D(l.wastage_pct).div(100))).times(D(l.unit_price))), new Decimal(0)));
export const labourCost = (ops: Operation[]) =>
  r2(ops.reduce((a, o) => a.plus(D(o.minutes).times(D(o.rate_per_minute))), new Decimal(0)));

export interface PriceInputs {
  materials: Decimal | string; labour: Decimal | string; overhead: unknown; other: unknown;
  wholesaleMarkup: unknown; retailMarkup: unknown; vatRate: unknown;
}
export function price(i: PriceInputs) {
  const total = D(i.materials).plus(D(i.labour)).plus(D(i.overhead)).plus(D(i.other));
  const wholesale = r2(total.times(D(i.wholesaleMarkup)));
  const retail = r2(wholesale.times(D(i.retailMarkup)));
  const margin = (p: Decimal) => (p.gt(0) ? r2(p.minus(total).times(100).div(p)) : null);
  return {
    total, wholesale, retail,
    retailInclVat: r2(retail.times(D(1).plus(D(i.vatRate).div(100)))),
    retailMargin: margin(retail), wholesaleMargin: margin(wholesale),
  };
}

/** Units needed to cover fixed costs. Null when each unit loses money. */
export function breakEvenUnits(fixed: unknown, sellingPrice: unknown, unitCost: unknown): number | null {
  const contribution = D(sellingPrice).minus(D(unitCost));
  if (contribution.lte(0)) return null;
  return D(fixed).div(contribution).ceil().toNumber();
}

export interface Scenario {
  materialChangePct: string; labourChangePct: string; overheadPerUnit: string; otherPerUnit: string;
  retailPrice: string; // blank = keep sheet retail price
  quantity: string; discountPct: string; wholesaleSharePct: string; sellThroughPct: string; fixedCosts: string;
}
export interface SheetBase { materials_cost: unknown; labour_cost: unknown; retail_price: unknown; wholesale_price: unknown; overhead_per_unit: unknown; other_per_unit: unknown }

export function baseScenario(s: SheetBase): Scenario {
  return { materialChangePct: '0', labourChangePct: '0', overheadPerUnit: String(s.overhead_per_unit), otherPerUnit: String(s.other_per_unit),
    retailPrice: String(s.retail_price), quantity: '50', discountPct: '0', wholesaleSharePct: '0', sellThroughPct: '100', fixedCosts: '0' };
}

export function simulate(sheet: SheetBase, s: Scenario) {
  const materials = r2(D(sheet.materials_cost).times(D(1).plus(D(s.materialChangePct).div(100))));
  const labour = r2(D(sheet.labour_cost).times(D(1).plus(D(s.labourChangePct).div(100))));
  const unitCost = materials.plus(labour).plus(D(s.overheadPerUnit)).plus(D(s.otherPerUnit));
  const listRetail = s.retailPrice === '' ? D(sheet.retail_price) : D(s.retailPrice);
  const keep = D(1).minus(D(s.discountPct).div(100));
  const retail = r2(listRetail.times(keep));
  const wholesale = r2(D(sheet.wholesale_price).times(keep));
  const qty = Decimal.max(D(s.quantity).floor(), 0);
  const sold = qty.times(D(s.sellThroughPct).div(100)).floor();
  const wsUnits = sold.times(D(s.wholesaleSharePct).div(100)).floor();
  const revenue = r2(retail.times(sold.minus(wsUnits)).plus(wholesale.times(wsUnits)));
  const spend = r2(unitCost.times(qty).plus(D(s.fixedCosts)));
  const profit = revenue.minus(spend);
  const avgPrice = sold.gt(0) ? revenue.div(sold) : retail;
  return {
    unitCost, retail, wholesale, revenue, spend, profit, sold: sold.toNumber(),
    margin: revenue.gt(0) ? r2(profit.times(100).div(revenue)) : null,
    unitMargin: retail.gt(0) ? r2(retail.minus(unitCost).times(100).div(retail)) : null,
    breakEven: breakEvenUnits(s.fixedCosts, avgPrice, unitCost),
    cashAtRisk: spend,
  };
}
