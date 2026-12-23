-- SRS 1.0 alignment: missing fields, cost categories, target-margin pricing, price history,
-- supplier payments, sample-gated production release and the stricter parts of the permission matrix.
-- Additive: no column or row is removed.

-- 1. Fields --------------------------------------------------------------------------------
alter table public.businesses
  add column registration_number text, add column business_type text, add column tax_reference text, add column website text;
alter table public.brands
  add column personality text, add column colour_palette text, add column typography text, add column guidelines text;
alter table public.research_notes
  add column competitor_name text, add column product_category text,
  add column observed_price numeric(14,2) check (observed_price >= 0), add column currency char(3) not null default 'ZAR',
  add column confidence text check (confidence in ('low','medium','high'));
alter table public.collections add column code text, add column year integer check (year between 2000 and 2100);
alter table public.products add column target_customer text;
alter table public.product_versions add column colour_spec text, add column label_trim_spec text, add column packaging_spec text;
alter table public.materials
  add column code text, add column finish text, add column stretch text,
  add column moq numeric(12,2) check (moq >= 0), add column lead_time_days integer check (lead_time_days >= 0),
  add column verification text not null default 'unverified' check (verification in ('unverified','verified'));
alter table public.samples
  add column reference text, add column supplier_id uuid, add column decision_note text,
  add column decided_by uuid, add column decided_at timestamptz,
  add foreign key (business_id, supplier_id) references public.suppliers(business_id, id);
alter table public.suppliers
  add column website text, add column address text, add column country text, add column payment_terms text,
  add column currency char(3) not null default 'ZAR',
  add column status text not null default 'active' check (status in ('active','inactive','under_review'));
alter table public.quotations
  add column received_on date default current_date, add column delivery_cost numeric(14,2) check (delivery_cost >= 0);
alter table public.production_orders add column completed_on date;
alter table public.cost_sheets
  add column manufacturing_per_unit numeric(14,2) not null default 0 check (manufacturing_per_unit >= 0),
  add column packaging_per_unit numeric(14,2) not null default 0 check (packaging_per_unit >= 0),
  add column logistics_per_unit numeric(14,2) not null default 0 check (logistics_per_unit >= 0),
  add column cost_status text not null default 'estimated' check (cost_status in ('estimated','quoted','confirmed','actual')),
  add column effective_date date not null default current_date,
  add column source_note text,
  add column pricing_method text not null default 'markup' check (pricing_method in ('markup','margin')),
  add column target_wholesale_margin numeric(6,3) check (target_wholesale_margin > 0 and target_wholesale_margin < 100),
  add column target_retail_margin numeric(6,3) check (target_retail_margin > 0 and target_retail_margin < 100),
  add column discount_pct numeric(6,3) not null default 0 check (discount_pct >= 0 and discount_pct < 100),
  add column discounted_price numeric(14,2) not null default 0;

-- 2. Deterministic costing with all cost categories, markup or target margin ----------------
create or replace function private.cost_sheet_calc() returns trigger language plpgsql set search_path = '' as $$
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
  new.total_cost := new.materials_cost + new.labour_cost + new.manufacturing_per_unit + new.packaging_per_unit
    + new.logistics_per_unit + new.overhead_per_unit + new.other_per_unit;
  if new.pricing_method = 'margin' then
    if new.target_wholesale_margin is null or new.target_retail_margin is null then
      raise exception 'Enter both target margins, above 0 and below 100.';
    end if;
    new.wholesale_price := round(new.total_cost / (1 - new.target_wholesale_margin/100), 2);
    new.retail_price := round(new.total_cost / (1 - new.target_retail_margin/100), 2);
  else
    new.wholesale_price := round(new.total_cost * new.wholesale_markup, 2);
    new.retail_price := round(new.wholesale_price * new.retail_markup, 2);
  end if;
  new.retail_price_incl_vat := round(new.retail_price * (1 + new.vat_rate/100), 2);
  new.discounted_price := round(new.retail_price * (1 - new.discount_pct/100), 2);
  new.retail_margin_pct := case when new.retail_price > 0 then round((new.retail_price - new.total_cost) * 100 / new.retail_price, 2) end;
  new.wholesale_margin_pct := case when new.wholesale_price > 0 then round((new.wholesale_price - new.total_cost) * 100 / new.wholesale_price, 2) end;

  if tg_op = 'INSERT' and new.status <> 'draft' then raise exception 'New cost sheets start as drafts.'; end if;
  if new.status = 'superseded' then raise exception 'Only an approved cost sheet can be superseded.'; end if;
  if new.status = 'approved' then
    if not private.allowed(new.business_id,'finance') then raise exception 'Only an Owner, Administrator or Finance Manager can approve costs.'; end if;
    new.approved_by := auth.uid(); new.approved_at := now();
    new.snapshot := jsonb_build_object(
      'materials', (select coalesce(jsonb_agg(to_jsonb(l) order by l.component), '[]') from public.bom_lines l where l.version_id = new.version_id and l.deleted_at is null),
      'operations', (select coalesce(jsonb_agg(to_jsonb(o) order by o.seq), '[]') from public.operations o where o.version_id = new.version_id and o.deleted_at is null));
  else
    new.approved_by := null; new.approved_at := null; new.snapshot := null;
  end if;
  return new;
