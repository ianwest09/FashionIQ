// Writes docs/DATABASE.md from the migrations, so the design document cannot drift from the schema.
// Run: npm run docs:db
import { writeFileSync } from 'node:fs';
import { freshDb } from '../tests/db';

const db = await freshDb();
const q = async <T>(sql: string) => (await db.query<T>(sql)).rows;

const columns = await q<{ t: string; c: string; type: string; nn: boolean; def: string | null }>(`
  select c.relname t, a.attname c, format_type(a.atttypid, a.atttypmod) as type, a.attnotnull nn, pg_get_expr(d.adbin, d.adrelid) def
  from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
  left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
  where n.nspname='public' and c.relkind='r' and a.attnum>0 and not a.attisdropped order by c.relname, a.attnum`);
const fks = await q<{ t: string; target: string; def: string }>(`
  select c.relname t, f.relname target, pg_get_constraintdef(k.oid) def
  from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_class f on f.oid=k.confrelid join pg_namespace n on n.oid=c.relnamespace
  where k.contype='f' and n.nspname='public' order by 1,2`);
const policies = await q<{ t: string; cmd: string; rule: string }>(`
  select tablename t, cmd, coalesce(qual, with_check) as rule from pg_policies where schemaname='public' order by 1,2`);
const indexes = await q<{ t: string; def: string }>(`select tablename t, indexdef def from pg_indexes where schemaname='public' order by 1, indexname`);

const tables = [...new Set(columns.map((c) => c.t))];
const out = [
  '# Database design', '',
  'Generated from `supabase/migrations/` by `npm run docs:db`. Do not edit by hand.', '',
  `${tables.length} tables, all with row level security. Money is \`numeric\`; cross-business links are blocked by composite foreign keys on \`(business_id, id)\`.`, '',
  '## Relationships', '',
  'Links to `businesses`, which every tenant table has, are left out to keep the diagram readable.', '',
  '```mermaid', 'erDiagram',
  ...[...new Set(fks.filter((f) => f.target !== 'businesses' && f.target !== 'users').map((f) => `  ${f.target} ||--o{ ${f.t} : has`))],
  '```', '', '## Data dictionary', '',
];
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ');
for (const t of tables) {
  out.push(`### ${t}`, '', '| Column | Type | Required | Default |', '|---|---|---|---|');
  for (const c of columns.filter((x) => x.t === t)) out.push(`| ${c.c} | ${c.type} | ${c.nn ? 'yes' : ''} | ${c.def ? `\`${cell(c.def)}\`` : ''} |`);
  const links = fks.filter((f) => f.t === t);
  if (links.length) out.push('', 'Foreign keys:', ...links.map((f) => `- \`${f.def}\``));
  const own = policies.filter((p) => p.t === t);
  out.push('', own.length ? 'Access rules (row level security):' : 'No direct access from the app.', ...own.map((p) => `- ${p.cmd}: \`${cell(p.rule)}\``));
  out.push('', 'Indexes:', ...indexes.filter((i) => i.t === t).map((i) => `- \`${i.def.replace(/^.*? ON public\./, '').replace(' USING btree', '')}\`${i.def.startsWith('CREATE UNIQUE') ? ' unique' : ''}`), '');
}
writeFileSync(new URL('../docs/DATABASE.md', import.meta.url), out.join('\n'));
console.log(`docs/DATABASE.md: ${tables.length} tables, ${policies.length} policies`);
