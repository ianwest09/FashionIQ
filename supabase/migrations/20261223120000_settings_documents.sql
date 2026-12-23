-- Business settings, document numbering and identity, and hiding material purchase prices from Sales.
-- Additive: no column or row is removed. Existing order and sale numbers are kept.

-- 1. Settings every member may read ----------------------------------------------------------
alter table public.businesses
  add column logo_path text,
  add column brand_primary text not null default '#1b2a41' check (brand_primary ~ '^#[0-9a-fA-F]{6}$'),
  add column brand_accent text not null default '#b06a45' check (brand_accent ~ '^#[0-9a-fA-F]{6}$'),
  add column measurement_unit text not null default 'cm' check (measurement_unit in ('cm','in')),
  add column default_payment_terms text check (length(default_payment_terms) <= 500),
  add column document_prefix text not null default 'FIQ' check (document_prefix ~ '^[A-Z0-9]{1,8}$'),
  add column document_start integer not null default 1 check (document_start between 1 and 999999),
  add column document_footer text check (length(document_footer) <= 500),
  add constraint businesses_logo_check check (logo_path is null or logo_path like id::text || '/brand/%');

-- Markups and overhead are cost information, so they live apart from the business profile.
create table public.pricing_defaults (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  pricing_method text not null default 'markup' check (pricing_method in ('markup','margin')),
  wholesale_markup numeric(8,4) not null default 2 check (wholesale_markup > 0),
  retail_markup numeric(8,4) not null default 2 check (retail_markup > 0),
  target_wholesale_margin numeric(6,3) check (target_wholesale_margin > 0 and target_wholesale_margin < 100),
  target_retail_margin numeric(6,3) check (target_retail_margin > 0 and target_retail_margin < 100),
  overhead_per_unit numeric(14,2) not null default 0 check (overhead_per_unit >= 0),
  planned_units_per_month integer check (planned_units_per_month > 0),
  updated_at timestamptz not null default now());
alter table public.pricing_defaults enable row level security;
create policy pricing_defaults_select on public.pricing_defaults for select to authenticated using (private.allowed(business_id, 'costing'));
create policy pricing_defaults_insert on public.pricing_defaults for insert to authenticated with check (private.allowed(business_id, 'finance'));
create policy pricing_defaults_update on public.pricing_defaults for update to authenticated
  using (private.allowed(business_id, 'finance')) with check (private.allowed(business_id, 'finance'));
revoke all on public.pricing_defaults from anon, authenticated;
grant select, insert, update on public.pricing_defaults to authenticated;
create trigger z_audit after insert or update or delete on public.pricing_defaults for each row execute function private.audit();

-- Only an Owner or Administrator may add or replace files in a business's brand folder.
create policy fiq_brand_insert on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'business-files' or split_part(name,'/',2) <> 'brand' or private.allowed(private.path_business(name),'admin'));
create policy fiq_brand_update on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'business-files' or split_part(name,'/',2) <> 'brand' or private.allowed(private.path_business(name),'admin'))
  with check (bucket_id <> 'business-files' or split_part(name,'/',2) <> 'brand' or private.allowed(private.path_business(name),'admin'));

-- 2. Measurement unit is fixed per version, so changing the setting never relabels old figures ------
alter table public.product_versions add column measurement_unit text not null default 'cm' check (measurement_unit in ('cm','in'));
alter table public.product_versions alter column measurement_unit drop default;
create function private.default_unit() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.measurement_unit is null then
    select measurement_unit into new.measurement_unit from public.businesses where id = new.business_id;
    new.measurement_unit := coalesce(new.measurement_unit, 'cm');
  end if;
  return new;
end $$;
create trigger a_unit before insert on public.product_versions for each row execute function private.default_unit();

-- 3. Sequential references ---------------------------------------------------------------------
create table public.document_counters (
  business_id uuid not null references public.businesses(id) on delete cascade,
  code text not null, last_no integer not null,
  primary key (business_id, code));
create table public.document_references (
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null, source_id uuid not null, reference text not null,
  issued_at timestamptz not null default now(),
  primary key (business_id, kind, source_id));
-- No policies: these are reached only through the functions below.
alter table public.document_counters enable row level security;
alter table public.document_references enable row level security;
revoke all on public.document_counters, public.document_references from anon, authenticated;

create function private.next_reference(b uuid, c text) returns text
language plpgsql security definer set search_path = '' as $$
declare pre text; start_no integer; n integer;
begin
  select document_prefix, document_start into pre, start_no from public.businesses where id = b;
  insert into public.document_counters as d (business_id, code, last_no) values (b, c, start_no)
    on conflict (business_id, code) do update set last_no = greatest(d.last_no + 1, start_no)
    returning last_no into n;
  return pre || '-' || c || '-' || case when n < 10000 then lpad(n::text, 4, '0') else n::text end;
