import { beforeAll, describe, expect, it } from 'vitest';
import { as, freshDb } from './db';
import type { PGlite } from '@electric-sql/pglite';

let db: PGlite;
const u: Record<string, string> = {};
let A: string, B: string, product: string, v1: string, supplier: string;
const q = <T = any>(who: string | null, sql: string, p: unknown[] = []) => as<T>(db, who && u[who], sql, p);
const one = async (who: string, sql: string, p: unknown[] = []) => (await q(who, sql, p))[0];

beforeAll(async () => {
  db = await freshDb();
  for (const n of ['alice', 'bob', 'des', 'view', 'sales', 'fin', 'pm', 'admin', 'outsider']) {
    u[n] = (await db.query<{ id: string }>(`insert into auth.users(email) values ($1) returning id`, [`${n}@t.co`])).rows[0].id;
  }
  A = (await one('alice', `select create_business('Atelier A') as id`)).id;
  B = (await one('bob', `select create_business('Studio B') as id`)).id;
  for (const [n, role] of [['des', 'designer'], ['view', 'viewer'], ['sales', 'sales_manager'], ['fin', 'finance_manager'], ['admin', 'administrator'], ['pm', 'production_manager']]) {
    await q('alice', `insert into memberships(business_id,user_id,roles) values ($1,$2,array[$3]::member_role[])`, [A, u[n], role]);
  }
  product = (await one('des', `insert into products(business_id,name,sku) values ($1,'Wrap dress','WD-1') returning id`, [A])).id;
  v1 = (await one('des', `insert into product_versions(business_id,product_id,version_no) values ($1,$2,1) returning id`, [A, product])).id;
  supplier = (await one('alice', `insert into suppliers(business_id,name) values ($1,'Mill') returning id`, [A])).id;
}, 60_000);

describe('tenant isolation', () => {
  it('another business sees nothing', async () => {
    for (const t of ['products', 'product_versions', 'suppliers', 'audit_logs', 'memberships']) {
      expect(await q('bob', `select * from ${t} where business_id=$1`, [A]), t).toHaveLength(0);
    }
    expect(await q('outsider', 'select * from businesses')).toHaveLength(0);
  });
  it('cannot write into another business', async () => {
    await expect(q('bob', `insert into products(business_id,name,sku) values ($1,'x','x')`, [A])).rejects.toThrow(/row-level security/);
    expect(await q('bob', `update products set name='hacked' where id=$1 returning id`, [product])).toHaveLength(0);
    expect(await q('bob', `delete from products where id=$1 returning id`, [product])).toHaveLength(0);
  });
  it('composite keys block cross-business links', async () => {
    await expect(q('bob', `insert into product_versions(business_id,product_id,version_no) values ($1,$2,9)`, [B, product])).rejects.toThrow(/foreign key/);
    await expect(q('bob', `insert into materials(business_id,name,supplier_id) values ($1,'x',$2)`, [B, supplier])).rejects.toThrow(/foreign key/);
  });
  it('anonymous users have no table access', async () => {
    await expect(q(null, 'select * from products')).rejects.toThrow(/permission denied/);
    await expect(q(null, `select create_business('x')`)).rejects.toThrow(/permission denied/);
  });
});

