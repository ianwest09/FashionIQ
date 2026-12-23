-- FASHION IQ v2: multi-tenant schema, RLS, integrity and approval rules.
-- Money is NUMERIC with ISO currency codes. Every tenant row carries business_id and
-- every cross-table link is a composite FK so records can never cross businesses.

-- 1. Preserve the earlier prototype schema (non-destructive, reversible) ------------
do $$
declare r record;
begin
  if to_regclass('public.business_memberships') is not null then
    create schema if not exists legacy_v1;
    if to_regclass('public.public_passports') is not null then
      alter view public.public_passports set schema legacy_v1;
    end if;
    for r in select tablename from pg_tables where schemaname='public' and tablename in
      ('activity_log','ai_recommendations','bom_lines','business_memberships','businesses','cost_sheets',
       'customers','passports','product_versions','production_orders','products','sales') loop
      execute format('alter table public.%I set schema legacy_v1', r.tablename);
    end loop;
    for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname in ('is_member','has_role','protect_approved_cost_sheet','protect_approved_version','require_approved_version') loop
      execute format('alter function %s set schema legacy_v1', r.sig);
    end loop;
    for r in select t.typname from pg_type t join pg_namespace n on n.oid=t.typnamespace
      where n.nspname='public' and t.typtype='e' loop
      execute format('alter type public.%I set schema legacy_v1', r.typname);
    end loop;
    revoke all on schema legacy_v1 from public, anon, authenticated;
  end if;
end $$;

create schema if not exists private;
grant usage on schema private to authenticated;

create type public.member_role as enum
  ('owner','administrator','designer','technical_designer','production_manager','finance_manager','sales_manager','viewer');

