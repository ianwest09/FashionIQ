import { list } from './supabase';
import type { BusinessData } from './analysis';

/** Everything the current role may read, for dashboard, reality check and assistant. */
export async function loadBusinessData(business: Record<string, any>, extra: string[] = []) {
  const tables = ['brands', 'customer_personas', 'research_notes', 'strategy_items', 'financial_entries', 'products', 'product_versions', 'cost_sheets', 'suppliers', 'sales', 'production_orders', ...extra];
  const rows = await Promise.all(tables.map((t) => list(t, business.id)));
  const x = Object.fromEntries(tables.map((t, i) => [t, rows[i]]));
  return {
    business, brands: x.brands, personas: x.customer_personas, research: x.research_notes, strategy: x.strategy_items, finance: x.financial_entries,
    products: x.products, versions: x.product_versions, sheets: x.cost_sheets, suppliers: x.suppliers, sales: x.sales, orders: x.production_orders, all: x,
  } satisfies BusinessData & { all: typeof x };
}
