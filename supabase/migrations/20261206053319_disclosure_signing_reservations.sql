-- Add reviewed disclosure records to the same atomic signing reservation boundary.
-- Coordinate with the typed-source adapter; do not apply as an isolated release.
begin;
set local lock_timeout = '5s';

create table public.hof_disclosure_signing_reservations (
  disclosure_id uuid primary key references public.hof_seller_disclosure_drafts(id) on delete cascade,
  agent_user_id uuid not null references auth.users(id) on delete cascade,
  package_id uuid,
  source_updated_at timestamptz not null,
  review_content_revision uuid not null,
  review_render_revision text not null check (length(review_render_revision) between 1 and 200),
  created_at timestamptz not null default now()
);
create index hof_disclosure_signing_reservations_package_idx
  on public.hof_disclosure_signing_reservations (package_id, disclosure_id) where package_id is not null;
alter table public.hof_disclosure_signing_reservations enable row level security;
revoke all on public.hof_disclosure_signing_reservations from public, anon, authenticated, service_role;
grant select, insert on public.hof_disclosure_signing_reservations to service_role;

create function public.hof_reserve_document_signing_sources(
  p_agent_user_id uuid, p_package_id uuid, p_agreements jsonb, p_disclosures jsonb
) returns boolean language plpgsql security invoker set search_path = pg_catalog
as $reserve$
declare
  item jsonb;
  ids uuid[];
  previous_ids uuid[];
  draft public.hof_seller_disclosure_drafts%rowtype;
  package public.hof_custom_document_packages%rowtype;
  reservation public.hof_disclosure_signing_reservations%rowtype;
  locked_count integer := 0;
  expected_version timestamptz;
  expected_review uuid;
  expected_render text;
