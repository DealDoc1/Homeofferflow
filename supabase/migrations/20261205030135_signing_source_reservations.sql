-- One saved form can belong to only one signing request. Apply with its API adapter.
begin;

create table public.hof_signing_source_reservations (
  agreement_id uuid primary key references public.hof_standalone_agreements(id) on delete cascade,
  agent_user_id uuid not null references auth.users(id) on delete cascade,
  -- NULL means this form's standalone signing request. No FK: deleting a package
  -- must never silently free a form after an uncertain or successful send.
  package_id uuid,
  source_updated_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index hof_signing_source_reservations_package_idx
  on public.hof_signing_source_reservations (package_id, agreement_id)
  where package_id is not null;
alter table public.hof_signing_source_reservations enable row level security;
revoke all on public.hof_signing_source_reservations from public, anon, authenticated, service_role;
grant select, insert on public.hof_signing_source_reservations to service_role;

create function public.hof_reserve_signing_sources(
  p_agent_user_id uuid, p_package_id uuid, p_sources jsonb
) returns boolean
language plpgsql security invoker
set search_path = pg_catalog
as $$
declare
  item jsonb;
  source_ids uuid[];
  previous_ids uuid[];
  source_row public.hof_standalone_agreements%rowtype;
  reservation public.hof_signing_source_reservations%rowtype;
  expected_version timestamptz;
  locked_count integer := 0;
begin
  if p_agent_user_id is null or jsonb_typeof(p_sources) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Invalid signing source selection.';
  end if;
  if jsonb_array_length(p_sources) not between 1 and 8 then
    raise exception using errcode = '22023', message = 'Choose between one and eight saved forms.';
  end if;
  for item in select value from jsonb_array_elements(p_sources) loop
    if jsonb_typeof(item) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'Invalid signing source version.';
    end if;
    if (select count(*) from jsonb_object_keys(item)) <> 2
      or jsonb_typeof(item->'id') is distinct from 'string'
      or jsonb_typeof(item->'updated_at') is distinct from 'string'
      or nullif(item->>'updated_at', '') is null then
      raise exception using errcode = '22023', message = 'Invalid signing source version.';
    end if;
    -- Cast before any writes; malformed UUIDs/timestamps never create reservations.
    perform (item->>'id')::uuid, (item->>'updated_at')::timestamptz;
  end loop;
  select array_agg((value->>'id')::uuid order by (value->>'id')::uuid)
    into source_ids from jsonb_array_elements(p_sources);
  if (select count(distinct value) from unnest(source_ids) value) <> cardinality(source_ids)
    or (p_package_id is null and cardinality(source_ids) <> 1) then
    raise exception using errcode = '22023', message = 'Choose distinct signing sources.';
  end if;

  if p_package_id is not null then
    perform 1 from public.hof_custom_document_packages
      where id = p_package_id and agent_user_id = p_agent_user_id
        and status in ('draft', 'ready_for_review', 'failed') for update;
    if not found then
      raise exception using errcode = '42501', message = 'This unsent package is unavailable.';
    end if;
    select array_agg(agreement_id order by agreement_id) into previous_ids
      from public.hof_signing_source_reservations where package_id = p_package_id;
    if previous_ids is not null and previous_ids <> source_ids then
      raise exception using errcode = '23505', message = 'This package already owns different saved forms.';
    end if;
  end if;

  -- Every caller takes the same row locks in the same order. Competing package
  -- and standalone claims serialize here, not around a network/API check.
  for source_row in select * from public.hof_standalone_agreements
    where id = any(source_ids) order by id for update loop
    locked_count := locked_count + 1;
  end loop;
  if locked_count <> cardinality(source_ids) then
    raise exception using errcode = '42501', message = 'A saved signing form is unavailable.';
  end if;

  for source_row in select * from public.hof_standalone_agreements
    where id = any(source_ids) order by id loop
    if source_row.agent_user_id is distinct from p_agent_user_id then
      raise exception using errcode = '42501', message = 'A saved signing form is unavailable.';
    end if;
    select (value->>'updated_at')::timestamptz into expected_version
      from jsonb_array_elements(p_sources) where (value->>'id')::uuid = source_row.id;
    if source_row.updated_at is distinct from expected_version then
      raise exception using errcode = '40001', message = 'A saved form changed after review.';
    end if;
    select * into reservation from public.hof_signing_source_reservations
      where agreement_id = source_row.id;
    if found then
      if reservation.agent_user_id is distinct from p_agent_user_id
        or reservation.package_id is distinct from p_package_id then
        raise exception using errcode = '23505', message = 'A saved form already belongs to another signing request.';
      end if;
    else
      if source_row.status not in ('draft', 'failed')
        or (p_package_id is not null and (source_row.signwell_document_id is not null
          or (source_row.agreement_data ? '_hof_signature_delivery'))) then
        raise exception using errcode = '23505', message = 'A saved form already has a signing request.';
      end if;
      insert into public.hof_signing_source_reservations
        (agreement_id, agent_user_id, package_id, source_updated_at)
        values (source_row.id, p_agent_user_id, p_package_id, expected_version);
    end if;
  end loop;
  return true;
end;
$$;
revoke all on function public.hof_reserve_signing_sources(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.hof_reserve_signing_sources(uuid, uuid, jsonb) to service_role;

-- Reading the service-only reservation from an authenticated UPDATE trigger
-- requires a narrow definer helper. It only rejects changes; it grants no write
-- access. Keep it outside exposed schemas and verify owner or trusted service.
create schema if not exists hof_signing_private;
revoke all on schema hof_signing_private from public, anon, authenticated;
grant usage on schema hof_signing_private to service_role;
create function hof_signing_private.guard_reserved_source_update()
returns trigger language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  reservation public.hof_signing_source_reservations%rowtype;
begin
  if current_setting('role', true) is distinct from 'service_role'
    and not pg_has_role(session_user, current_user, 'MEMBER')
    and auth.uid() is distinct from old.agent_user_id then
    raise exception using errcode = '42501', message = 'This saved form is unavailable.';
  end if;
  select * into reservation from public.hof_signing_source_reservations
    where agreement_id = old.id;
  if found then
    if new.id is distinct from old.id or new.agent_user_id is distinct from old.agent_user_id then
      raise exception using errcode = '23505', message = 'A reserved form cannot change ownership.';
    end if;
    if reservation.package_id is not null then
      raise exception using errcode = '23505', message = 'This form belongs to a package signing request. Prepare a new copy to change it.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function hof_signing_private.guard_reserved_source_update() from public, anon, authenticated;
grant execute on function hof_signing_private.guard_reserved_source_update() to service_role;
create trigger hof_guard_reserved_source_update before update
  on public.hof_standalone_agreements for each row
  execute function hof_signing_private.guard_reserved_source_update();

create function public.hof_signing_source_reservation_schema_snapshot()
returns jsonb language sql stable security invoker
set search_path = pg_catalog
as $snapshot$
-- Catalog only: no application rows, keys or recipient information.
with base as (
-- Read-only catalog snapshot. Never selects application rows or migration statements.
with target as (
  select oid, relowner, relacl, relrowsecurity, relforcerowsecurity
  from pg_catalog.pg_class
  where oid = pg_catalog.to_regclass('public.hof_signing_source_reservations')
)
select jsonb_build_object(
  'contract', 'hof-signing-source-reservations-v1',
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
    ('public.hof_reserve_signing_sources(uuid,uuid,jsonb)'),
    ('hof_signing_private.guard_reserved_source_update()'),
    ('public.hof_signing_source_reservation_schema_snapshot()')
  ) signatures(signature) left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure(signature)),
  'guardTrigger', coalesce((select jsonb_agg(jsonb_build_object(
      'name', tgname, 'enabled', tgenabled, 'definition', pg_catalog.pg_get_triggerdef(oid)
    ) order by tgname) from pg_catalog.pg_trigger
    where tgrelid=pg_catalog.to_regclass('public.hof_standalone_agreements')
      and tgname='hof_guard_reserved_source_update' and not tgisinternal), '[]'::jsonb),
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
revoke all on function public.hof_signing_source_reservation_schema_snapshot() from public, anon, authenticated;
grant execute on function public.hof_signing_source_reservation_schema_snapshot() to service_role;

commit;