-- 2. Identity and tenancy ------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  legal_name text, country text default 'South Africa',
  currency char(3) not null default 'ZAR',
  vat_registered boolean not null default false,
  vat_rate numeric(6,3) not null default 15 check (vat_rate >= 0),
  stage text, business_model text, description text, problem_solved text, target_market text,
  revenue_model text, email text, phone text, address text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, user_id)
);
create index on public.memberships(user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  email text not null check (email = lower(email)),
  role public.member_role not null check (role <> 'owner'),
  status text not null default 'pending' check (status in ('pending','accepted','revoked')),
  expires_at timestamptz not null default now() + interval '14 days',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Tenant tables. Common columns are added in section 4. ---------------------------
create table public.brands (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  name text not null, mission text, vision text, brand_values text, positioning text,
  target_customer text, differentiation text, tone_of_voice text, visual_identity text, story text,
  unique (business_id, id));

create table public.customer_personas (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  name text not null, demographics text, lifestyle text, geography text, needs text,
  buying_behaviour text, price_min numeric(14,2), price_max numeric(14,2), currency char(3) not null default 'ZAR',
  evidence text not null default 'assumption' check (evidence in ('verified','user_info','research','assumption','estimate')),
  unique (business_id, id));

create table public.research_notes (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  title text not null, topic text not null default 'market', finding text not null,
  source_name text, source_url text, observed_on date,
  evidence text not null default 'research' check (evidence in ('verified','user_info','research','assumption','estimate')),
  unique (business_id, id));

create table public.strategy_items (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  quadrant text not null check (quadrant in ('strength','weakness','opportunity','threat','goal')),
  statement text not null,
  evidence text not null default 'assumption' check (evidence in ('verified','user_info','research','assumption','estimate')),
  unique (business_id, id));

create table public.financial_entries (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  kind text not null check (kind in ('startup_cost','monthly_fixed_cost','monthly_revenue_forecast','cash_on_hand','funding','expense')),
  description text not null, amount numeric(14,2) not null check (amount >= 0), currency char(3) not null default 'ZAR',
  basis text not null default 'estimated' check (basis in ('estimated','quoted','confirmed','actual')),
  entry_date date not null default current_date,
  unique (business_id, id));

create table public.collections (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  name text not null, season text, objective text, target_customer text,
  price_min numeric(14,2), price_max numeric(14,2), currency char(3) not null default 'ZAR',
  palette text, key_shapes text, design_deadline date, production_deadline date, launch_date date,
  status text not null default 'concept' check (status in ('concept','development','sampling','production','launched','archived')),
  unique (business_id, id));

create table public.suppliers (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  name text not null, kind text not null default 'supplier' check (kind in ('supplier','manufacturer')),
  contact_person text, email text, phone text, location text, services text,
  moq integer check (moq >= 0), lead_time_days integer check (lead_time_days >= 0),
  rating integer check (rating between 1 and 5),
  verification text not null default 'unverified' check (verification in ('unverified','verified')),
  verification_note text, notes text,
  unique (business_id, id));

create table public.materials (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  name text not null, category text not null default 'fabric' check (category in ('fabric','trim','label','packaging','other')),
  composition text, weight_gsm numeric(8,2), width_cm numeric(8,2), colour text, care text,
  supplier_id uuid, unit text not null default 'm',
  unit_price numeric(14,4) check (unit_price >= 0), currency char(3) not null default 'ZAR',
  price_basis text not null default 'estimated' check (price_basis in ('estimated','quoted','confirmed','actual')),
  unique (business_id, id),
  foreign key (business_id, supplier_id) references public.suppliers(business_id, id));

create table public.products (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  collection_id uuid, name text not null, sku text not null, category text,
  collection_role text check (collection_role in ('signature','profit_generator','transaction_builder','image_enhancer')),
  concept text, description text, target_retail_price numeric(14,2), currency char(3) not null default 'ZAR',
  status text not null default 'concept' check (status in ('concept','development','sampling','ready','in_production','active','discontinued')),
  image_path text, clo3d_reference text,
  unique (business_id, id), unique (business_id, sku),
  foreign key (business_id, collection_id) references public.collections(business_id, id));

create table public.product_versions (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  product_id uuid not null, version_no integer not null,
  status text not null default 'draft' check (status in ('draft','in_review','approved','rejected','superseded')),
  design_spec text, construction_spec text, material_spec text, technical_spec text,
  care_instructions text, notes text, base_size text, size_range text,
  approved_by uuid, approved_at timestamptz, approval_note text,
  unique (business_id, id), unique (business_id, product_id, id), unique (product_id, version_no),
  foreign key (business_id, product_id) references public.products(business_id, id));

create table public.bom_lines (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  version_id uuid not null, material_id uuid, component text not null,
  category text not null default 'fabric' check (category in ('fabric','trim','label','packaging','other')),
  consumption numeric(12,4) not null check (consumption >= 0), unit text not null default 'm',
  wastage_pct numeric(6,3) not null default 0 check (wastage_pct >= 0 and wastage_pct <= 100),
  unit_price numeric(14,4) not null default 0 check (unit_price >= 0), currency char(3) not null default 'ZAR',
  price_basis text not null default 'estimated' check (price_basis in ('estimated','quoted','confirmed','actual')),
  unique (business_id, id),
  foreign key (business_id, version_id) references public.product_versions(business_id, id) on delete cascade,
  foreign key (business_id, material_id) references public.materials(business_id, id));

create table public.operations (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  version_id uuid not null, seq integer not null default 10, name text not null,
  seam_type text, stitch_type text, stitches_per_inch numeric(5,1),
  minutes numeric(10,3) not null default 0 check (minutes >= 0),
  rate_per_minute numeric(14,4) not null default 0 check (rate_per_minute >= 0),
  unique (business_id, id),
  foreign key (business_id, version_id) references public.product_versions(business_id, id) on delete cascade);

create table public.measurement_points (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  version_id uuid not null, code text not null, name text not null, how_to_measure text,
  tolerance numeric(6,2) not null default 0.5 check (tolerance >= 0),
  base_value numeric(8,2) not null check (base_value >= 0),
  grade_step numeric(6,2) not null default 0,
  unique (business_id, id), unique (version_id, code),
  foreign key (business_id, version_id) references public.product_versions(business_id, id) on delete cascade);

create table public.samples (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  product_id uuid not null, version_id uuid not null,
  sample_type text not null check (sample_type in ('prototype','fit','size_set','pre_production','salesman')),
  status text not null default 'requested' check (status in ('requested','received','fitted','approved','rejected')),
  requested_on date default current_date, due_on date, fit_notes text, corrections text,
  unique (business_id, id),
  foreign key (business_id, product_id, version_id) references public.product_versions(business_id, product_id, id));

create table public.assessments (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  kind text not null check (kind in ('reality_check','development_validation','failure_analysis','production_risk')),
  subject_id uuid, title text not null, result jsonb not null,
  unique (business_id, id));

create table public.cost_sheets (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  product_id uuid not null, version_id uuid not null, name text not null default 'Cost sheet',
  currency char(3) not null default 'ZAR',
  status text not null default 'draft' check (status in ('draft','approved','superseded')),
  overhead_per_unit numeric(14,2) not null default 0 check (overhead_per_unit >= 0),
  other_per_unit numeric(14,2) not null default 0 check (other_per_unit >= 0),
  wholesale_markup numeric(8,4) not null default 2 check (wholesale_markup > 0),
  retail_markup numeric(8,4) not null default 2 check (retail_markup > 0),
  vat_rate numeric(6,3) not null default 0 check (vat_rate >= 0),
  materials_cost numeric(14,2) not null default 0, labour_cost numeric(14,2) not null default 0,
  total_cost numeric(14,2) not null default 0, wholesale_price numeric(14,2) not null default 0,
  retail_price numeric(14,2) not null default 0, retail_price_incl_vat numeric(14,2) not null default 0,
  retail_margin_pct numeric(8,2), wholesale_margin_pct numeric(8,2),
  snapshot jsonb, approved_by uuid, approved_at timestamptz,
  unique (business_id, id),
  foreign key (business_id, product_id, version_id) references public.product_versions(business_id, product_id, id));

create table public.pricing_scenarios (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  cost_sheet_id uuid not null, name text not null, inputs jsonb not null, results jsonb not null,
  unique (business_id, id),
  foreign key (business_id, cost_sheet_id) references public.cost_sheets(business_id, id));

create table public.quotations (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  supplier_id uuid not null, product_id uuid, reference text, description text not null,
  quantity numeric(12,2) not null check (quantity > 0), unit text not null default 'unit',
  unit_price numeric(14,4) not null check (unit_price >= 0), currency char(3) not null default 'ZAR',
  lead_time_days integer, valid_until date, terms text,
  status text not null default 'received' check (status in ('requested','received','accepted','rejected')),
  unique (business_id, id), unique (business_id, supplier_id, id),
  foreign key (business_id, supplier_id) references public.suppliers(business_id, id),
  foreign key (business_id, product_id) references public.products(business_id, id));

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  number text not null default 'PO-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
  supplier_id uuid not null, quotation_id uuid, currency char(3) not null default 'ZAR',
  status text not null default 'draft' check (status in ('draft','pending_approval','approved','issued','received','cancelled')),
  expected_on date, terms text, notes text, total numeric(14,2) not null default 0,
  approved_by uuid, approved_at timestamptz,
  unique (business_id, id), unique (business_id, number),
  foreign key (business_id, supplier_id) references public.suppliers(business_id, id),
  foreign key (business_id, supplier_id, quotation_id) references public.quotations(business_id, supplier_id, id));

create table public.po_lines (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  po_id uuid not null, material_id uuid, description text not null,
  quantity numeric(12,4) not null check (quantity > 0), unit text not null default 'unit',
  unit_price numeric(14,4) not null check (unit_price >= 0),
  line_total numeric(14,2) generated always as (round(quantity * unit_price, 2)) stored,
  unique (business_id, id),
  foreign key (business_id, po_id) references public.purchase_orders(business_id, id) on delete cascade,
  foreign key (business_id, material_id) references public.materials(business_id, id));

create table public.production_orders (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  number text not null default 'PR-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
  product_id uuid not null, version_id uuid not null, manufacturer_id uuid,
  quantity integer not null check (quantity > 0),
  status text not null default 'planned' check (status in ('planned','pending_approval','approved','in_progress','completed','cancelled')),
  stage text not null default 'preparation' check (stage in ('preparation','materials','pre_production_sample','cutting','sewing','finishing','quality_control','packing','shipped')),
  start_date date, due_date date, materials_confirmed boolean not null default false, notes text,
  approved_by uuid, approved_at timestamptz,
  unique (business_id, id), unique (business_id, number),
  foreign key (business_id, product_id, version_id) references public.product_versions(business_id, product_id, id),
  foreign key (business_id, manufacturer_id) references public.suppliers(business_id, id));