end $$;

create function private.number_record() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.number is null then new.number := private.next_reference(new.business_id, tg_argv[0]); end if;
  return new;
end $$;
alter table public.purchase_orders alter column number drop default;
alter table public.production_orders alter column number drop default;
alter table public.sales alter column number drop default;
create trigger a_number before insert on public.purchase_orders for each row execute function private.number_record('PO');
create trigger a_number before insert on public.production_orders for each row execute function private.number_record('PR');
create trigger a_number before insert on public.sales for each row execute function private.number_record('SO');

-- The same record always gets the same reference.
create function public.issue_reference(p_business uuid, p_kind text, p_source uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare code text; tbl text; area text := 'read'; found boolean; ref text;
begin
  select m.c, m.t, m.a into code, tbl, area from (values
    ('business_plan','BP','businesses','read'), ('report','RP','assessments','read'),
    ('product_brief','PB','products','read'), ('tech_pack','TP','product_versions','techpack'),
    ('measurement_chart','MC','product_versions','techpack'), ('cost_sheet','CS','cost_sheets','costing'),
    ('pricing_report','PS','pricing_scenarios','costing'), ('quotation','QT','quotations','costing'),
    ('supplier_comparison','SC','quotations','costing'), ('purchase_order','PO','purchase_orders','costing'),
    ('production_sheet','MS','production_orders','techpack'), ('qc_report','QC','production_orders','quality_read'),
    ('passport','GP','passports','read')) as m(k, c, t, a) where m.k = p_kind;
  if code is null then raise exception 'Unknown document type.'; end if;
  if not private.is_member(p_business) or not private.allowed(p_business, area) then raise exception 'Your role does not include this document.'; end if;
  execute format('select exists(select 1 from public.%I where id = $1 and %I = $2)', tbl, case when tbl = 'businesses' then 'id' else 'business_id' end)
    into found using p_source, p_business;
  if not found then raise exception 'Record not found.'; end if;
  if p_kind = 'purchase_order' then
    select number into ref from public.purchase_orders where id = p_source;
    return ref;
  end if;
  perform pg_advisory_xact_lock(hashtext(p_business::text || p_kind || p_source::text));
  select reference into ref from public.document_references where business_id = p_business and kind = p_kind and source_id = p_source;
  if ref is null then
    ref := private.next_reference(p_business, code);
    insert into public.document_references(business_id, kind, source_id, reference) values (p_business, p_kind, p_source, ref);
  end if;
  return ref;
end $$;

-- Saved copies of one reference are numbered 1, 2, 3 and keep that number.
alter table public.documents add column reference text, add column version integer;
create function private.version_document() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then new.reference := old.reference; new.version := old.version; return new; end if;
  new.reference := new.content->>'reference';
  new.version := null;
  if new.reference is not null then
    perform pg_advisory_xact_lock(hashtext(new.business_id::text || new.reference));
    select coalesce(max(version), 0) + 1 into new.version from public.documents where business_id = new.business_id and reference = new.reference;
  end if;
  return new;
end $$;
create trigger c_version before insert or update on public.documents for each row execute function private.version_document();

-- 4. Material purchase prices are hidden from Sales --------------------------------------------
-- 'techpack' is every role except a person whose only working role is Sales.
drop policy materials_select on public.materials;
create policy materials_select on public.materials for select to authenticated using (private.allowed(business_id, 'techpack'));

create function public.material_summaries(p_business uuid)
returns table(id uuid, business_id uuid, name text, code text, category text, composition text, colour text, care text, unit text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.business_id, m.name, m.code, m.category, m.composition, m.colour, m.care, m.unit
  from public.materials m
  where m.business_id = p_business and m.deleted_at is null and private.is_member(p_business)
  order by m.name
$$;

-- Saved costing documents follow the role you hold now, including copies you made yourself.
drop policy documents_select on public.documents;
create policy documents_select on public.documents for select to authenticated using (
  private.is_member(business_id) and case
    when kind in ('tech_pack','measurement_chart','production_sheet') then private.allowed(business_id,'techpack')
    when kind = 'qc_report' then private.allowed(business_id,'quality_read')
    when kind in ('cost_sheet','pricing_report','quotation','supplier_comparison','purchase_order') then private.allowed(business_id,'costing')
    else created_by = auth.uid()
      or (kind in ('business_plan','report') and private.allowed(business_id,'money_read'))
      or kind in ('product_brief','passport')
  end);

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
revoke execute on function private.next_reference(uuid,text) from authenticated;
grant execute on function public.create_business(text,text,text), public.my_invitations(), public.accept_invitation(uuid),
  public.version_summaries(uuid), public.material_summaries(uuid), public.issue_reference(uuid,text,uuid) to authenticated;
grant execute on function public.get_public_passport(text) to anon, authenticated;
