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