create table public.production_events (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  order_id uuid not null, stage text not null, note text, units_done integer check (units_done >= 0),
  occurred_on date not null default current_date,
  unique (business_id, id),
  foreign key (business_id, order_id) references public.production_orders(business_id, id) on delete cascade);

create table public.inspections (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  order_id uuid not null, inspection_type text not null default 'final' check (inspection_type in ('pre_production','inline','final')),
  inspected_on date not null default current_date,
  inspected_qty integer not null check (inspected_qty >= 0), passed_qty integer not null check (passed_qty >= 0),
  result text not null default 'pending' check (result in ('pending','pass','conditional','fail')),
  notes text, check (passed_qty <= inspected_qty),
  unique (business_id, id), unique (business_id, order_id, id),
  foreign key (business_id, order_id) references public.production_orders(business_id, id));

create table public.defects (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  order_id uuid not null, inspection_id uuid not null,
  category text not null check (category in ('measurement','colour','fabric','seams_stitching','appearance','fit','odour','safety','labelling_packaging','pattern_matching','other')),
  severity text not null default 'minor' check (severity in ('minor','major','critical')),
  quantity integer not null default 1 check (quantity > 0), description text not null,
  corrective_action text, action_status text not null default 'open' check (action_status in ('open','in_progress','closed')), action_due date,
  unique (business_id, id),
  foreign key (business_id, order_id, inspection_id) references public.inspections(business_id, order_id, id));

create table public.customers (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  name text not null, kind text not null default 'retail' check (kind in ('retail','wholesale')),
  email text, phone text, city text, marketing_consent boolean not null default false, notes text,
  unique (business_id, id));

create table public.sales (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  number text not null default 'SO-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
  customer_id uuid, channel text, sale_date date not null default current_date, due_date date,
  currency char(3) not null default 'ZAR',
  status text not null default 'draft' check (status in ('draft','confirmed','fulfilled','cancelled')),
  total numeric(14,2) not null default 0, notes text,
  unique (business_id, id), unique (business_id, number),
  foreign key (business_id, customer_id) references public.customers(business_id, id));

create table public.sale_items (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  sale_id uuid not null, product_id uuid not null, size text, colour text,
  quantity integer not null check (quantity > 0), unit_price numeric(14,2) not null check (unit_price >= 0),
  line_total numeric(14,2) generated always as (round(quantity * unit_price, 2)) stored,
  unique (business_id, id),
  foreign key (business_id, sale_id) references public.sales(business_id, id) on delete cascade,
  foreign key (business_id, product_id) references public.products(business_id, id));

create table public.payments (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  sale_id uuid not null, amount numeric(14,2) not null check (amount <> 0), currency char(3) not null default 'ZAR',
  method text, paid_on date not null default current_date, reference text,
  unique (business_id, id),
  foreign key (business_id, sale_id) references public.sales(business_id, id));

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  product_id uuid not null, size text not null default '', colour text not null default '', location text not null default 'Studio',
  reorder_level integer not null default 0,
  unique (business_id, id), unique (business_id, product_id, size, colour, location),
  foreign key (business_id, product_id) references public.products(business_id, id));

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  item_id uuid not null, kind text not null check (kind in ('production_in','purchase_in','sale_out','return_in','adjustment','damaged_out')),
  quantity integer not null check (quantity <> 0), note text,
  unique (business_id, id),
  foreign key (business_id, item_id) references public.inventory_items(business_id, id));

create table public.feedback (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  product_id uuid not null, customer_id uuid,
  kind text not null check (kind in ('return','complaint','fit','quality','compliment','suggestion')),
  reason text, rating integer check (rating between 1 and 5), detail text not null, received_on date not null default current_date,
  unique (business_id, id),
  foreign key (business_id, product_id) references public.products(business_id, id),
  foreign key (business_id, customer_id) references public.customers(business_id, id));

create table public.campaigns (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  name text not null, channel text, objective text, message text, collection_id uuid,
  budget numeric(14,2), spend numeric(14,2), currency char(3) not null default 'ZAR',
  starts_on date, ends_on date, status text not null default 'planned' check (status in ('planned','active','finished','cancelled')),
  results text,
  unique (business_id, id),
  foreign key (business_id, collection_id) references public.collections(business_id, id));

create table public.passports (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  product_id uuid not null, version_id uuid not null,
  code text not null unique default replace(gen_random_uuid()::text,'-',''),
  status text not null default 'draft' check (status in ('draft','published','withdrawn')),
  public_fields jsonb not null default '{}'::jsonb, internal_notes text,
  approved_by uuid, approved_at timestamptz,
  unique (business_id, id),
  foreign key (business_id, product_id, version_id) references public.product_versions(business_id, product_id, id));

create table public.documents (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  title text not null, kind text not null, content jsonb, file_path text,
  unique (business_id, id),
  check (file_path is null or file_path like business_id::text || '/%'));

create table public.tasks (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  title text not null, detail text, due_date date,
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  status text not null default 'open' check (status in ('open','done')),
  assignee_id uuid references public.profiles(id),
  unique (business_id, id));

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  mode text not null, title text not null,
  unique (business_id, id));

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  conversation_id uuid not null, role text not null check (role in ('user','assistant')),
  content text not null, provider text,
  unique (business_id, id),
  foreign key (business_id, conversation_id) references public.ai_conversations(business_id, id) on delete cascade);

create table public.approval_requests (
  id uuid primary key default gen_random_uuid(), business_id uuid not null,
  title text not null, recommendation text not null, source text not null default 'person',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid, decided_at timestamptz, decision_note text,
  unique (business_id, id));

create table public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  lesson_slug text not null, completed boolean not null default false, exercise_notes text,
  updated_at timestamptz not null default now(),
  unique (user_id, lesson_slug));