describe('roles', () => {
  it('viewer reads but cannot write', async () => {
    expect(await q('view', 'select * from products')).toHaveLength(1);
    await expect(q('view', `insert into tasks(business_id,title) values ($1,'x')`, [A])).rejects.toThrow(/row-level security/);
    expect(await q('view', `update products set name='x' returning id`)).toHaveLength(0);
  });
  it('financial records are hidden from design and viewer roles', async () => {
    await q('fin', `insert into financial_entries(business_id,kind,description,amount) values ($1,'cash_on_hand','Bank',5000)`, [A]);
    expect(await q('view', 'select * from financial_entries')).toHaveLength(0);
    expect(await q('des', 'select * from financial_entries')).toHaveLength(0);
    expect(await q('fin', 'select * from financial_entries')).toHaveLength(1);
  });
  it('nobody can self-promote', async () => {
    expect(await q('des', `update memberships set roles='{owner}' where user_id=$1 returning id`, [u.des])).toHaveLength(0);
    expect(await q('admin', `update memberships set roles='{owner}' where user_id=$1 returning id`, [u.admin])).toHaveLength(0);
    await expect(q('admin', `insert into memberships(business_id,user_id,roles) values ($1,$2,'{owner}')`, [A, u.outsider])).rejects.toThrow(/row-level security/);
    await expect(q('admin', `insert into invitations(business_id,email,roles) values ($1,'z@t.co','{administrator}')`, [A])).rejects.toThrow(/row-level security/);
  });
  it('keeps at least one owner', async () => {
    await expect(q('alice', `delete from memberships where user_id=$1 and business_id=$2`, [u.alice, A])).rejects.toThrow(/at least one Owner/);
  });
  it('invitations only work for the invited email', async () => {
    const inv = await one('alice', `insert into invitations(business_id,email,roles) values ($1,'outsider@t.co','{viewer}') returning id`, [A]);
    await expect(q('bob', `select accept_invitation($1)`, [inv.id])).rejects.toThrow(/not found/);
    expect(await q('outsider', `select * from my_invitations()`)).toHaveLength(1);
    await q('outsider', `select accept_invitation($1)`, [inv.id]);
    expect(await q('outsider', 'select * from products')).toHaveLength(1);
  });
});

describe('versions, costing and production', () => {
  let sheet: string;
  const po = () => `insert into production_orders(business_id,product_id,version_id,quantity) values ($1,$2,$3,50) returning id`;
  it('rejects production on a draft version', async () => {
    await expect(q('alice', po(), [A, product, v1])).rejects.toThrow(/approved product version/);
  });
  it('computes cost in NUMERIC', async () => {
    await q('des', `insert into bom_lines(business_id,version_id,component,consumption,wastage_pct,unit_price) values
      ($1,$2,'Shell',2.5,4,89.90),($1,$2,'Label',1,0,0.10),($1,$2,'Thread',1,0,0.20)`, [A, v1]);
    await q('des', `insert into operations(business_id,version_id,name,minutes,rate_per_minute) values ($1,$2,'Sew',42.5,1.35)`, [A, v1]);
    const s = await one('fin', `insert into cost_sheets(business_id,product_id,version_id,overhead_per_unit,wholesale_markup,retail_markup,vat_rate)
      values ($1,$2,$3,35,2,2.2,15) returning *`, [A, product, v1]);
    sheet = s.id;
    // 2.5*1.04*89.90 + 0.30 = 234.04; 42.5*1.35 = 57.375 -> 57.38
    expect([s.materials_cost, s.labour_cost, s.total_cost, s.wholesale_price, s.retail_price, s.retail_price_incl_vat, s.retail_margin_pct].map(String))
      .toEqual(['234.04', '57.38', '326.42', '652.84', '1436.25', '1651.69', '77.27']);
  });
  it('refuses to mix currencies', async () => {
    await expect(q('fin', `insert into cost_sheets(business_id,product_id,version_id,currency) values ($1,$2,$3,'USD')`, [A, product, v1])).rejects.toThrow(/currency/);
  });
  it('only admins approve, after review', async () => {
    await expect(q('des', `update product_versions set status='approved' where id=$1`, [v1])).rejects.toThrow(/Owner or Administrator/);
    await expect(q('alice', `update product_versions set status='approved' where id=$1`, [v1])).rejects.toThrow(/review/);
    await q('des', `update product_versions set status='in_review' where id=$1`, [v1]);
    await expect(q('des', `update bom_lines set unit_price=1 where version_id=$1`, [v1])).rejects.toThrow(/locked/);
    await q('alice', `update product_versions set status='approved' where id=$1`, [v1]);
    expect(await q('des', `update cost_sheets set status='approved' where id=$1 returning id`, [sheet])).toHaveLength(0);
    expect(await q('fin', `update cost_sheets set status='approved' where id=$1 returning id`, [sheet])).toHaveLength(1);
  });
  it('approved records cannot be rewritten, even by the owner', async () => {
    await expect(q('alice', `update product_versions set design_spec='new' where id=$1`, [v1])).rejects.toThrow(/locked/);
    await expect(q('alice', `delete from product_versions where id=$1`, [v1])).rejects.toThrow(/permanent/);
    await expect(q('alice', `delete from bom_lines where version_id=$1`, [v1])).rejects.toThrow(/locked/);
    await expect(q('alice', `update cost_sheets set overhead_per_unit=1 where id=$1`, [sheet])).rejects.toThrow(/locked/);
  });
  it('production needs approval and pins the exact version', async () => {
    const o = await one('alice', po(), [A, product, v1]);
    await q('alice', `update production_orders set status='pending_approval' where id=$1`, [o.id]);
    await expect(q('alice', `update production_orders set status='approved' where id=$1`, [o.id])).rejects.toThrow(/cannot be released/);
    const sample = await one('des', `insert into samples(business_id,product_id,version_id,sample_type,status) values ($1,$2,$3,'pre_production','approved') returning decided_by, decided_at`, [A, product, v1]);
    expect(sample.decided_by).toBe(u.des);
    await q('alice', `update production_orders set status='approved' where id=$1`, [o.id]);
    await expect(q('alice', `update production_orders set quantity=500 where id=$1`, [o.id])).rejects.toThrow(/locked/);
    const v2 = await one('des', `insert into product_versions(business_id,product_id,version_no) values ($1,$2,2) returning id`, [A, product]);
    await q('des', `update product_versions set status='in_review' where id=$1`, [v2.id]);
    await q('alice', `update product_versions set status='approved' where id=$1`, [v2.id]);
    expect((await one('alice', `select status from product_versions where id=$1`, [v1])).status).toBe('superseded');
    expect((await one('alice', `select version_id from production_orders where id=$1`, [o.id])).version_id).toBe(v1);
  });
});

