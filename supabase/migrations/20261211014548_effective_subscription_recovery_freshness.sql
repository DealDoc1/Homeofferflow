-- Match read-only purchase discovery to the existing global purchase guard.
-- A stale ended observation is not current permission to start another charge.
create or replace function public.hof_effective_agent_subscription(p_owner uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  legacy jsonb;
  e public.hof_store_entitlements%rowtype;
  active_store boolean;
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid then
    raise exception 'Invalid subscription owner' using errcode='22023';
  end if;
  if (select count(*) from (select 1 from public.hof_subscriptions where user_id=p_owner limit 2) rows)>1 then
    raise exception 'Current subscription could not be confirmed' using errcode='55000';
  end if;
  select pg_catalog.jsonb_build_object('role',role,'plan',plan,'status',status,'packet_limit',packet_limit,
    'trial_ends_at',trial_ends_at,'current_period_end',current_period_end,
    'cancel_at_period_end',cancel_at_period_end,'cancel_at',cancel_at) into legacy
    from public.hof_subscriptions where user_id=p_owner;
  select * into e from public.hof_store_entitlements where owner_id=p_owner and environment='Production';
  active_store:=coalesce(e.state in ('active','grace_period') and e.valid_until>pg_catalog.statement_timestamp(),false);
  if legacy->>'status'='free_admin' then
    return pg_catalog.jsonb_build_object('effectiveSubscriptionVersion',1,'userId',p_owner,'source','legacy','subscription',legacy,'verificationRequired',false);
  end if;
  if active_store then
    if legacy->>'status' in ('active','trialing') then
      raise exception 'Multiple billing sources require recovery' using errcode='55000';
    end if;
    return pg_catalog.jsonb_build_object('effectiveSubscriptionVersion',1,'userId',p_owner,'source','apple',
      'verificationRequired',false,'subscription',pg_catalog.jsonb_build_object('role','agent','plan','agent_starter_'||e.billing,
        'status','active','packet_limit',10,'trial_ends_at',null,'current_period_end',e.valid_until,
        'cancel_at_period_end',not e.auto_renew_enabled,'cancel_at',case when e.auto_renew_enabled then null else e.valid_until end));
  end if;
  return pg_catalog.jsonb_build_object('effectiveSubscriptionVersion',1,'userId',p_owner,
    'source',case when legacy is null then 'none' else 'legacy' end,'subscription',legacy,
    'verificationRequired',coalesce(e.state in ('checking','active','grace_period','billing_retry')
      or (e.state in ('expired','revoked','superseded') and e.checked_at<pg_catalog.statement_timestamp()-interval '2 minutes'),false));
end;
$$;