create table public.audit_logs (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid, action text not null, entity text not null, entity_id uuid,
  old_row jsonb, new_row jsonb, created_at timestamptz not null default now());
create index on public.audit_logs(business_id, created_at desc);

-- 4. Common columns and tenant indexes -----------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['brands','customer_personas','research_notes','strategy_items','financial_entries','collections',
    'suppliers','materials','products','product_versions','bom_lines','operations','measurement_points','samples','assessments',
    'cost_sheets','pricing_scenarios','quotations','purchase_orders','po_lines','production_orders','production_events',
    'inspections','defects','customers','sales','sale_items','payments','inventory_items','inventory_movements','feedback',
    'campaigns','passports','documents','tasks','ai_conversations','ai_messages','approval_requests'] loop
    execute format('alter table public.%I
      add column created_by uuid default auth.uid() references auth.users(id),
      add column created_at timestamptz not null default now(),
      add column updated_at timestamptz not null default now(),
      add column deleted_at timestamptz,
      add foreign key (business_id) references public.businesses(id) on delete cascade', t);
    execute format('create index on public.%I (business_id, created_at desc)', t);
  end loop;
end $$;

-- Foreign-key lookup indexes
create index on public.product_versions (business_id, product_id);
create index on public.bom_lines (business_id, version_id);
create index on public.operations (business_id, version_id);
create index on public.measurement_points (business_id, version_id);
create index on public.cost_sheets (business_id, product_id);
create index on public.po_lines (business_id, po_id);
create index on public.production_orders (business_id, product_id);
create index on public.inspections (business_id, order_id);
create index on public.defects (business_id, order_id);
create index on public.sales (business_id, customer_id);
create index on public.sale_items (business_id, sale_id);
create index on public.sale_items (business_id, product_id);
create index on public.payments (business_id, sale_id);
create index on public.inventory_movements (business_id, item_id);
create index on public.feedback (business_id, product_id);

-- 5. Permission helpers. Roles come only from public.memberships, never user metadata --
create function private.role_in(b uuid) returns public.member_role
language sql stable security definer set search_path = '' as
$$ select role from public.memberships where business_id = b and user_id = auth.uid() $$;

create function private.is_member(b uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.memberships where business_id = b and user_id = auth.uid()) $$;

create function private.allowed(b uuid, area text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select case area
    when 'admin'      then role in ('owner','administrator')
    when 'design'     then role in ('owner','administrator','designer','technical_designer')
    when 'production' then role in ('owner','administrator','production_manager')
    when 'sourcing'   then role in ('owner','administrator','production_manager','finance_manager','designer','technical_designer')
    when 'quality'    then role in ('owner','administrator','production_manager','technical_designer')
    when 'finance'    then role in ('owner','administrator','finance_manager')
    when 'costing'    then role in ('owner','administrator','finance_manager','designer','technical_designer','production_manager')
    when 'sales'      then role in ('owner','administrator','sales_manager')
    when 'money_read' then role in ('owner','administrator','finance_manager','sales_manager')
    when 'work'       then role <> 'viewer'
    when 'read'       then true
    else false end
  from public.memberships where business_id = b and user_id = auth.uid()), false)
$$;

-- 6. RLS: separate SELECT / INSERT / UPDATE / DELETE policy per table ------------------
do $$
declare r record;
begin
  for r in select * from (values
    -- table, read area, write area, delete area
    ('brands','read','design','admin'), ('customer_personas','read','work','admin'),
    ('research_notes','read','work','admin'), ('strategy_items','read','work','admin'),
    ('financial_entries','money_read','finance','admin'), ('collections','read','design','admin'),
    ('suppliers','read','sourcing','admin'), ('materials','read','sourcing','admin'),
    ('products','read','design','admin'), ('product_versions','read','design','admin'),
    ('bom_lines','read','costing','costing'), ('operations','read','costing','costing'),
    ('measurement_points','read','design','design'), ('samples','read','design','admin'),
    ('assessments','read','work','admin'), ('cost_sheets','costing','costing','admin'),
    ('pricing_scenarios','costing','costing','admin'), ('quotations','costing','sourcing','admin'),
    ('purchase_orders','costing','sourcing','admin'), ('po_lines','costing','sourcing','sourcing'),
    ('production_orders','read','production','admin'), ('production_events','read','production','admin'),
    ('inspections','read','quality','admin'), ('defects','read','quality','admin'),
    ('customers','money_read','sales','admin'), ('sales','money_read','sales','admin'),
    ('sale_items','money_read','sales','sales'), ('payments','money_read','money_read','admin'),
    ('inventory_items','read','work','admin'), ('inventory_movements','read','work','admin'),
    ('feedback','read','work','admin'), ('campaigns','read','sales','admin'),
    ('passports','read','design','admin'), ('documents','read','work','admin'),
    ('tasks','read','work','admin'), ('ai_conversations','read','work','admin'),
    ('ai_messages','read','work','admin'), ('approval_requests','read','work','admin')
  ) as m(t, rd, wr, del) loop
    execute format('alter table public.%I enable row level security', r.t);
    execute format('create policy %I on public.%I for select to authenticated using (private.allowed(business_id, %L))', r.t||'_select', r.t, r.rd);
    execute format('create policy %I on public.%I for insert to authenticated with check (private.allowed(business_id, %L))', r.t||'_insert', r.t, r.wr);
    execute format('create policy %I on public.%I for update to authenticated using (private.allowed(business_id, %L)) with check (private.allowed(business_id, %L))', r.t||'_update', r.t, r.wr, r.wr);
    execute format('create policy %I on public.%I for delete to authenticated using (private.allowed(business_id, %L))', r.t||'_delete', r.t, r.del);
  end loop;
end $$;

-- AI conversations are private to their author (admins included only for their own)
drop policy ai_conversations_select on public.ai_conversations;
create policy ai_conversations_select on public.ai_conversations for select to authenticated using (private.is_member(business_id) and created_by = auth.uid());
drop policy ai_messages_select on public.ai_messages;
create policy ai_messages_select on public.ai_messages for select to authenticated using (private.is_member(business_id) and created_by = auth.uid());

