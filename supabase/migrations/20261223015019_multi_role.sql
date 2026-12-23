-- Several roles per person (permissions are the union), and no tech pack access for Sales (SRS 2.2).

-- Viewer means "read only", so it is never combined with another role.
create function private.valid_roles(r public.member_role[]) returns boolean
language sql immutable set search_path = '' as $$
  select cardinality(r) > 0 and array_position(r, null) is null
     and cardinality(r) = (select count(distinct x) from unnest(r) x)
     and (not 'viewer'::public.member_role = any(r) or cardinality(r) = 1)
$$;

alter table public.memberships add column roles public.member_role[];
update public.memberships set roles = array[role];
alter table public.invitations add column roles public.member_role[];
update public.invitations set roles = array[role];

drop policy memberships_insert on public.memberships;
drop policy memberships_update on public.memberships;
drop policy memberships_delete on public.memberships;
drop policy invitations_insert on public.invitations;
drop policy invitations_update on public.invitations;
drop function private.role_in(uuid);
drop function public.my_invitations();

alter table public.memberships drop column role, alter column roles set not null,
  add constraint memberships_roles_check check (private.valid_roles(roles));
alter table public.invitations drop column role, alter column roles set not null,
  add constraint invitations_roles_check check (private.valid_roles(roles) and not 'owner'::public.member_role = any(roles));

create function private.has_role(b uuid, r public.member_role) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.memberships where business_id = b and user_id = auth.uid() and r = any(roles)) $$;

create or replace function private.allowed(b uuid, area text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select roles && (case area
    when 'admin'        then '{owner,administrator}'
    when 'brand'        then '{owner,administrator,designer}'
    when 'design'       then '{owner,administrator,designer,technical_designer}'
    when 'material'     then '{owner,administrator,designer,technical_designer,production_manager}'
    when 'production'   then '{owner,administrator,production_manager}'
    when 'quality'      then '{owner,administrator,production_manager,technical_designer}'
    when 'finance'      then '{owner,administrator,finance_manager}'
    when 'costing'      then '{owner,administrator,finance_manager,designer,technical_designer,production_manager}'
    when 'sales'        then '{owner,administrator,sales_manager}'
    when 'money_read'   then '{owner,administrator,finance_manager,sales_manager}'
    when 'passport'     then '{owner,administrator,designer,technical_designer,production_manager}'
    when 'quality_read' then '{owner,administrator,designer,technical_designer,production_manager,viewer}'
    when 'techpack'     then '{owner,administrator,designer,technical_designer,production_manager,finance_manager,viewer}'
    when 'work'         then '{owner,administrator,designer,technical_designer,production_manager,finance_manager,sales_manager}'
    when 'read'         then '{owner,administrator,designer,technical_designer,production_manager,finance_manager,sales_manager,viewer}'
    else '{}' end)::public.member_role[]
  from public.memberships where business_id = b and user_id = auth.uid()), false)
$$;

-- Owners manage everyone. Administrators manage people who hold neither Owner nor Administrator.
create policy memberships_insert on public.memberships for insert to authenticated
  with check (private.has_role(business_id, 'owner'));
create policy memberships_update on public.memberships for update to authenticated
  using (private.has_role(business_id, 'owner') or (private.has_role(business_id, 'administrator') and not roles && '{owner,administrator}'::public.member_role[]))
  with check (private.has_role(business_id, 'owner') or (private.has_role(business_id, 'administrator') and not roles && '{owner,administrator}'::public.member_role[]));
create policy memberships_delete on public.memberships for delete to authenticated
  using (user_id = auth.uid() or private.has_role(business_id, 'owner')
    or (private.has_role(business_id, 'administrator') and not roles && '{owner,administrator}'::public.member_role[]));
create policy invitations_insert on public.invitations for insert to authenticated with check (
  private.has_role(business_id, 'owner') or (private.has_role(business_id, 'administrator') and not 'administrator'::public.member_role = any(roles)));
create policy invitations_update on public.invitations for update to authenticated using (private.allowed(business_id, 'admin'))
  with check (private.has_role(business_id, 'owner') or (private.has_role(business_id, 'administrator') and not 'administrator'::public.member_role = any(roles)));