describe('purchasing, sales and passports', () => {
  it('purchase orders need finance approval and then lock', async () => {
    const p = await one('alice', `insert into purchase_orders(business_id,supplier_id) values ($1,$2) returning id`, [A, supplier]);
    await q('alice', `insert into po_lines(business_id,po_id,description,quantity,unit_price) values ($1,$2,'Linen',100,89.90)`, [A, p.id]);
    await q('alice', `update purchase_orders set status='pending_approval' where id=$1`, [p.id]);
    await expect(q('pm', `update purchase_orders set status='approved' where id=$1`, [p.id])).rejects.toThrow(/approve or issue/);
    expect(await q('fin', `update purchase_orders set status='approved' where id=$1 returning status`, [p.id])).toHaveLength(1);
    await expect(q('fin', `update purchase_orders set notes='x' where id=$1`, [p.id])).rejects.toThrow(/not edit/);
    expect(String((await one('fin', `select total from purchase_orders where id=$1`, [p.id])).total)).toBe('8990.00');
    await expect(q('fin', `insert into po_lines(business_id,po_id,description,quantity,unit_price) values ($1,$2,'x',1,1)`, [A, p.id])).rejects.toThrow(/draft/);
  });
  it('confirmed sales and payments are permanent', async () => {
    const s = await one('sales', `insert into sales(business_id) values ($1) returning id`, [A]);
    await q('sales', `insert into sale_items(business_id,sale_id,product_id,quantity,unit_price) values ($1,$2,$3,3,0.10)`, [A, s.id, product]);
    await q('sales', `update sales set status='confirmed' where id=$1`, [s.id]);
    await q('sales', `insert into payments(business_id,sale_id,amount) values ($1,$2,0.20)`, [A, s.id]);
    expect(String((await one('sales', 'select balance from sale_balances where id=$1', [s.id])).balance)).toBe('0.10');
    await expect(q('sales', `delete from sale_items where sale_id=$1`, [s.id])).rejects.toThrow(/draft/);
    expect(await q('sales', `delete from payments returning id`)).toHaveLength(0);
    await expect(q('alice', `delete from payments`)).rejects.toThrow(/permanent/);
    expect(await q('bob', 'select * from sale_balances')).toHaveLength(0);
  });
  it('public sees only published, approved fields', async () => {
    const p = await one('des', `insert into passports(business_id,product_id,version_id,public_fields,internal_notes)
      values ($1,$2,$3,'{"Name":"Wrap dress"}','secret cost') returning id, code`, [A, product, v1]);
    const pub = () => q(null, `select get_public_passport($1) as r`, [p.code]);
    expect((await pub())[0].r).toBeNull();
    await expect(q('des', `update passports set status='published' where id=$1`, [p.id])).rejects.toThrow(/publish/);
    await q('alice', `update passports set status='published' where id=$1`, [p.id]);
    const r = (await pub())[0].r;
    expect(r.fields).toEqual({ Name: 'Wrap dress' });
    expect(JSON.stringify(r)).not.toContain('secret');
  });
  it('saved snapshots and reports do not leak figures to other roles', async () => {
    await q('alice', `insert into documents(business_id,title,kind) values ($1,'Costs','cost_sheet'),($1,'Plan','business_plan'),($1,'Pack','tech_pack')`, [A]);
    await q('alice', `insert into assessments(business_id,kind,title,result) values ($1,'reality_check','r','{}')`, [A]);
    await q('alice', `insert into approval_requests(business_id,title,recommendation) values ($1,'t','runway 2 months')`, [A]);
    expect((await q('view', 'select title from documents')).map((r) => r.title)).toEqual(['Pack']);
    expect(await q('view', 'select * from assessments')).toHaveLength(0);
    expect(await q('view', 'select * from approval_requests')).toHaveLength(0);
    expect(await q('fin', 'select * from documents')).toHaveLength(3);
  });
  it('writes an audit trail that only admins can read and nobody can edit', async () => {
    expect((await q('alice', 'select * from audit_logs')).length).toBeGreaterThan(10);
    expect(await q('des', 'select * from audit_logs')).toHaveLength(0);
    await expect(q('alice', 'delete from audit_logs')).rejects.toThrow(/permission denied/);
  });
});