-- Saved snapshots and reports can contain confidential figures: apply the source data's read rule
drop policy documents_select on public.documents;
create policy documents_select on public.documents for select to authenticated using (
  private.is_member(business_id) and (created_by = auth.uid()
    or (kind in ('cost_sheet','pricing_report','quotation','supplier_comparison','purchase_order') and private.allowed(business_id,'costing'))
    or (kind in ('business_plan','report') and private.allowed(business_id,'money_read'))
    or kind in ('product_brief','tech_pack','measurement_chart','production_sheet','qc_report','passport')));
drop policy assessments_select on public.assessments;
create policy assessments_select on public.assessments for select to authenticated using (
  private.is_member(business_id) and (created_by = auth.uid() or private.allowed(business_id,'money_read')
    or kind in ('development_validation','production_risk')));
drop policy approval_requests_select on public.approval_requests;
create policy approval_requests_select on public.approval_requests for select to authenticated using (
  private.is_member(business_id) and (created_by = auth.uid() or private.allowed(business_id,'admin')));

alter table public.profiles enable row level security;
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or exists (select 1 from public.memberships m where m.user_id = profiles.id and private.is_member(m.business_id)));
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

alter table public.businesses enable row level security;
create policy businesses_select on public.businesses for select to authenticated using (private.is_member(id));
create policy businesses_update on public.businesses for update to authenticated using (private.allowed(id,'admin')) with check (private.allowed(id,'admin'));
-- businesses are created through create_business() and are not deletable from the client

alter table public.memberships enable row level security;
create policy memberships_select on public.memberships for select to authenticated using (private.is_member(business_id));
create policy memberships_insert on public.memberships for insert to authenticated with check (private.role_in(business_id) = 'owner');
create policy memberships_update on public.memberships for update to authenticated
  using (private.role_in(business_id) = 'owner' or (private.role_in(business_id) = 'administrator' and role not in ('owner','administrator')))
  with check (private.role_in(business_id) = 'owner' or (private.role_in(business_id) = 'administrator' and role not in ('owner','administrator')));
create policy memberships_delete on public.memberships for delete to authenticated
  using (user_id = auth.uid() or private.role_in(business_id) = 'owner' or (private.role_in(business_id) = 'administrator' and role not in ('owner','administrator')));

alter table public.invitations enable row level security;
create policy invitations_select on public.invitations for select to authenticated using (private.allowed(business_id,'admin'));
create policy invitations_insert on public.invitations for insert to authenticated with check (
  private.role_in(business_id) = 'owner' or (private.role_in(business_id) = 'administrator' and role <> 'administrator'));
create policy invitations_update on public.invitations for update to authenticated using (private.allowed(business_id,'admin'))
  with check (private.role_in(business_id) = 'owner' or (private.role_in(business_id) = 'administrator' and role <> 'administrator'));
create policy invitations_delete on public.invitations for delete to authenticated using (private.allowed(business_id,'admin'));

alter table public.lesson_progress enable row level security;
create policy lesson_progress_select on public.lesson_progress for select to authenticated using (user_id = auth.uid());
create policy lesson_progress_insert on public.lesson_progress for insert to authenticated with check (user_id = auth.uid());
create policy lesson_progress_update on public.lesson_progress for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy lesson_progress_delete on public.lesson_progress for delete to authenticated using (user_id = auth.uid());

alter table public.audit_logs enable row level security;
create policy audit_logs_select on public.audit_logs for select to authenticated using (private.allowed(business_id,'admin'));

-- 7. Integrity triggers ----------------------------------------------------------------
create function private.stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.created_by := auth.uid(); end if;
    new.created_at := now();
  else
    if new.business_id is distinct from old.business_id then raise exception 'A record cannot be moved between businesses.'; end if;
    new.created_by := old.created_by; new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;

create function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb; n jsonb; row_ jsonb;
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  row_ := coalesce(n, o);
  if exists (select 1 from public.businesses where id = (row_->>'business_id')::uuid) then
    insert into public.audit_logs(business_id, user_id, action, entity, entity_id, old_row, new_row)
    values ((row_->>'business_id')::uuid, auth.uid(), lower(tg_op), tg_table_name, (row_->>'id')::uuid, o, n);
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  for t in select c.table_name from information_schema.columns c
    join information_schema.tables tb on tb.table_schema=c.table_schema and tb.table_name=c.table_name and tb.table_type='BASE TABLE'
    where c.table_schema='public' and c.column_name='created_by' and c.table_name not in ('businesses','invitations') loop
    execute format('create trigger a_stamp before insert or update on public.%I for each row execute function private.stamp()', t);
  end loop;
  for t in select table_name from information_schema.columns where table_schema='public' and column_name='business_id'
    and table_name not in ('audit_logs','ai_messages','ai_conversations') loop
    execute format('create trigger z_audit after insert or update or delete on public.%I for each row execute function private.audit()', t);
  end loop;
end $$;

-- Approved product versions are immutable; only an owner/administrator may approve.
create function private.guard_version() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status in ('approved','superseded') and exists(select 1 from public.businesses where id=old.business_id)
      then raise exception 'Approved versions are permanent records.'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'New versions start as drafts.'; end if;
    new.approved_by := null; new.approved_at := null;
    return new;
  end if;
  if old.status in ('approved','superseded') then
    if not (old.status = 'approved' and new.status = 'superseded'
      and (to_jsonb(new) - 'status' - 'updated_at') = (to_jsonb(old) - 'status' - 'updated_at')) then
      raise exception 'Approved product versions are locked. Create a new version.';
    end if;
    return new;
  end if;
  if new.product_id <> old.product_id or new.version_no <> old.version_no then raise exception 'Version identity cannot change.'; end if;
  if new.status = 'superseded' then raise exception 'Only an approved version can be superseded.'; end if;
  if new.status = 'approved' then
    if not private.allowed(new.business_id,'admin') then raise exception 'Only an Owner or Administrator can approve a version.'; end if;
    if old.status <> 'in_review' then raise exception 'Submit the version for review before approval.'; end if;
    new.approved_by := auth.uid(); new.approved_at := now();
  else
    new.approved_by := null; new.approved_at := null;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update or delete on public.product_versions for each row execute function private.guard_version();

