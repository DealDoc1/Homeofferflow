-- Service-only catalog inspection for optional large contract upload activation.
-- No application rows or credentials are read. Existing table migration stays intact.
begin;

create or replace function public.hof_contract_upload_schema_snapshot()
returns jsonb
language sql
stable
security invoker
set search_path = pg_catalog
as $schema$
-- Read-only catalog snapshot. Never selects application rows or migration statements.
with target as (
  select oid, relowner, relacl, relrowsecurity, relforcerowsecurity
  from pg_catalog.pg_class
  where oid = pg_catalog.to_regclass('public.hof_contract_review_uploads')
)
select jsonb_build_object(
  'contract', 'hof-contract-upload-schema-v1',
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
  , 'routine', (select jsonb_build_object(
    'arguments', pg_catalog.pg_get_function_identity_arguments(p.oid),
    'returns', pg_catalog.pg_get_function_result(p.oid),
    'securityDefiner', p.prosecdef, 'settings', p.proconfig,
    'volatility', p.provolatile, 'strict', p.proisstrict,
    'bodyMd5', pg_catalog.md5(p.prosrc),
    'permissions', jsonb_build_object(
      'anon', pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE'),
      'authenticated', pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE'),
      'service_role', pg_catalog.has_function_privilege('service_role',p.oid,'EXECUTE'))
    ) from pg_catalog.pg_proc p where p.oid=pg_catalog.to_regprocedure('public.hof_reserve_contract_review_upload(uuid,uuid,integer,text)'))
  , 'triggers', coalesce((select jsonb_agg(pg_catalog.pg_get_triggerdef(t.oid) order by t.tgname)
      from pg_catalog.pg_trigger t where t.tgrelid=(select oid from target) and not t.tgisinternal), '[]'::jsonb)
  , 'snapshotPermissions', jsonb_build_object(
      'anon', pg_catalog.has_function_privilege('anon','public.hof_contract_upload_schema_snapshot()','EXECUTE'),
      'authenticated', pg_catalog.has_function_privilege('authenticated','public.hof_contract_upload_schema_snapshot()','EXECUTE'),
      'service_role', pg_catalog.has_function_privilege('service_role','public.hof_contract_upload_schema_snapshot()','EXECUTE'))
  , 'bucket', (select jsonb_build_object('id',b.id,'public',b.public,
       'fileSizeLimit',b.file_size_limit,'allowedMimeTypes',b.allowed_mime_types)
       from storage.buckets b where b.id='contract-review-uploads')
  , 'storageObjectsRls', (select relrowsecurity from pg_catalog.pg_class
       where oid=pg_catalog.to_regclass('storage.objects'))
  , 'storagePolicy', (select jsonb_build_object('name',p.polname,'command',p.polcmd,
       'permissive',p.polpermissive,
       'roles',(select jsonb_agg(pg_catalog.pg_get_userbyid(r) order by pg_catalog.pg_get_userbyid(r)) from unnest(p.polroles) r),
       'using',pg_catalog.pg_get_expr(p.polqual,p.polrelid),
       'check',pg_catalog.pg_get_expr(p.polwithcheck,p.polrelid))
       from pg_catalog.pg_policy p where p.polrelid=pg_catalog.to_regclass('storage.objects')
         and p.polname='hof_contract_review_uploads_deny_client')
) as schema_snapshot;
$schema$;

revoke all on function public.hof_contract_upload_schema_snapshot() from public;
revoke all on function public.hof_contract_upload_schema_snapshot() from anon;
revoke all on function public.hof_contract_upload_schema_snapshot() from authenticated;
grant execute on function public.hof_contract_upload_schema_snapshot() to service_role;

commit;