begin
  if p_agent_user_id is null
    or jsonb_typeof(p_agreements) is distinct from 'array'
    or jsonb_typeof(p_disclosures) is distinct from 'array' then
    raise exception using errcode='22023', message='Invalid signing source selection.';
  end if;
  if jsonb_array_length(p_agreements)+jsonb_array_length(p_disclosures) not between 1 and 8
    or (p_package_id is null and jsonb_array_length(p_agreements)+jsonb_array_length(p_disclosures)<>1) then
    raise exception using errcode='22023', message='Choose between one and eight saved forms.';
  end if;
  if p_package_id is not null then
    select * into package from public.hof_custom_document_packages
      where id=p_package_id and agent_user_id=p_agent_user_id
        and status in ('draft','ready_for_review','failed') for update;
    if not found then
      raise exception using errcode='42501', message='This unsent package is unavailable.';
    end if;
    if jsonb_array_length(p_agreements)=0 and exists(
      select 1 from public.hof_signing_source_reservations where package_id=p_package_id) then
      raise exception using errcode='23505', message='Retain every reserved package source.';
    end if;
    if jsonb_array_length(p_disclosures)=0 and exists(
      select 1 from public.hof_disclosure_signing_reservations where package_id=p_package_id) then
      raise exception using errcode='23505', message='Retain every reserved disclosure.';
    end if;
  end if;

  -- Fixed type order: package, ordinary agreement UUIDs, disclosure UUIDs.
  -- A later disclosure conflict rolls back the ordinary reservations too.
  if jsonb_array_length(p_agreements)>0 then
    perform public.hof_reserve_signing_sources(p_agent_user_id,p_package_id,p_agreements);
  end if;
  if jsonb_array_length(p_disclosures)=0 then return true; end if;

  for item in select value from jsonb_array_elements(p_disclosures) loop
    if jsonb_typeof(item) is distinct from 'object' then
      raise exception using errcode='22023', message='Invalid disclosure review selection.';
    end if;
    if (select count(*) from jsonb_object_keys(item))<>4
      or jsonb_typeof(item->'id') is distinct from 'string'
      or jsonb_typeof(item->'updated_at') is distinct from 'string'
      or jsonb_typeof(item->'review_content_revision') is distinct from 'string'
      or jsonb_typeof(item->'review_render_revision') is distinct from 'string'
      or length(item->>'review_render_revision') not between 1 and 200 then
      raise exception using errcode='22023', message='Invalid disclosure review selection.';
    end if;
    perform (item->>'id')::uuid, (item->>'updated_at')::timestamptz,
      (item->>'review_content_revision')::uuid;
  end loop;
  select array_agg((value->>'id')::uuid order by (value->>'id')::uuid) into ids
    from jsonb_array_elements(p_disclosures);
  if (select count(distinct value) from unnest(ids) value)<>cardinality(ids) then
    raise exception using errcode='22023', message='Choose each disclosure only once.';
  end if;
  if p_package_id is not null then
    if package.transaction_type<>'seller' then
      raise exception using errcode='22023', message='Choose a seller package for seller disclosures.';
    end if;
    select array_agg(disclosure_id order by disclosure_id) into previous_ids
      from public.hof_disclosure_signing_reservations where package_id=p_package_id;
    if previous_ids is not null and previous_ids<>ids then
      raise exception using errcode='23505', message='Retain every reserved disclosure.';
    end if;
  end if;
  for draft in select * from public.hof_seller_disclosure_drafts
    where id=any(ids) order by id for update loop
    locked_count:=locked_count+1;
  end loop;
  if locked_count<>cardinality(ids) then
    raise exception using errcode='42501', message='A saved disclosure is unavailable.';
  end if;
  for draft in select * from public.hof_seller_disclosure_drafts where id=any(ids) order by id loop
    if draft.agent_user_id is distinct from p_agent_user_id then
      raise exception using errcode='42501', message='A saved disclosure is unavailable.';
    end if;
    select (value->>'updated_at')::timestamptz,(value->>'review_content_revision')::uuid,
      value->>'review_render_revision' into expected_version,expected_review,expected_render
      from jsonb_array_elements(p_disclosures) where (value->>'id')::uuid=draft.id;
    if draft.updated_at is distinct from expected_version
      or draft.review_content_revision is distinct from expected_review
      or draft.seller_review_render_revision is distinct from expected_render then
      raise exception using errcode='40001', message='The disclosure changed after review.';
    end if;
    if not draft.seller_review_attested or jsonb_array_length(draft.seller_names) not between 1 and 2
      or exists(select 1 from jsonb_array_elements_text(draft.seller_names) with ordinality s(name,idx)
        where not exists(select 1 from public.hof_seller_disclosure_review_links l
          where l.draft_id=draft.id and l.agent_user_id=draft.agent_user_id
            and l.brokerage_id=draft.brokerage_id and l.seller_index=s.idx
            and l.revoked_at is null and l.seller_attested_at is not null
            and l.review_content_revision=draft.review_content_revision
            and l.review_render_revision=draft.seller_review_render_revision
            and lower(regexp_replace(btrim(l.seller_name),'\s+',' ','g'))=lower(regexp_replace(btrim(s.name),'\s+',' ','g'))
            and lower(regexp_replace(btrim(l.seller_attested_name),'\s+',' ','g'))=lower(regexp_replace(btrim(s.name),'\s+',' ','g'))
        )) then
      raise exception using errcode='55000', message='Every seller must review the current disclosure.';
    end if;
    if p_package_id is not null and (
      jsonb_array_length(draft.buyer_names)<>0
      or (select jsonb_agg(regexp_replace(btrim(value),'\s+',' ','g') order by idx)
          from jsonb_array_elements_text(draft.seller_names) with ordinality s(value,idx))
        is distinct from (select jsonb_agg(regexp_replace(btrim(value->>'name'),'\s+',' ','g') order by idx)
          from jsonb_array_elements(package.client_info->'parties') with ordinality p(value,idx))
      or (nullif(btrim(package.client_info->>'propertyAddress'),'') is not null
        and lower(regexp_replace(btrim(package.client_info->>'propertyAddress'),'\s+',' ','g'))
          <>lower(regexp_replace(btrim(draft.property_address),'\s+',' ','g')))) then
      raise exception using errcode='22023', message='Choose the same sellers and property without added buyer receipt signers.';
    end if;
    if nullif(to_jsonb(draft)->>'signature_offer_id','') is not null
      or nullif(to_jsonb(draft)->>'signature_packet_id','') is not null then
      raise exception using errcode='23505', message='This disclosure already belongs to another signing request.';
    end if;
    select * into reservation from public.hof_disclosure_signing_reservations where disclosure_id=draft.id;
    if found then
      if reservation.agent_user_id is distinct from p_agent_user_id
        or reservation.package_id is distinct from p_package_id
        or reservation.review_content_revision is distinct from expected_review
        or reservation.review_render_revision is distinct from expected_render then
        raise exception using errcode='23505', message='This disclosure already belongs to another signing request.';
      end if;
    else
      if draft.status<>'draft' or (p_package_id is not null and (
        draft.signwell_document_id is not null or draft.response_data ? '_hof_signature_delivery')) then
        raise exception using errcode='23505', message='This disclosure already has a signing request.';
      end if;
      insert into public.hof_disclosure_signing_reservations
        (disclosure_id,agent_user_id,package_id,source_updated_at,review_content_revision,review_render_revision)
        values(draft.id,p_agent_user_id,p_package_id,expected_version,expected_review,expected_render);
    end if;
  end loop;
  return true;