-- Approving a new version supersedes the previously approved one
create function private.supersede_versions() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'approved' and old.status <> 'approved' then
    update public.product_versions set status = 'superseded'
      where product_id = new.product_id and id <> new.id and status = 'approved';
  end if;
  return null;
end $$;
create trigger c_supersede after update on public.product_versions for each row execute function private.supersede_versions();

-- Specification children of a submitted/approved version cannot change
create function private.guard_version_child() returns trigger language plpgsql set search_path = '' as $$
declare v uuid; s text;
begin
  if tg_op = 'UPDATE' and new.version_id <> old.version_id then raise exception 'Specification lines cannot move between versions.'; end if;
  v := case when tg_op = 'DELETE' then old.version_id else new.version_id end;
  select status into s from public.product_versions where id = v;
  if s is not null and s not in ('draft','rejected') then
    raise exception 'This version is % and its specifications are locked. Create a new version.', replace(s,'_',' ');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger b_guard before insert or update or delete on public.bom_lines for each row execute function private.guard_version_child();
create trigger b_guard before insert or update or delete on public.operations for each row execute function private.guard_version_child();
create trigger b_guard before insert or update or delete on public.measurement_points for each row execute function private.guard_version_child();

-- Deterministic costing. Line currency must match the sheet: no silent conversion.
create function private.cost_sheet_calc() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' and exists(select 1 from public.businesses where id=old.business_id)
      then raise exception 'Approved cost sheets are permanent records.'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.status <> 'draft' then
    if not (old.status = 'approved' and new.status = 'superseded'
      and (to_jsonb(new) - 'status' - 'updated_at') = (to_jsonb(old) - 'status' - 'updated_at')) then
      raise exception 'Approved cost sheets are locked. Create a new cost sheet.';
    end if;
    return new;
  end if;
  if exists (select 1 from public.bom_lines where version_id = new.version_id and deleted_at is null and currency <> new.currency) then
    raise exception 'A material line uses a different currency from this cost sheet (%). Convert it explicitly first.', new.currency;
  end if;
  select coalesce(round(sum(consumption * (1 + wastage_pct/100) * unit_price), 2), 0) into new.materials_cost
    from public.bom_lines where version_id = new.version_id and deleted_at is null;
  select coalesce(round(sum(minutes * rate_per_minute), 2), 0) into new.labour_cost
    from public.operations where version_id = new.version_id and deleted_at is null;
  new.total_cost := new.materials_cost + new.labour_cost + new.overhead_per_unit + new.other_per_unit;
  new.wholesale_price := round(new.total_cost * new.wholesale_markup, 2);
  new.retail_price := round(new.wholesale_price * new.retail_markup, 2);
  new.retail_price_incl_vat := round(new.retail_price * (1 + new.vat_rate/100), 2);
  new.retail_margin_pct := case when new.retail_price > 0 then round((new.retail_price - new.total_cost) * 100 / new.retail_price, 2) end;
  new.wholesale_margin_pct := case when new.wholesale_price > 0 then round((new.wholesale_price - new.total_cost) * 100 / new.wholesale_price, 2) end;
  if tg_op = 'INSERT' and new.status <> 'draft' then raise exception 'New cost sheets start as drafts.'; end if;
  if new.status = 'superseded' then raise exception 'Only an approved cost sheet can be superseded.'; end if;
  if new.status = 'approved' then
    if not private.allowed(new.business_id,'finance') then raise exception 'Only an Owner, Administrator or Finance Manager can approve costs.'; end if;
    new.approved_by := auth.uid(); new.approved_at := now();
    new.snapshot := jsonb_build_object(
      'materials', (select coalesce(jsonb_agg(to_jsonb(b) order by b.created_at), '[]') from public.bom_lines b where b.version_id = new.version_id and b.deleted_at is null),
      'operations', (select coalesce(jsonb_agg(to_jsonb(o) order by o.seq), '[]') from public.operations o where o.version_id = new.version_id and o.deleted_at is null));
  else
    new.approved_by := null; new.approved_at := null; new.snapshot := null;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update or delete on public.cost_sheets for each row execute function private.cost_sheet_calc();

-- Purchase orders: totals from lines; approval by finance/admin; locked after submission
create function private.guard_po() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status not in ('draft','cancelled') and exists(select 1 from public.businesses where id=old.business_id)
      then raise exception 'Only draft purchase orders can be deleted.'; end if;
    return old;
  end if;
  new.total := coalesce((select sum(line_total) from public.po_lines where po_id = new.id and deleted_at is null), 0);
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'Purchase orders start as drafts.'; end if;
    new.approved_by := null; new.approved_at := null; return new;
  end if;
  if old.status <> 'draft' and (new.supplier_id, new.quotation_id, new.currency, new.total, new.number)
     is distinct from (old.supplier_id, old.quotation_id, old.currency, old.total, old.number) then
    raise exception 'This purchase order is locked. Cancel it and raise a new one.';
  end if;
  if new.status <> old.status then
    if not ((old.status='draft' and new.status in ('pending_approval','cancelled'))
      or (old.status='pending_approval' and new.status in ('approved','draft','cancelled'))
      or (old.status='approved' and new.status in ('issued','cancelled'))
      or (old.status='issued' and new.status in ('received','cancelled'))) then
      raise exception 'A purchase order cannot go from % to %.', old.status, new.status;
    end if;
    if new.status in ('approved','issued') and not private.allowed(new.business_id,'finance') then
      raise exception 'Only an Owner, Administrator or Finance Manager can approve or issue purchase orders.';
    end if;
  end if;
  if new.status = 'approved' and old.status <> 'approved' then
    if new.total <= 0 then raise exception 'Add at least one priced line before approval.'; end if;
    new.approved_by := auth.uid(); new.approved_at := now();
  elsif new.status in ('issued','received','cancelled') then
    new.approved_by := old.approved_by; new.approved_at := old.approved_at;
  else new.approved_by := null; new.approved_at := null;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update or delete on public.purchase_orders for each row execute function private.guard_po();