describe('SRS 1.0 rules', () => {
  it('prices from a target margin with every cost category', async () => {
    const p = (await one('des', `insert into products(business_id,name,sku) values ($1,'Tee','T-1') returning id`, [A])).id;
    const v = (await one('des', `insert into product_versions(business_id,product_id,version_no) values ($1,$2,1) returning id`, [A, p])).id;
    const s = await one('fin', `insert into cost_sheets(business_id,product_id,version_id,manufacturing_per_unit,packaging_per_unit,logistics_per_unit,overhead_per_unit,other_per_unit,pricing_method,target_wholesale_margin,target_retail_margin,discount_pct)
      values ($1,$2,$3,180,65,220,35,100,'margin',25,50,10) returning total_cost, wholesale_price, retail_price, retail_margin_pct, discounted_price`, [A, p, v]);
    expect(Object.values(s).map(Number)).toEqual([600, 800, 1200, 50, 1080]);
    await expect(q('fin', `insert into cost_sheets(business_id,product_id,version_id,pricing_method) values ($1,$2,$3,'margin')`, [A, p, v])).rejects.toThrow(/target margins/);
    await expect(q('des', `insert into cost_sheets(business_id,product_id,version_id) values ($1,$2,$3)`, [A, p, v])).rejects.toThrow(/row-level security/);
  });
  it('applies the stricter parts of the permission matrix', async () => {
    await expect(q('des', `insert into suppliers(business_id,name) values ($1,'x')`, [A])).rejects.toThrow(/row-level security/);
    await expect(q('fin', `insert into collections(business_id,name) values ($1,'x')`, [A])).rejects.toThrow(/row-level security/);
    await q('des', `insert into collections(business_id,name,code,year) values ($1,'Summer','SS27',2027)`, [A]);
    for (const who of ['sales', 'fin']) expect(await q(who, 'select * from inspections'), who).toHaveLength(0);
  });
  it('keeps material price history that nobody can edit', async () => {
    const m = (await one('des', `insert into materials(business_id,name,unit_price) values ($1,'Linen',80) returning id`, [A])).id;
    await q('des', `update materials set unit_price=95 where id=$1`, [m]);
    await q('des', `update materials set name='Linen 2' where id=$1`, [m]);
    expect((await q('fin', `select unit_price from material_prices where material_id=$1 order by unit_price`, [m])).map((r) => Number(r.unit_price))).toEqual([80, 95]);
    await expect(q('alice', 'delete from material_prices')).rejects.toThrow(/permission denied/);
    expect(await q('bob', 'select * from material_prices')).toHaveLength(0);
  });
  it('records supplier payments only against approved orders, permanently', async () => {
    const [approved] = await q('alice', `select id from purchase_orders where business_id=$1 and status='approved'`, [A]);
    const draft = (await one('alice', `insert into purchase_orders(business_id,supplier_id,revision_of) values ($1,$2,$3) returning id`, [A, supplier, approved.id])).id;
    const pay = (po: string, who = 'fin') => q(who, `insert into supplier_payments(business_id,po_id,amount) values ($1,$2,500)`, [A, po]);
    await expect(pay(draft)).rejects.toThrow(/approved purchase orders/);
    await expect(pay(approved.id, 'des')).rejects.toThrow(/row-level security/);
    await pay(approved.id);
    await expect(q('alice', 'delete from supplier_payments')).rejects.toThrow(/permanent/);
    expect(await q('view', 'select * from supplier_payments')).toHaveLength(0);
    expect(await q('bob', 'select * from supplier_payments')).toHaveLength(0);
  });
});