create or replace function private.keep_an_owner() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if 'owner' = any(old.roles) and (tg_op = 'DELETE' or not 'owner' = any(new.roles))
     and exists(select 1 from public.businesses where id = old.business_id)
     and not exists(select 1 from public.memberships where business_id = old.business_id and 'owner' = any(roles) and id <> old.id) then
    raise exception 'A business must keep at least one Owner.';
  end if;
  if tg_op = 'UPDATE' and (new.business_id, new.user_id) is distinct from (old.business_id, old.user_id) then
    raise exception 'Only the roles of a membership can change.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create or replace function public.create_business(p_name text, p_currency text default 'ZAR', p_country text default 'South Africa')
returns uuid language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  insert into public.businesses(name, currency, country, created_by) values (trim(p_name), upper(p_currency), p_country, auth.uid()) returning id into b;
  insert into public.memberships(business_id, user_id, roles) values (b, auth.uid(), '{owner}');
  return b;
end $$;

create function public.my_invitations()
returns table(id uuid, business_name text, roles public.member_role[], expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, b.name, i.roles, i.expires_at from public.invitations i join public.businesses b on b.id = i.business_id
  join auth.users u on u.id = auth.uid() and lower(u.email) = i.email and u.email_confirmed_at is not null
  where i.status = 'pending' and i.expires_at > now()
$$;

create or replace function public.accept_invitation(p_id uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.invitations;
begin
  select inv.* into i from public.invitations inv
    join auth.users u on u.id = auth.uid() and lower(u.email) = inv.email and u.email_confirmed_at is not null
    where inv.id = p_id and inv.status='pending' and inv.expires_at > now() for update of inv;
  if i.id is null then raise exception 'Invitation not found or expired.'; end if;
  insert into public.memberships(business_id, user_id, roles) values (i.business_id, auth.uid(), i.roles)
    on conflict (business_id, user_id) do nothing;
  update public.invitations set status='accepted', updated_at=now() where id = i.id;
  return i.business_id;
end $$;

-- Tech pack content: specifications, bill of materials, construction, measurements, samples.
do $$
declare t text;
begin
  foreach t in array array['product_versions','bom_lines','operations','measurement_points','samples'] loop
    execute format('drop policy %I on public.%I', t||'_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (private.allowed(business_id, %L))', t||'_select', t, 'techpack');
  end loop;
end $$;

-- What everyone in the business may know about a version: that it exists and whether it is approved.
create function public.version_summaries(p_business uuid)
returns table(id uuid, business_id uuid, product_id uuid, version_no integer, status text, approved_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.id, v.business_id, v.product_id, v.version_no, v.status, v.approved_at, v.created_at
  from public.product_versions v
  where v.business_id = p_business and v.deleted_at is null and private.is_member(p_business)
  order by v.version_no
$$;

-- Saved copies follow the same rules as the records they were made from, including your own copies.
drop policy documents_select on public.documents;
create policy documents_select on public.documents for select to authenticated using (
  private.is_member(business_id) and case
    when kind in ('tech_pack','measurement_chart','production_sheet') then private.allowed(business_id,'techpack')
    when kind = 'qc_report' then private.allowed(business_id,'quality_read')
    else created_by = auth.uid()
      or (kind in ('cost_sheet','pricing_report','quotation','supplier_comparison','purchase_order') and private.allowed(business_id,'costing'))
      or (kind in ('business_plan','report') and private.allowed(business_id,'money_read'))
      or kind in ('product_brief','passport')
  end);
drop policy assessments_select on public.assessments;
create policy assessments_select on public.assessments for select to authenticated using (
  private.is_member(business_id) and case
    when kind = 'development_validation' then private.allowed(business_id,'techpack')
    else created_by = auth.uid() or private.allowed(business_id,'money_read') or kind = 'production_risk'
  end);

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
grant execute on function public.create_business(text,text,text), public.my_invitations(), public.accept_invitation(uuid), public.version_summaries(uuid) to authenticated;
grant execute on function public.get_public_passport(text) to anon, authenticated;