create function private.guard_po_line() returns trigger language plpgsql set search_path = '' as $$
declare s text; p uuid;
begin
  p := case when tg_op='DELETE' then old.po_id else new.po_id end;
  if tg_op='UPDATE' and new.po_id <> old.po_id then raise exception 'Lines cannot move between orders.'; end if;
  select status into s from public.purchase_orders where id = p;
  if s is not null and s <> 'draft' then raise exception 'Lines can only change while the purchase order is a draft.'; end if;
  return case when tg_op='DELETE' then old else new end;
end $$;
create trigger b_guard before insert or update or delete on public.po_lines for each row execute function private.guard_po_line();

create function private.touch_po() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.purchase_orders set updated_at = now() where id = coalesce(new.po_id, old.po_id) and status='draft';
  return null;
end $$;
create trigger c_total after insert or update or delete on public.po_lines for each row execute function private.touch_po();

-- Production orders must reference an approved version and need approval to commit
create function private.guard_production() returns trigger language plpgsql set search_path = '' as $$
declare s text;
begin
  if tg_op = 'DELETE' then
    if old.status not in ('planned','cancelled') and exists(select 1 from public.businesses where id=old.business_id)
      then raise exception 'Only planned or cancelled production orders can be deleted.'; end if;
    return old;
  end if;
  select status into s from public.product_versions where id = new.version_id;
  if tg_op = 'INSERT' then
    if s is distinct from 'approved' then raise exception 'Production orders must reference an approved product version.'; end if;
    if new.status <> 'planned' then raise exception 'Production orders start as planned.'; end if;
    new.approved_by := null; new.approved_at := null; return new;
  end if;
  if old.status not in ('planned','pending_approval') and (new.version_id, new.product_id, new.quantity, new.manufacturer_id)
      is distinct from (old.version_id, old.product_id, old.quantity, old.manufacturer_id) then
    raise exception 'Committed production details are locked.';
  end if;
  if new.version_id <> old.version_id and s is distinct from 'approved' then raise exception 'Production orders must reference an approved product version.'; end if;
  if new.status <> old.status then
    if not ((old.status='planned' and new.status in ('pending_approval','cancelled'))
      or (old.status='pending_approval' and new.status in ('approved','planned','cancelled'))
      or (old.status='approved' and new.status in ('in_progress','cancelled'))
      or (old.status='in_progress' and new.status in ('completed','cancelled'))) then
      raise exception 'A production order cannot go from % to %.', old.status, new.status;
    end if;
    if new.status = 'approved' and not private.allowed(new.business_id,'admin') then
      raise exception 'Only an Owner or Administrator can approve production.';
    end if;
  end if;
  if new.status = 'approved' and old.status <> 'approved' then new.approved_by := auth.uid(); new.approved_at := now();
  elsif new.status in ('in_progress','completed','cancelled','approved') then new.approved_by := old.approved_by; new.approved_at := old.approved_at;
  else new.approved_by := null; new.approved_at := null;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update or delete on public.production_orders for each row execute function private.guard_production();

-- Sales: totals from items, confirmed sales are locked
create function private.guard_sale() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' and exists(select 1 from public.businesses where id=old.business_id)
      then raise exception 'Only draft sales can be deleted.'; end if;
    return old;
  end if;
  new.total := coalesce((select sum(line_total) from public.sale_items where sale_id = new.id and deleted_at is null), 0);
  if tg_op = 'UPDATE' and old.status <> 'draft' then
    if (new.total, new.currency, new.customer_id, new.sale_date) is distinct from (old.total, old.currency, old.customer_id, old.sale_date)
      or new.status = 'draft' or new.deleted_at is not null then
      raise exception 'Confirmed sales are historical records and cannot be rewritten.';
    end if;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update or delete on public.sales for each row execute function private.guard_sale();

create function private.guard_sale_item() returns trigger language plpgsql set search_path = '' as $$
declare s text;
begin
  if tg_op='UPDATE' and new.sale_id <> old.sale_id then raise exception 'Items cannot move between sales.'; end if;
  select status into s from public.sales where id = case when tg_op='DELETE' then old.sale_id else new.sale_id end;
  if s is not null and s <> 'draft' then raise exception 'Items can only change while the sale is a draft.'; end if;
  return case when tg_op='DELETE' then old else new end;
end $$;
create trigger b_guard before insert or update or delete on public.sale_items for each row execute function private.guard_sale_item();

create function private.touch_sale() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.sales set updated_at = now() where id = coalesce(new.sale_id, old.sale_id) and status='draft';
  return null;
end $$;
create trigger c_total after insert or update or delete on public.sale_items for each row execute function private.touch_sale();

create function private.guard_payment() returns trigger language plpgsql set search_path = '' as $$
declare c char(3);
begin
  if tg_op <> 'INSERT' then
    if exists(select 1 from public.businesses where id=old.business_id) then
      raise exception 'Payments and stock movements are permanent. Record a correcting entry instead.';
    end if;
    return old;
  end if;
  if tg_table_name = 'payments' then
    select currency into c from public.sales where id = new.sale_id;
    if c is distinct from new.currency then raise exception 'Payment currency must match the sale (%).', c; end if;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update or delete on public.payments for each row execute function private.guard_payment();
create trigger b_guard before insert or update or delete on public.inventory_movements for each row execute function private.guard_payment();

-- Publishing a passport makes information public, so it needs admin approval
create function private.guard_passport() returns trigger language plpgsql set search_path = '' as $$
declare s text;
begin
  if tg_op = 'UPDATE' and old.status='published' and new.status='published'
     and (new.public_fields, new.version_id) is distinct from (old.public_fields, old.version_id) then
    if not private.allowed(new.business_id,'admin') then raise exception 'Only an Owner or Administrator can change published information.'; end if;
    new.approved_by := auth.uid(); new.approved_at := now();
  end if;
  if new.status = 'published' and (tg_op='INSERT' or old.status <> 'published') then
    if not private.allowed(new.business_id,'admin') then raise exception 'Only an Owner or Administrator can publish a passport.'; end if;
    select status into s from public.product_versions where id = new.version_id;
    if s not in ('approved','superseded') then raise exception 'Publish passports for approved versions only.'; end if;
    new.approved_by := auth.uid(); new.approved_at := now();
  elsif tg_op='UPDATE' and old.status='published' and new.status<>'published' and not private.allowed(new.business_id,'admin') then
    raise exception 'Only an Owner or Administrator can withdraw a passport.';
  elsif tg_op='INSERT' then new.approved_by := null; new.approved_at := null;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.passports for each row execute function private.guard_passport();