describe('multiple roles and the Sales restriction', () => {
  const setRoles = (who: string, target: string, roles: string) => q(who, `update memberships set roles=$1 where business_id=$2 and user_id=$3 returning id`, [roles, A, u[target]]);
  const tech = ['product_versions', 'bom_lines', 'operations', 'measurement_points', 'samples'];

  it('Sales cannot read tech packs, saved copies or validation results', async () => {
    await q('des', `insert into measurement_points(business_id,version_id,code,name,base_value)
      select $1, id, 'A', 'Chest', 50 from product_versions where status='draft' limit 1`, [A]);
    for (const t of tech) {
      expect((await q('view', `select * from ${t}`)).length, t).toBeGreaterThan(0);
      expect(await q('sales', `select * from ${t}`), t).toHaveLength(0);
    }
    await q('alice', `insert into assessments(business_id,kind,title,result) values ($1,'development_validation','v','{}')`, [A]);
    expect((await q('sales', 'select kind from documents')).map((r) => r.kind)).not.toContain('tech_pack');
    expect(await q('sales', `select * from assessments where kind='development_validation'`)).toHaveLength(0);
  });
  it('Sales still sees version numbers and status, and nothing else', async () => {
    const rows = await q('sales', 'select * from version_summaries($1)', [A]);
    expect(rows.length).toBeGreaterThan(0);
    expect(Object.keys(rows[0]).sort()).toEqual(['approved_at', 'business_id', 'created_at', 'id', 'product_id', 'status', 'version_no']);
    expect(await q('bob', 'select * from version_summaries($1)', [A])).toHaveLength(0);
    await expect(q(null, 'select * from version_summaries($1)', [A])).rejects.toThrow(/permission denied/);
  });
  it('combines permissions and removes them again', async () => {
    await setRoles('alice', 'sales', '{sales_manager,designer}');
    expect((await q('sales', 'select * from product_versions')).length).toBeGreaterThan(0);
    await q('sales', `insert into collections(business_id,name) values ($1,'Both')`, [A]);
    await q('sales', `insert into customers(business_id,name) values ($1,'Both')`, [A]);
    await setRoles('alice', 'sales', '{sales_manager}');
    expect(await q('sales', 'select * from product_versions')).toHaveLength(0);
    await expect(q('sales', `insert into collections(business_id,name) values ($1,'x')`, [A])).rejects.toThrow(/row-level security/);
  });
  it('rejects empty, duplicate and viewer-combined role sets', async () => {
    for (const bad of ['{}', '{designer,designer}', '{viewer,sales_manager}', '{NULL}']) {
      await expect(setRoles('alice', 'sales', bad), bad).rejects.toThrow(/roles_check/);
    }
    await expect(q('alice', `insert into invitations(business_id,email,roles) values ($1,'y@t.co','{owner,designer}')`, [A])).rejects.toThrow(/roles_check/);
  });
  it('an Administrator cannot grant or touch Owner or Administrator roles', async () => {
    await expect(setRoles('admin', 'des', '{designer,administrator}')).rejects.toThrow(/row-level security/);
    await expect(setRoles('admin', 'des', '{designer,owner}')).rejects.toThrow(/row-level security/);
    await expect(q('admin', `insert into invitations(business_id,email,roles) values ($1,'y@t.co','{designer,administrator}')`, [A])).rejects.toThrow(/row-level security/);
    expect(await setRoles('admin', 'des', '{designer,sales_manager}')).toHaveLength(1);
    await setRoles('alice', 'des', '{designer,administrator}');
    await setRoles('alice', 'fin', '{finance_manager,administrator}');
    expect(await setRoles('admin', 'fin', '{viewer}')).toHaveLength(0);
    await setRoles('alice', 'des', '{designer}'); await setRoles('alice', 'fin', '{finance_manager}');
  });
  it('the last Owner cannot drop the Owner role', async () => {
    await expect(setRoles('alice', 'alice', '{designer}')).rejects.toThrow(/at least one Owner/);
  });
});

