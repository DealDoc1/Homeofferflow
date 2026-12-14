-- Required, read-only store ownership/reservation/completion catalog proof. No application rows.
begin;
create or replace function public.hof_store_purchase_schema_snapshot()
returns jsonb language sql stable security invoker set search_path=pg_catalog as $schema$
with targets as (
  select names.name,c.oid,c.relowner,c.relacl,c.relrowsecurity,c.relforcerowsecurity
  from (values ('public.hof_store_accounts'),('public.hof_apple_subscription_owners'),
               ('public.hof_native_purchase_reservations'),('public.hof_store_entitlements'),('public.hof_store_verification_windows'),('public.hof_store_verification_leases'),('public.hof_google_subscription_owners'),('public.hof_google_purchase_acknowledgements'),('public.hof_google_store_entitlements')) names(name)
  left join pg_catalog.pg_class c on c.oid=pg_catalog.to_regclass(names.name)
), signatures(signature) as (values
  ('public.hof_apply_apple_initial_entitlement(uuid,uuid,uuid,uuid,text,text,text,text,text,timestamp with time zone,boolean,timestamp with time zone)'),
  ('public.hof_claim_apple_initial_verification(uuid,uuid,text)'),
  ('public.hof_get_or_create_store_account(uuid)'),
  ('public.hof_bind_apple_subscription_owner(uuid,uuid,text,text,text)'),
  ('public.hof_reserve_native_purchase(uuid,uuid,text,text,text,text,text)'),
  ('public.hof_begin_native_purchase(uuid,uuid,text,uuid)'),
  ('public.hof_abandon_unstarted_native_purchase(uuid,uuid,text,uuid)'),
  ('public.hof_guard_native_purchase_reservation()'),
  ('public.hof_prepare_apple_entitlement_check(uuid,uuid,text,uuid,text)'),
  ('public.hof_apply_apple_entitlement(uuid,uuid,uuid,text,text,text,text,text,timestamp with time zone,boolean,timestamp with time zone)'),
  ('public.hof_effective_agent_subscription(uuid)'),
  ('public.hof_claim_packet_generation(uuid,uuid,text,uuid)'),
  ('public.hof_complete_packet_generation(uuid,text,uuid)'),
  ('public.hof_release_unrendered_packet(uuid,text,uuid)'),
  ('public.hof_packet_usage_summary(uuid)'),
  ('public.hof_claim_apple_purchase_recovery(uuid,uuid,text)'),
  ('public.hof_finish_apple_purchase_recovery(uuid,uuid,uuid)'),
  ('public.hof_get_google_subscription_owner(uuid,text,text)'),
  ('public.hof_bind_google_subscription_owner(uuid,uuid,uuid,text,text,text,text,text,text,text,text,timestamp with time zone)'),
  ('public.hof_prepare_google_purchase_check(uuid,uuid,text,text)'),
  ('public.hof_claim_google_acknowledgement(uuid,uuid,text,text,uuid,uuid,timestamp with time zone)'),
  ('public.hof_confirm_google_purchase_acknowledgement(uuid,uuid,text,text,uuid,uuid,timestamp with time zone)'),
  ('public.hof_finish_store_verification(uuid,uuid,uuid)'),
  ('public.hof_apply_google_entitlement(uuid,uuid,text,text,uuid,uuid,text,text,text,text,boolean,timestamp with time zone,boolean,timestamp with time zone)'),
  ('public.hof_google_purchase_recovery_context(uuid,uuid,text)'),
  ('public.hof_reserve_google_purchase_v2(uuid,uuid,text,text,text,text,text)'),
  ('public.hof_claim_google_initial_verification(uuid,uuid,text)'),
  ('public.hof_adopt_google_initial_check(uuid,uuid,text,uuid,text)'),
  ('public.hof_store_purchase_schema_snapshot()')
)
select jsonb_build_object('contract','hof-store-purchase-schema-v13',
  'legacyFields',(select jsonb_agg(jsonb_build_object('name',f.name,'exists',a.attnum is not null,
    'type',pg_catalog.format_type(a.atttypid,a.atttypmod),'notNull',a.attnotnull,
    'serviceSelect',case when a.attnum is null then false else pg_catalog.has_column_privilege(
      'service_role',a.attrelid,a.attnum,'SELECT') end) order by f.name)
    from (values ('role'),('plan'),('packet_limit'),('trial_ends_at'),('current_period_end'),
      ('cancel_at_period_end'),('cancel_at')) f(name)
    left join pg_catalog.pg_attribute a on a.attrelid=pg_catalog.to_regclass('public.hof_subscriptions')
      and a.attname=f.name and a.attnum>0 and not a.attisdropped),
  'tables',(select jsonb_agg(jsonb_build_object('name',target.name,'exists',target.oid is not null,
  'rls', case when target.oid is null then null else jsonb_build_object('enabled', target.relrowsecurity, 'forced', target.relforcerowsecurity) end,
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
    where a.attrelid = target.oid and a.attnum > 0 and not a.attisdropped
  ), '[]'::jsonb),
  'constraints', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', conname, 'type', contype, 'validated', convalidated,
      'definition', pg_catalog.pg_get_constraintdef(oid)
    ) order by conname)
    from pg_catalog.pg_constraint where conrelid = target.oid
  ), '[]'::jsonb),
  'indexes', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', c.relname, 'valid', i.indisvalid, 'ready', i.indisready,
      'definition', pg_catalog.pg_get_indexdef(i.indexrelid)
    ) order by c.relname)
    from pg_catalog.pg_index i join pg_catalog.pg_class c on c.oid = i.indexrelid
    where i.indrelid = target.oid
  ), '[]'::jsonb),
  'policies', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', polname, 'command', polcmd, 'permissive', polpermissive,
      'roles', (select jsonb_agg(case when r = 0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(r) end
                               order by r) from unnest(polroles) r),
      'using', pg_catalog.pg_get_expr(polqual, polrelid),
      'check', pg_catalog.pg_get_expr(polwithcheck, polrelid)
    ) order by polname)
    from pg_catalog.pg_policy where polrelid = target.oid
  ), '[]'::jsonb),
  'permissions', (
    select jsonb_object_agg(role_name, rights)
    from (
      select role_name, jsonb_object_agg(privilege, case when target.oid is not null
        then pg_catalog.has_table_privilege(role_name, target.oid, privilege)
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
      select case when grantee = 0 then 'PUBLIC' when grantee = target.relowner then 'TABLE_OWNER'
                  else pg_catalog.pg_get_userbyid(grantee) end role_name,
             privilege_type, is_grantable
      from pg_catalog.aclexplode(
        coalesce(target.relacl, pg_catalog.acldefault('r', target.relowner))) acl
    ) grants
  ), '[]'::jsonb),
  'publicGrants', coalesce((
    select jsonb_agg(jsonb_build_object('privilege', privilege_type, 'grantable', is_grantable)
                     order by privilege_type)
    from pg_catalog.aclexplode(
      coalesce(target.relacl, pg_catalog.acldefault('r', target.relowner))) acl where grantee = 0
  ), '[]'::jsonb)
  , 'triggers',coalesce((select jsonb_agg(jsonb_build_object('name',t.tgname,'enabled',t.tgenabled,
      'definition',pg_catalog.pg_get_triggerdef(t.oid)) order by t.tgname)
      from pg_catalog.pg_trigger t where t.tgrelid=target.oid and not t.tgisinternal),'[]'::jsonb)
  ) order by target.name) from targets target)
  , 'routines', (
    select jsonb_agg(jsonb_build_object(
      'name', names.signature,
      'arguments', pg_catalog.pg_get_function_identity_arguments(p.oid),
      'returns', pg_catalog.pg_get_function_result(p.oid),
      'language', (select lanname from pg_catalog.pg_language where oid=p.prolang),
      'securityDefiner', p.prosecdef, 'settings', p.proconfig,
      'volatility', p.provolatile, 'strict', p.proisstrict,
      'bodyMd5', pg_catalog.md5(p.prosrc),
      'permissions', jsonb_build_object(
        'anon', coalesce(pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE'),false),
        'authenticated', coalesce(pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE'),false),
        'service_role', coalesce(pg_catalog.has_function_privilege('service_role',p.oid,'EXECUTE'),false)),
      'grants', coalesce((select jsonb_agg(jsonb_build_object('role', role_name,
        'privilege', privilege_type, 'grantable', is_grantable) order by role_name, privilege_type)
        from (select case when grantee=0 then 'PUBLIC' when grantee=p.proowner then 'FUNCTION_OWNER'
                          else pg_catalog.pg_get_userbyid(grantee) end role_name, privilege_type, is_grantable
              from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner)))) rights), '[]'::jsonb)
    ) order by names.signature)
    from signatures names
    left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure(names.signature)
  )
  , 'routineOverloads',coalesce((select jsonb_agg(p.oid::pg_catalog.regprocedure::text order by p.oid::pg_catalog.regprocedure::text)
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public'
        and p.proname in (select split_part(split_part(signature,'(',1),'.',2) from signatures)
        and not exists(select 1 from signatures where pg_catalog.to_regprocedure(signature)=p.oid)),'[]'::jsonb)
  , 'snapshotPermissions',jsonb_build_object(
      'anon',pg_catalog.has_function_privilege('anon','public.hof_store_purchase_schema_snapshot()','EXECUTE'),
      'authenticated',pg_catalog.has_function_privilege('authenticated','public.hof_store_purchase_schema_snapshot()','EXECUTE'),
      'service_role',pg_catalog.has_function_privilege('service_role','public.hof_store_purchase_schema_snapshot()','EXECUTE'))
);
$schema$;
revoke all on function public.hof_store_purchase_schema_snapshot() from public,anon,authenticated;
grant execute on function public.hof_store_purchase_schema_snapshot() to service_role;
commit;