create function private.guard_approval_request() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op='INSERT' then new.status := 'pending'; new.decided_by := null; new.decided_at := null; return new; end if;
  if old.status <> 'pending' then raise exception 'This decision is already recorded.'; end if;
  if new.status <> 'pending' then
    if not private.allowed(new.business_id,'admin') then raise exception 'Only an Owner or Administrator can decide.'; end if;
    new.decided_by := auth.uid(); new.decided_at := now();
  end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.approval_requests for each row execute function private.guard_approval_request();

create function private.keep_an_owner() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' and (tg_op='DELETE' or new.role <> 'owner')
     and exists(select 1 from public.businesses where id = old.business_id)
     and not exists(select 1 from public.memberships where business_id = old.business_id and role='owner' and id <> old.id) then
    raise exception 'A business must keep at least one Owner.';
  end if;
  if tg_op='UPDATE' and (new.business_id, new.user_id) is distinct from (old.business_id, old.user_id) then
    raise exception 'Only the role of a membership can change.';
  end if;
  return case when tg_op='DELETE' then old else new end;
end $$;
create trigger b_guard before update or delete on public.memberships for each row execute function private.keep_an_owner();

create function private.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name') on conflict (id) do nothing;
  return new;
end $$;
create trigger fashioniq_new_user after insert on auth.users for each row execute function private.handle_new_user();
insert into public.profiles(id, email, full_name)
  select id, email, raw_user_meta_data->>'full_name' from auth.users on conflict (id) do nothing;

-- Email on profiles mirrors auth and is not user editable
create function private.guard_profile() returns trigger language plpgsql set search_path = '' as $$
begin new.email := old.email; new.id := old.id; new.updated_at := now(); return new; end $$;
create trigger b_guard before update on public.profiles for each row execute function private.guard_profile();

-- 8. RPCs -----------------------------------------------------------------------------
create function public.create_business(p_name text, p_currency text default 'ZAR', p_country text default 'South Africa')
returns uuid language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  insert into public.businesses(name, currency, country, created_by) values (trim(p_name), upper(p_currency), p_country, auth.uid()) returning id into b;
  insert into public.memberships(business_id, user_id, role) values (b, auth.uid(), 'owner');
  return b;
end $$;

create function public.my_invitations()
returns table(id uuid, business_name text, role public.member_role, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, b.name, i.role, i.expires_at from public.invitations i join public.businesses b on b.id = i.business_id
  join auth.users u on u.id = auth.uid() and lower(u.email) = i.email and u.email_confirmed_at is not null
  where i.status = 'pending' and i.expires_at > now()
$$;

create function public.accept_invitation(p_id uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.invitations;
begin
  select inv.* into i from public.invitations inv
    join auth.users u on u.id = auth.uid() and lower(u.email) = inv.email and u.email_confirmed_at is not null
    where inv.id = p_id and inv.status='pending' and inv.expires_at > now() for update of inv;
  if i.id is null then raise exception 'Invitation not found or expired.'; end if;
  insert into public.memberships(business_id, user_id, role) values (i.business_id, auth.uid(), i.role)
    on conflict (business_id, user_id) do nothing;
  update public.invitations set status='accepted', updated_at=now() where id = i.id;
  return i.business_id;
end $$;

-- The only anonymous entry point: approved public fields of a published passport
create function public.get_public_passport(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('fields', p.public_fields, 'approved_at', p.approved_at, 'version_no', v.version_no)
  from public.passports p join public.product_versions v on v.id = p.version_id
  where p.code = p_code and p.status = 'published' and p.deleted_at is null
$$;

create view public.inventory_levels with (security_invoker = true) as
  select i.id, i.business_id, i.product_id, i.size, i.colour, i.location, i.reorder_level,
         coalesce(sum(m.quantity),0)::integer as on_hand
  from public.inventory_items i left join public.inventory_movements m on m.item_id = i.id
  where i.deleted_at is null group by i.id;

create view public.sale_balances with (security_invoker = true) as
  select s.id, s.business_id, s.number, s.customer_id, s.sale_date, s.due_date, s.currency, s.status, s.total,
         coalesce(sum(p.amount),0)::numeric(14,2) as paid, (s.total - coalesce(sum(p.amount),0))::numeric(14,2) as balance
  from public.sales s left join public.payments p on p.sale_id = s.id
  where s.deleted_at is null group by s.id;

-- 9. Grants: nothing for anon except the passport function ----------------------------
revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;
revoke insert, delete on public.businesses from authenticated;
revoke delete on public.profiles from authenticated;
revoke insert, update, delete on public.inventory_levels, public.sale_balances from authenticated;
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
grant execute on function public.create_business(text,text,text), public.my_invitations(), public.accept_invitation(uuid) to authenticated;
grant execute on function public.get_public_passport(text) to anon, authenticated;

-- 10. Private file storage: path is <business_id>/<file> ------------------------------
insert into storage.buckets (id, name, public, file_size_limit) values ('business-files','business-files', false, 10485760)
  on conflict (id) do nothing;
create function private.path_business(n text) returns uuid language sql immutable set search_path = '' as
$$ select case when split_part(n,'/',1) ~ '^[0-9a-f-]{36}$' then split_part(n,'/',1)::uuid end $$;
grant execute on function private.path_business(text) to authenticated;
create policy fiq_files_select on storage.objects for select to authenticated using (bucket_id='business-files' and private.is_member(private.path_business(name)));
create policy fiq_files_insert on storage.objects for insert to authenticated with check (bucket_id='business-files' and private.allowed(private.path_business(name),'work'));
create policy fiq_files_update on storage.objects for update to authenticated using (bucket_id='business-files' and private.allowed(private.path_business(name),'work')) with check (bucket_id='business-files' and private.allowed(private.path_business(name),'work'));
create policy fiq_files_delete on storage.objects for delete to authenticated using (bucket_id='business-files' and private.allowed(private.path_business(name),'admin'));