describe('storage', () => {
  const put = (who: string, biz: () => string) => q(who, `insert into storage.objects(bucket_id,name) values ('business-files',$1)`, [`${biz()}/a.jpg`]);
  it('isolates files by business and role', async () => {
    await put('des', () => A);
    await expect(put('view', () => A)).rejects.toThrow(/row-level security/);
    await expect(put('bob', () => A)).rejects.toThrow(/row-level security/);
    expect(await q('bob', 'select * from storage.objects')).toHaveLength(0);
    expect(await q('view', 'select * from storage.objects')).toHaveLength(1);
    expect(await q('des', 'delete from storage.objects returning id')).toHaveLength(0);
  });
});

describe('settings, references and material prices', () => {
  const ref = (who: string, kind: string, source: string, b = A) => q(who, 'select issue_reference($1,$2,$3) as r', [b, kind, source]).then((x) => x[0].r as string);

  it('Sales sees materials without any price', async () => {
    await q('des', `insert into materials(business_id,name,composition,unit_price) values ($1,'Linen','100% linen',89.9)`, [A]);
    expect(await q('sales', 'select * from materials')).toHaveLength(0);
    expect(await q('sales', 'select * from material_prices')).toHaveLength(0);
    const rows = await q('sales', 'select * from material_summaries($1)', [A]);
    expect(rows.map((r) => r.name)).toContain('Linen');
    expect(Object.keys(rows[0]).join()).not.toMatch(/price|currency/);
    expect((await q('view', 'select * from materials')).length).toBeGreaterThan(0);
    expect(await q('bob', 'select * from material_summaries($1)', [A])).toHaveLength(0);
  });
  it('gives each record one sequential reference, per business', async () => {
    await q('alice', `update businesses set document_prefix='ATA', document_start=100 where id=$1`, [A]);
    const first = await ref('des', 'product_brief', product);
    expect(first).toBe('ATA-PB-0100');
    expect(await ref('view', 'product_brief', product)).toBe(first);
    const other = (await one('des', `insert into products(business_id,name,sku) values ($1,'Two','T2') returning id`, [A])).id;
    expect(await ref('des', 'product_brief', other)).toBe('ATA-PB-0101');
    expect(await ref('bob', 'business_plan', B, B)).toBe('FIQ-BP-0001');
  });
  it('refuses references for other businesses or without the role', async () => {
    await expect(ref('bob', 'product_brief', product)).rejects.toThrow(/role does not include/);
    await expect(ref('bob', 'product_brief', product, B)).rejects.toThrow(/not found/);
    await expect(ref('sales', 'tech_pack', v1)).rejects.toThrow(/role does not include/);
    await expect(q('alice', 'select * from document_counters')).rejects.toThrow(/permission denied/);
    await expect(q('alice', `select private.next_reference($1,'PO')`, [B])).rejects.toThrow(/permission denied/);
    await expect(q(null, `select issue_reference($1,'business_plan',$1)`, [A])).rejects.toThrow(/permission denied/);
  });
  it('numbers new orders and sales in sequence', async () => {
    const po = () => one('alice', `insert into purchase_orders(business_id,supplier_id) values ($1,$2) returning id, number`, [A, supplier]);
    const a = await po(), b = await po();
    expect([a.number, b.number]).toEqual(['ATA-PO-0100', 'ATA-PO-0101']);
    expect(await ref('alice', 'purchase_order', a.id)).toBe(a.number);
    expect((await one('alice', `insert into sales(business_id) values ($1) returning number`, [A])).number).toBe('ATA-SO-0100');
  });
  it('numbers saved copies and keeps them fixed', async () => {
    const save = () => one('des', `insert into documents(business_id,title,kind,content) values ($1,'t','product_brief','{"reference":"ATA-PB-0100"}') returning id, version`, [A]);
    const one_ = await save(), two = await save();
    expect([one_.version, two.version]).toEqual([1, 2]);
    expect((await one('des', `update documents set version=9 where id=$1 returning version`, [two.id])).version).toBe(2);
  });
  it('keeps each version in the unit it was created with', async () => {
    await q('alice', `update businesses set measurement_unit='in' where id=$1`, [A]);
    const p = (await one('des', `insert into products(business_id,name,sku) values ($1,'Inch','IN') returning id`, [A])).id;
    expect((await one('des', `insert into product_versions(business_id,product_id,version_no) values ($1,$2,1) returning measurement_unit`, [A, p])).measurement_unit).toBe('in');
    expect((await one('des', 'select measurement_unit from product_versions where id=$1', [v1])).measurement_unit).toBe('cm');
  });
  it('lets only administrators change settings and the logo, and finance the pricing defaults', async () => {
    expect(await q('des', `update businesses set document_footer='x' where id=$1 returning id`, [A])).toHaveLength(0);
    await expect(q('alice', `update businesses set logo_path=$2 where id=$1`, [A, `${B}/brand/x.png`])).rejects.toThrow(/logo_check/);
    const put = (who: string) => q(who, `insert into storage.objects(bucket_id,name) values ('business-files',$1)`, [`${A}/brand/${who}.png`]);
    await expect(put('des')).rejects.toThrow(/row-level security/);
    await put('admin');
    expect(await q('des', `update storage.objects set name=name where name like '%/brand/%' returning id`)).toHaveLength(0);
    await expect(q('des', `insert into pricing_defaults(business_id) values ($1)`, [A])).rejects.toThrow(/row-level security/);
    await q('fin', `insert into pricing_defaults(business_id,overhead_per_unit) values ($1,35)`, [A]);
    expect(await q('sales', 'select * from pricing_defaults')).toHaveLength(0);
    expect(await q('des', 'select * from pricing_defaults')).toHaveLength(1);
  });
});