end;
$reserve$;
revoke all on function public.hof_reserve_document_signing_sources(uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.hof_reserve_document_signing_sources(uuid,uuid,jsonb,jsonb) to service_role;

create function hof_signing_private.guard_reserved_disclosure_update()
returns trigger language plpgsql security definer set search_path=pg_catalog
as $guard$
declare
  reservation public.hof_disclosure_signing_reservations%rowtype;
begin
  if current_setting('role',true) is distinct from 'service_role'
    and not pg_has_role(session_user,current_user,'MEMBER')
    and auth.uid() is distinct from old.agent_user_id then
    raise exception using errcode='42501', message='This disclosure is unavailable.';
  end if;
  select * into reservation from public.hof_disclosure_signing_reservations where disclosure_id=old.id;
  if found and (reservation.package_id is not null
    or row(new.id,new.agent_user_id,new.brokerage_id,new.property_address,new.seller_names,new.buyer_names,
      new.disclosure_source_id,new.water_source_id,new.disclosure_source_revision,new.water_source_revision,
      new.response_data-'_hof_signature_delivery',new.water_rights_data,new.review_content_revision,
      new.seller_review_attested,new.seller_review_attested_at,new.seller_review_attested_by,new.seller_review_render_revision,
      new.signature_offer_id) is distinct from
       row(old.id,old.agent_user_id,old.brokerage_id,old.property_address,old.seller_names,old.buyer_names,
      old.disclosure_source_id,old.water_source_id,old.disclosure_source_revision,old.water_source_revision,
      old.response_data-'_hof_signature_delivery',old.water_rights_data,old.review_content_revision,
      old.seller_review_attested,old.seller_review_attested_at,old.seller_review_attested_by,old.seller_review_render_revision,
      old.signature_offer_id)
    or nullif(to_jsonb(new)->>'signature_packet_id','') is distinct from nullif(to_jsonb(old)->>'signature_packet_id','')) then
    raise exception using errcode='23505', message='Retain the reviewed disclosure used by this signing request.';
  end if;
  return new;
end;
$guard$;
revoke all on function hof_signing_private.guard_reserved_disclosure_update() from public,anon,authenticated;
grant execute on function hof_signing_private.guard_reserved_disclosure_update() to service_role;
create trigger hof_reserved_disclosure_update_guard before update on public.hof_seller_disclosure_drafts
  for each row execute function hof_signing_private.guard_reserved_disclosure_update();

create function hof_signing_private.guard_reserved_disclosure_review()
returns trigger language plpgsql security definer set search_path=pg_catalog
as $review$
declare
  target uuid;
  source_owner uuid;
begin
  target:=case when tg_op='DELETE' then old.draft_id else new.draft_id end;
  select agent_user_id into source_owner from public.hof_seller_disclosure_drafts where id=target;
  if found and current_setting('role',true) is distinct from 'service_role'
    and not pg_has_role(session_user,current_user,'MEMBER')
    and auth.uid() is distinct from source_owner then
    raise exception using errcode='42501', message='This seller review is unavailable.';
  end if;
  if tg_op='UPDATE' and row(new.draft_id,new.agent_user_id,new.brokerage_id,new.seller_index,new.seller_name,new.seller_email,
      new.seller_attested_at,new.seller_attested_name,new.review_content_revision,new.review_render_revision,new.revoked_at)
    is not distinct from row(old.draft_id,old.agent_user_id,old.brokerage_id,old.seller_index,old.seller_name,old.seller_email,
      old.seller_attested_at,old.seller_attested_name,old.review_content_revision,old.review_render_revision,old.revoked_at) then
    return new;
  end if;
  target:=case when tg_op='DELETE' then old.draft_id else new.draft_id end;
  perform 1 from public.hof_seller_disclosure_drafts where id=target for update;
  if found and exists(select 1 from public.hof_disclosure_signing_reservations where disclosure_id=target) then
    raise exception using errcode='23505', message='Retain the seller review used by this signing request.';
  end if;
  return case when tg_op='DELETE' then old else new end;
end;
$review$;
revoke all on function hof_signing_private.guard_reserved_disclosure_review() from public,anon,authenticated;
grant execute on function hof_signing_private.guard_reserved_disclosure_review() to service_role;
create trigger hof_reserved_disclosure_review_guard before insert or update or delete
  on public.hof_seller_disclosure_review_links for each row
  execute function hof_signing_private.guard_reserved_disclosure_review();

create function public.hof_disclosure_signing_reservation_schema_snapshot()
returns jsonb language sql stable security invoker set search_path=pg_catalog
as $snapshot$
-- Catalog only: no application rows, keys or recipient information.
with base as (
-- Read-only catalog snapshot. Never selects application rows or migration statements.
with target as (
  select oid, relowner, relacl, relrowsecurity, relforcerowsecurity
  from pg_catalog.pg_class
  where oid = pg_catalog.to_regclass('public.hof_disclosure_signing_reservations')
)
select jsonb_build_object(
  'contract', 'hof-disclosure-signing-reservations-v1',
  'exists', exists(select 1 from target),
  'rls', (select jsonb_build_object('enabled', relrowsecurity, 'forced', relforcerowsecurity) from target),
  'columns', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', a.attname, 'type', pg_catalog.format_type(a.atttypid, a.atttypmod),
      'notNull', a.attnotnull, 'default', pg_catalog.pg_get_expr(d.adbin, d.adrelid),
      'grants', coalesce((select jsonb_agg(jsonb_build_object(
        'role', case when grantee = 0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(grantee) end,
        'privilege', privilege_type, 'grantable', is_grantable
      ) order by grantee, privilege_type) from pg_catalog.aclexplode(a.attacl)), '[]'::jsonb)
    ) order by a.attnum)
    from pg_catalog.pg_attribute a
    left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where a.attrelid = (select oid from target) and a.attnum > 0 and not a.attisdropped
  ), '[]'::jsonb),
  'constraints', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', conname, 'type', contype, 'validated', convalidated,
      'definition', pg_catalog.pg_get_constraintdef(oid)
    ) order by conname)
    from pg_catalog.pg_constraint where conrelid = (select oid from target)
  ), '[]'::jsonb),
  'indexes', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', c.relname, 'valid', i.indisvalid, 'ready', i.indisready,
      'definition', pg_catalog.pg_get_indexdef(i.indexrelid)
    ) order by c.relname)
    from pg_catalog.pg_index i join pg_catalog.pg_class c on c.oid = i.indexrelid
    where i.indrelid = (select oid from target)
  ), '[]'::jsonb),
  'policies', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', polname, 'command', polcmd, 'permissive', polpermissive,
      'roles', (select jsonb_agg(case when r = 0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(r) end
                               order by r) from unnest(polroles) r),
      'using', pg_catalog.pg_get_expr(polqual, polrelid),
      'check', pg_catalog.pg_get_expr(polwithcheck, polrelid)
    ) order by polname)
    from pg_catalog.pg_policy where polrelid = (select oid from target)
  ), '[]'::jsonb),
  'permissions', (
    select jsonb_object_agg(role_name, rights)
    from (
      select role_name, jsonb_object_agg(privilege, case when exists(select 1 from target)
        then pg_catalog.has_table_privilege(role_name, (select oid from target), privilege)
        else false end) rights
      from (values ('anon'), ('authenticated'), ('service_role')) roles(role_name)
      cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) privileges(privilege)
      group by role_name
    ) role_rights
  ),
  'tableGrants', coalesce((
    select jsonb_agg(jsonb_build_object('role', role_name, 'privilege', privilege_type,
                                      'grantable', is_grantable) order by role_name, privilege_type)
    from (
      select case when grantee = 0 then 'PUBLIC' when grantee = relowner then 'TABLE_OWNER'
                  else pg_catalog.pg_get_userbyid(grantee) end role_name,
             privilege_type, is_grantable
      from target cross join lateral pg_catalog.aclexplode(
        coalesce(relacl, pg_catalog.acldefault('r', relowner))) acl
    ) grants
  ), '[]'::jsonb),
  'publicGrants', coalesce((
    select jsonb_agg(jsonb_build_object('privilege', privilege_type, 'grantable', is_grantable)
                     order by privilege_type)
    from target cross join lateral pg_catalog.aclexplode(
      coalesce(relacl, pg_catalog.acldefault('r', relowner))) acl where grantee = 0
  ), '[]'::jsonb)
) as schema_snapshot
)

