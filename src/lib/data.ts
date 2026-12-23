import { list, listMaterials, listVersions } from './supabase';
import type { BusinessData } from './analysis';

/** Everything the current role may read, for dashboard, reality check and assistant. */
export async function loadBusinessData(business: Record<string, any>, extra: string[] = []) {
  const tables = ['brands', 'customer_personas', 'research_notes', 'strategy_items', 'financial_entries', 'products', 'cost_sheets', 'suppliers', 'sales', 'production_orders', ...extra];
  const [versions, ...rows] = await Promise.all([listVersions(business.id), ...tables.map((t) => t === 'materials' ? listMaterials(business.id) : list(t, business.id))]);
  const x = Object.fromEntries(tables.map((t, i) => [t, rows[i]]));
  // Without tech pack access versions arrive as summaries, so checks that need specifications must be skipped.
  const techpack = !versions.length || 'design_spec' in versions[0];
  return {
    business, techpack, brands: x.brands, personas: x.customer_personas, research: x.research_notes, strategy: x.strategy_items, finance: x.financial_entries,
    products: x.products, versions, sheets: x.cost_sheets, suppliers: x.suppliers, sales: x.sales, orders: x.production_orders, all: x,
  } satisfies BusinessData & { all: typeof x };
}
