import { toCsv } from '../src/lib/csv';
import { describe, expect, it } from 'vitest';
import { baseScenario, breakEvenUnits, labourCost, materialsCost, price, simulate } from '../src/lib/calc';
import { productionRisk, realityCheck, validateProduct } from '../src/lib/analysis';

describe('costing', () => {
  const m = materialsCost([{ consumption: '2.5', wastage_pct: '4', unit_price: '89.90' }, { consumption: 1, wastage_pct: 0, unit_price: '0.10' }, { consumption: 1, wastage_pct: 0, unit_price: '0.20' }]);
  const l = labourCost([{ minutes: '42.5', rate_per_minute: '1.35' }]);
  it('matches the database trigger to the cent (see rls.test.ts)', () => {
    const p = price({ materials: m, labour: l, overhead: 35, other: 0, wholesaleMarkup: 2, retailMarkup: '2.2', vatRate: 15 });
    expect([m, l, p.total, p.wholesale, p.retail, p.retailInclVat, p.retailMargin!].map((x) => x.toFixed(2)))
      .toEqual(['234.04', '57.38', '326.42', '652.84', '1436.25', '1651.69', '77.27']);
  });
  it('avoids binary float error', () => {
    expect(materialsCost([{ consumption: 0.1, wastage_pct: 0, unit_price: 3 }, { consumption: 0.2, wastage_pct: 0, unit_price: 3 }]).toString()).toBe('0.9');
    expect(materialsCost([{ consumption: 1, wastage_pct: 0, unit_price: '1.005' }]).toString()).toBe('1.01');
  });
  it('break-even', () => {
    expect(breakEvenUnits(1000, 150, 100)).toBe(20);
    expect(breakEvenUnits(1001, 150, 100)).toBe(21);
    expect(breakEvenUnits(1000, 90, 100)).toBeNull();
  });
  it('what-if: price change, discount and sell-through', () => {
    const sheet = { materials_cost: '100', labour_cost: '50', overhead_per_unit: '10', other_per_unit: '0', retail_price: '400', wholesale_price: '250' };
    const base = simulate(sheet, { ...baseScenario(sheet), quantity: '100' });
    expect([base.unitCost.toFixed(2), base.revenue.toFixed(2), base.profit.toFixed(2)]).toEqual(['160.00', '40000.00', '24000.00']);
    const s = simulate(sheet, { ...baseScenario(sheet), quantity: '100', materialChangePct: '10', discountPct: '25', sellThroughPct: '60', fixedCosts: '5000' });
    expect([s.unitCost.toFixed(2), s.retail.toFixed(2), s.revenue.toFixed(2), s.profit.toFixed(2), s.breakEven]).toEqual(['170.00', '300.00', '18000.00', '-4000.00', 39]);
  });
});

describe('rule analysis', () => {
  const empty = { business: { currency: 'ZAR' }, brands: [], personas: [], research: [], strategy: [], finance: [], products: [], versions: [], sheets: [], suppliers: [], sales: [], orders: [] };
  it('reports gaps instead of inventing data', () => {
    const r = realityCheck(empty);
    expect(r.find((s) => s.title === 'Strengths')!.items).toHaveLength(0);
    expect(r.find((s) => s.title === 'Missing information')!.items.length).toBeGreaterThan(3);
  });
  it('validator is not ready without specs', () => {
    const v = validateProduct({ product: {}, version: { id: '1', status: 'draft' }, bom: [], ops: [], points: [], samples: [], sheets: [] });
    expect(v.ready).toBe(false); expect(v.passed).toBe(0);
  });
  it('flags overdue production with unconfirmed materials', () => {
    const r = productionRisk({ status: 'in_progress', stage: 'sewing', due_date: '2000-01-01', quantity: 10, materials_confirmed: false }, { inspections: [], defects: [], samples: [], events: [] });
    expect(r.level).toBe('high');
  });
});

describe('CSV export', () => {
  it('quotes values, hides internal ids and neutralises spreadsheet formulas', () => {
    expect(toCsv([{ id: 'x', business_id: 'y', name: '=HYPERLINK("a")', amount: '-12.50', note: null }]))
      .toBe('"name","amount","note"\r\n"\'=HYPERLINK(""a"")","-12.50",""');
  });
});