select schema_snapshot || jsonb_build_object(
  'routines', (select jsonb_agg(jsonb_build_object(
    'signature', signature, 'exists', p.oid is not null, 'definer', p.prosecdef,
    'path', p.proconfig, 'definition', pg_catalog.pg_get_functiondef(p.oid),
    'permissions', (select jsonb_object_agg(role_name,
       case when p.oid is null then false else pg_catalog.has_function_privilege(role_name,p.oid,'EXECUTE') end)
       from (values ('anon'),('authenticated'),('service_role')) r(role_name)),
    'publicExecute', exists(select 1 from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner)))
       where grantee=0 and privilege_type='EXECUTE')
  ) order by signature) from (values
    ('public.hof_reserve_document_signing_sources(uuid,uuid,jsonb,jsonb)'),
    ('hof_signing_private.guard_reserved_disclosure_update()'),
    ('hof_signing_private.guard_reserved_disclosure_review()'),
    ('public.hof_disclosure_signing_reservation_schema_snapshot()')
  ) signatures(signature) left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure(signature)),
  'guardTrigger', coalesce((select jsonb_agg(jsonb_build_object(
      'name', tgname, 'enabled', tgenabled, 'definition', pg_catalog.pg_get_triggerdef(oid)
    ) order by tgname) from pg_catalog.pg_trigger
    where ((tgrelid=pg_catalog.to_regclass('public.hof_seller_disclosure_drafts')
        and tgname='hof_reserved_disclosure_update_guard')
        or (tgrelid=pg_catalog.to_regclass('public.hof_seller_disclosure_review_links')
          and tgname='hof_reserved_disclosure_review_guard')) and not tgisinternal), '[]'::jsonb),
  'privateSchema', jsonb_build_object(
    'anonUsage', pg_catalog.has_schema_privilege('anon','hof_signing_private','USAGE'),
    'authenticatedUsage', pg_catalog.has_schema_privilege('authenticated','hof_signing_private','USAGE'),
    'serviceUsage', pg_catalog.has_schema_privilege('service_role','hof_signing_private','USAGE'),
    'serviceCreate', pg_catalog.has_schema_privilege('service_role','hof_signing_private','CREATE'),
    'publicUsage', exists(select 1 from pg_catalog.pg_namespace n cross join lateral
      pg_catalog.aclexplode(coalesce(n.nspacl,pg_catalog.acldefault('n',n.nspowner))) a
      where n.nspname='hof_signing_private' and a.grantee=0 and a.privilege_type='USAGE')
  )
) as schema_snapshot from base;
$snapshot$;
revoke all on function public.hof_disclosure_signing_reservation_schema_snapshot() from public,anon,authenticated;
grant execute on function public.hof_disclosure_signing_reservation_schema_snapshot() to service_role;

commit;