end $$;

-- 3. Samples record who decided; production cannot be released without one --------------------
create function private.guard_sample() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status in ('approved','rejected') and (tg_op = 'INSERT' or old.status <> new.status) then
    new.decided_by := auth.uid(); new.decided_at := now();
  elsif new.status in ('approved','rejected') then new.decided_by := old.decided_by; new.decided_at := old.decided_at;
  else new.decided_by := null; new.decided_at := null;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.samples for each row execute function private.guard_sample();

create function private.guard_release() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'approved' and old.status <> 'approved' and not exists (
    select 1 from public.samples where version_id = new.version_id and status = 'approved'
      and sample_type in ('fit','size_set','pre_production') and deleted_at is null) then
    raise exception 'Production cannot be released: approve a fit, size set or pre-production sample of this version first.';
  end if;
  if new.status = 'completed' and old.status <> 'completed' then new.completed_on := current_date;
  else new.completed_on := old.completed_on; end if;
  return new;
end $$;
create trigger c_release before update on public.production_orders for each row execute function private.guard_release();

-- A changed, already-approved purchase order is raised again as a linked revision
alter table public.purchase_orders add column revision_of uuid,
  add foreign key (business_id, revision_of) references public.purchase_orders(business_id, id);

-- 4. Material price history and supplier payments --------------------------------------------
create table public.material_prices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  material_id uuid not null, unit_price numeric(14,4) not null, currency char(3) not null, price_basis text not null,
  recorded_by uuid default auth.uid(), recorded_at timestamptz not null default now(),
  foreign key (business_id, material_id) references public.materials(business_id, id) on delete cascade);
create index on public.material_prices (business_id, material_id, recorded_at desc);
create function private.record_price() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.unit_price is not null and (tg_op = 'INSERT'
     or (new.unit_price, new.currency, new.price_basis) is distinct from (old.unit_price, old.currency, old.price_basis)) then
    insert into public.material_prices(business_id, material_id, unit_price, currency, price_basis)
    values (new.business_id, new.id, new.unit_price, new.currency, new.price_basis);
  end if;
  return null;
end $$;
create trigger c_price after insert or update on public.materials for each row execute function private.record_price();
insert into public.material_prices(business_id, material_id, unit_price, currency, price_basis, recorded_by)
  select business_id, id, unit_price, currency, price_basis, created_by from public.materials where unit_price is not null;

create table public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  po_id uuid not null, amount numeric(14,2) not null check (amount <> 0), currency char(3) not null default 'ZAR',
  paid_on date not null default current_date, method text, reference text,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  foreign key (business_id, po_id) references public.purchase_orders(business_id, id));
create index on public.supplier_payments (business_id, po_id);
create function private.guard_supplier_payment() returns trigger language plpgsql set search_path = '' as $$
declare p public.purchase_orders;
begin
  if tg_op = 'DELETE' then
    if exists(select 1 from public.businesses where id=old.business_id) then raise exception 'Payments are permanent. Record a reversing amount instead.'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then raise exception 'Payments are permanent. Record a reversing amount instead.'; end if;
  select * into p from public.purchase_orders where id = new.po_id and business_id = new.business_id;
  if p.status not in ('approved','issued','received') then raise exception 'Pay only approved purchase orders.'; end if;
  if p.currency <> new.currency then raise exception 'Payment currency must match the order (%).', p.currency; end if;
  return new;
