import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://qdmktidktzrcgfbesmnq.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_N8qauYWLVnZIpZXSdXqhfA_RoJP0boq';
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: 'pkce' } });

export type Row = Record<string, any>;
export function friendly(message: string) {
  if (/row-level security/i.test(message)) return 'Your role does not allow this action.';
  if (/duplicate key/i.test(message)) return 'That already exists (names, SKUs and codes must be unique).';
  if (/violates foreign key/i.test(message)) return 'This record is linked to other records and cannot be changed that way.';
  if (/failed to fetch/i.test(message)) return 'Cannot reach the database. Check your connection.';
  return message;
}
export async function must<T = any>(q: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(friendly(error.message));
  return data as T;
}
/** Live (not archived) rows of a business table. */
export async function list(table: string, businessId: string, match: Row = {}, order = 'created_at'): Promise<Row[]> {
  let q = sb.from(table).select('*').eq('business_id', businessId).is('deleted_at', null).match(match)
    .order(order, { ascending: order !== 'created_at' }).limit(1000);
  return must(q);
}

/** Versions as the current user may see them: everyone gets number and status; specifications only with tech pack access. */
export async function listVersions(businessId: string, productId?: string): Promise<Row[]> {
  const [summaries, full] = await Promise.all([
    must<Row[]>(sb.rpc('version_summaries', { p_business: businessId })),
    list('product_versions', businessId, productId ? { product_id: productId } : {}, 'version_no'),
  ]);
  return summaries.filter((v) => !productId || v.product_id === productId).map((v) => ({ ...v, ...full.find((f) => f.id === v.id) }));
}

/** Materials as the current user may see them: Sales gets the descriptions, never purchase prices. */
export async function listMaterials(businessId: string): Promise<Row[]> {
  const [summaries, full] = await Promise.all([
    must<Row[]>(sb.rpc('material_summaries', { p_business: businessId })),
    list('materials', businessId, {}, 'name'),
  ]);
  return summaries.map((m) => ({ ...m, ...full.find((f) => f.id === m.id) }));
}