end $$;
create trigger a_stamp before insert or update on public.supplier_payments for each row execute function private.stamp();
create trigger b_guard before insert or update or delete on public.supplier_payments for each row execute function private.guard_supplier_payment();
create trigger z_audit after insert or update or delete on public.supplier_payments for each row execute function private.audit();

-- 5. Permission matrix (SRS 2.2). Only restrictions are applied: no role gains sight of
--    money or customer records here.
create or replace function private.allowed(b uuid, area text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select case area
    when 'admin'        then role in ('owner','administrator')
    when 'brand'        then role in ('owner','administrator','designer')
    when 'design'       then role in ('owner','administrator','designer','technical_designer')
    when 'material'     then role in ('owner','administrator','designer','technical_designer','production_manager')
    when 'production'   then role in ('owner','administrator','production_manager')
    when 'quality'      then role in ('owner','administrator','production_manager','technical_designer')
    when 'finance'      then role in ('owner','administrator','finance_manager')
    when 'costing'      then role in ('owner','administrator','finance_manager','designer','technical_designer','production_manager')
    when 'sales'        then role in ('owner','administrator','sales_manager')
    when 'money_read'   then role in ('owner','administrator','finance_manager','sales_manager')
    when 'passport'     then role in ('owner','administrator','designer','technical_designer','production_manager')
    when 'quality_read' then role not in ('finance_manager','sales_manager')
    when 'work'         then role <> 'viewer'
    when 'read'         then true
    else false end
  from public.memberships where business_id = b and user_id = auth.uid()), false)
$$;

do $$
declare r record;
begin
  for r in select * from (values
    ('brands','read','brand','admin'), ('collections','read','brand','admin'),
    ('suppliers','read','production','admin'), ('materials','read','material','admin'),
    ('cost_sheets','costing','finance','admin'), ('pricing_scenarios','costing','finance','admin'),
    ('quotations','costing','production','admin'), ('purchase_orders','costing','production','admin'),
    ('po_lines','costing','production','production'),
    ('production_orders','read','production','admin'), ('production_events','read','production','admin'),
    ('inspections','quality_read','quality','admin'), ('defects','quality_read','quality','admin'),
    ('passports','read','passport','admin'),
    ('material_prices','costing',null,null), ('supplier_payments','costing','finance','admin')
  ) as m(t, rd, wr, del) loop
    execute format('alter table public.%I enable row level security', r.t);
    execute format('drop policy if exists %I on public.%I', r.t||'_select', r.t);
    execute format('drop policy if exists %I on public.%I', r.t||'_insert', r.t);
    execute format('drop policy if exists %I on public.%I', r.t||'_update', r.t);
    execute format('drop policy if exists %I on public.%I', r.t||'_delete', r.t);
    execute format('create policy %I on public.%I for select to authenticated using (private.allowed(business_id, %L))', r.t||'_select', r.t, r.rd);
    if r.wr is not null then
      execute format('create policy %I on public.%I for insert to authenticated with check (private.allowed(business_id, %L))', r.t||'_insert', r.t, r.wr);
      execute format('create policy %I on public.%I for update to authenticated using (private.allowed(business_id, %L)) with check (private.allowed(business_id, %L))', r.t||'_update', r.t, r.wr, r.wr);
      execute format('create policy %I on public.%I for delete to authenticated using (private.allowed(business_id, %L))', r.t||'_delete', r.t, r.del);
    end if;
  end loop;
end $$;

-- Finance keeps approving and issuing purchase orders, but cannot edit their content
drop policy purchase_orders_update on public.purchase_orders;
create policy purchase_orders_update on public.purchase_orders for update to authenticated
  using (private.allowed(business_id,'production') or private.allowed(business_id,'finance'))
  with check (private.allowed(business_id,'production') or private.allowed(business_id,'finance'));
create function private.guard_po_finance() returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not private.allowed(new.business_id,'production')
     and (to_jsonb(new) - array['status','total','approved_by','approved_at','updated_at'])
         is distinct from (to_jsonb(old) - array['status','total','approved_by','approved_at','updated_at']) then
    raise exception 'Finance can approve, return or issue a purchase order, not edit it.';
  end if;
  return new;
end $$;
create trigger c_finance before update on public.purchase_orders for each row execute function private.guard_po_finance();

revoke all on public.material_prices, public.supplier_payments from anon, authenticated;
grant select on public.material_prices to authenticated;
grant select, insert, update, delete on public.supplier_payments to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
