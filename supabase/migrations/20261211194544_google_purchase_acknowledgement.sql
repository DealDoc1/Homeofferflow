-- Durable server-only Google checks. No provider call, entitlement or financial close.
begin;
create table public.hof_google_purchase_acknowledgements (
  environment text not null,
  purchase_token_sha256 text not null,
  owner_id uuid not null,
  app_account_token uuid not null,
  intent_id uuid not null,
  check_nonce uuid not null check(check_nonce<>'00000000-0000-0000-0000-000000000000'::uuid),
  check_started_at timestamptz not null check(isfinite(check_started_at)),
  attempted_check_nonce uuid,
  attempt_started_at timestamptz,
  acknowledged_at timestamptz,
  primary key(environment,purchase_token_sha256),
  foreign key(environment,purchase_token_sha256,owner_id,app_account_token)
    references public.hof_google_subscription_owners(environment,purchase_token_sha256,owner_id,app_account_token),
  foreign key(intent_id,owner_id) references public.hof_native_purchase_reservations(intent_id,owner_id),
  check((attempted_check_nonce is null)=(attempt_started_at is null)),
  check(attempted_check_nonce is null or attempted_check_nonce<>'00000000-0000-0000-0000-000000000000'::uuid),
  check(attempt_started_at is null or isfinite(attempt_started_at)),
  check(acknowledged_at is null or isfinite(acknowledged_at))
);
alter table public.hof_google_purchase_acknowledgements enable row level security;
revoke all on public.hof_google_purchase_acknowledgements from public,anon,authenticated,service_role;
grant select,insert on public.hof_google_purchase_acknowledgements to service_role;
grant update(check_nonce,check_started_at,attempted_check_nonce,attempt_started_at,acknowledged_at)
  on public.hof_google_purchase_acknowledgements to service_role;

create function public.hof_prepare_google_purchase_check(p_owner uuid,p_intent uuid,p_environment text,p_token_sha256 text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  n public.hof_native_purchase_reservations%rowtype;
  binding public.hof_google_subscription_owners%rowtype;
  previous public.hof_google_purchase_acknowledgements%rowtype;
  lease public.hof_store_verification_leases%rowtype;
  stamp timestamptz;
  hour_start timestamptz;
  token uuid:=pg_catalog.gen_random_uuid();
  nonce uuid:=pg_catalog.gen_random_uuid();
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid
    or p_intent is null or p_environment is null or p_environment not in ('Production','Sandbox')
    or p_token_sha256 is null or p_token_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid Google purchase check' using errcode='22023';end if;
  -- Share the existing global budget, including its historical Apple lock name.
  -- Lock order is budget then owner; no owner-locked path requests budget later.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.apple-recovery-budget.v1',0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  select * into binding from public.hof_google_subscription_owners where owner_id=p_owner
    and environment=p_environment and purchase_token_sha256=p_token_sha256 and intent_id=p_intent;
  if not found then raise exception 'Owned Google purchase is required' using errcode='55000';end if;
  select * into n from public.hof_native_purchase_reservations where owner_id=p_owner and intent_id=p_intent
    and store='google' and environment=p_environment and app_account_token=binding.app_account_token
    and started_at is not null and abandoned_at is null;
  if not found or not exists(select 1 from public.hof_subscription_checkout_intents
    where id=p_intent and owner_id=p_owner and stripe_session_id is null
      and (closed_at is null or close_reason='store_verified_complete')) then
    raise exception 'Owned Google purchase is required' using errcode='55000';end if;
  stamp:=pg_catalog.clock_timestamp();
  hour_start:=pg_catalog.date_trunc('hour',stamp at time zone 'UTC') at time zone 'UTC';
  select * into lease from public.hof_store_verification_leases where owner_id=p_owner;
  if found and ((lease.finished_at is null and lease.lease_until>stamp) or lease.next_allowed_at>stamp) then
    return pg_catalog.jsonb_build_object('googlePurchaseCheckVersion',1,'claimed',false);end if;
  if exists(select 1 from public.hof_store_verification_windows where window_start=hour_start
    and ((scope_key='workspace' and attempts>=30) or (scope_key='owner:'||p_owner::text and attempts>=4))) then
    return pg_catalog.jsonb_build_object('googlePurchaseCheckVersion',1,'claimed',false);end if;
  delete from public.hof_store_verification_windows where window_start<hour_start-interval '2 days';
  insert into public.hof_store_verification_windows(scope_key,window_start,attempts)
    values('workspace',hour_start,1),('owner:'||p_owner::text,hour_start,1)
    on conflict(scope_key,window_start) do update set attempts=public.hof_store_verification_windows.attempts+1;
  insert into public.hof_store_verification_leases(owner_id,intent_id,lease_token,started_at,lease_until,next_allowed_at)
    values(p_owner,p_intent,token,stamp,stamp+interval '4 minutes',stamp+interval '1 minute')
    on conflict(owner_id) do update set intent_id=excluded.intent_id,lease_token=excluded.lease_token,
      started_at=excluded.started_at,lease_until=excluded.lease_until,next_allowed_at=excluded.next_allowed_at,finished_at=null;
  insert into public.hof_google_purchase_acknowledgements(environment,purchase_token_sha256,owner_id,app_account_token,
    intent_id,check_nonce,check_started_at)
    values(p_environment,p_token_sha256,p_owner,binding.app_account_token,p_intent,nonce,stamp)
    on conflict(environment,purchase_token_sha256) do update set check_nonce=excluded.check_nonce,
      check_started_at=excluded.check_started_at returning * into previous;
  return pg_catalog.jsonb_build_object('googlePurchaseCheckVersion',1,'claimed',true,'userId',p_owner,
    'intentId',p_intent,'appAccountToken',binding.app_account_token,'environment',p_environment,
    'purchaseTokenSha256',p_token_sha256,'leaseToken',token,'leaseUntil',stamp+interval '4 minutes',
    'checkNonce',nonce,'checkStartedAt',stamp,'acknowledgedAt',previous.acknowledged_at);
end;
$$;

create function public.hof_claim_google_acknowledgement(p_owner uuid,p_intent uuid,p_environment text,p_token_sha256 text,
  p_check_nonce uuid,p_lease_token uuid,p_checked_at timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item public.hof_google_purchase_acknowledgements%rowtype; stamp timestamptz; issued boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  stamp:=pg_catalog.clock_timestamp();
  select * into item from public.hof_google_purchase_acknowledgements where owner_id=p_owner and intent_id=p_intent
    and environment=p_environment and purchase_token_sha256=p_token_sha256 and check_nonce=p_check_nonce;
  if not found or p_checked_at is null or not isfinite(p_checked_at) or p_checked_at<stamp-interval '2 minutes'
    or p_checked_at>stamp+interval '5 seconds' or p_checked_at<item.check_started_at-interval '5 seconds'
    or not exists(select 1 from public.hof_store_verification_leases where owner_id=p_owner and intent_id=p_intent
      and lease_token=p_lease_token and finished_at is null and lease_until>stamp
      and started_at=item.check_started_at)
    or not exists(select 1 from public.hof_native_purchase_reservations where intent_id=p_intent and owner_id=p_owner
      and store='google' and environment=p_environment and started_at is not null and abandoned_at is null)
    or not exists(select 1 from public.hof_subscription_checkout_intents where id=p_intent and owner_id=p_owner
      and stripe_session_id is null and (closed_at is null or close_reason='store_verified_complete')) then
    raise exception 'Fresh owned Google check is required' using errcode='55000';end if;
  issued:=item.acknowledged_at is null and item.attempted_check_nonce is distinct from p_check_nonce;
  if issued then
    update public.hof_google_purchase_acknowledgements set attempted_check_nonce=p_check_nonce,attempt_started_at=stamp
      where environment=p_environment and purchase_token_sha256=p_token_sha256;
  end if;
  return pg_catalog.jsonb_build_object('googleAcknowledgementVersion',1,'issued',issued,'userId',p_owner,
    'intentId',p_intent,'environment',p_environment,'purchaseTokenSha256',p_token_sha256,'checkNonce',p_check_nonce);
end;
$$;

-- Only the server coordinator may call this after fresh subscriptionsv2.get says ACKNOWLEDGED.
-- A successful POST or an earlier local attempt is never proof of acknowledgement.
create function public.hof_confirm_google_purchase_acknowledgement(p_owner uuid,p_intent uuid,p_environment text,p_token_sha256 text,
  p_check_nonce uuid,p_lease_token uuid,p_checked_at timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item public.hof_google_purchase_acknowledgements%rowtype; stamp timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  stamp:=pg_catalog.clock_timestamp();
  select * into item from public.hof_google_purchase_acknowledgements where owner_id=p_owner and intent_id=p_intent
    and environment=p_environment and purchase_token_sha256=p_token_sha256 and check_nonce=p_check_nonce;
  if not found or p_checked_at is null or not isfinite(p_checked_at) or p_checked_at<stamp-interval '2 minutes'
    or p_checked_at>stamp+interval '5 seconds' or p_checked_at<item.check_started_at-interval '5 seconds'
    or not exists(select 1 from public.hof_store_verification_leases where owner_id=p_owner and intent_id=p_intent
      and lease_token=p_lease_token and finished_at is null and lease_until>stamp
      and started_at=item.check_started_at)
    or not exists(select 1 from public.hof_native_purchase_reservations where intent_id=p_intent and owner_id=p_owner
      and store='google' and environment=p_environment and started_at is not null and abandoned_at is null)
    or not exists(select 1 from public.hof_subscription_checkout_intents where id=p_intent and owner_id=p_owner
      and stripe_session_id is null and (closed_at is null or close_reason='store_verified_complete')) then
    raise exception 'Fresh owned Google check is required' using errcode='55000';end if;
  update public.hof_google_purchase_acknowledgements set acknowledged_at=coalesce(acknowledged_at,p_checked_at)
    where environment=p_environment and purchase_token_sha256=p_token_sha256 returning * into item;
  return pg_catalog.jsonb_build_object('googleAcknowledgementVersion',1,'confirmed',true,'userId',p_owner,
    'intentId',p_intent,'environment',p_environment,'purchaseTokenSha256',p_token_sha256,'checkNonce',p_check_nonce,
    'acknowledgedAt',item.acknowledged_at,'checkedAt',p_checked_at);
end;
$$;

create function public.hof_finish_store_verification(p_owner uuid,p_intent uuid,p_lease_token uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare changed integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  update public.hof_store_verification_leases set finished_at=pg_catalog.clock_timestamp()
    where owner_id=p_owner and intent_id=p_intent and lease_token=p_lease_token and finished_at is null;
  get diagnostics changed=row_count;
  return changed=1;
end;
$$;
revoke all on function public.hof_prepare_google_purchase_check(uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.hof_claim_google_acknowledgement(uuid,uuid,text,text,uuid,uuid,timestamptz) from public,anon,authenticated;
revoke all on function public.hof_confirm_google_purchase_acknowledgement(uuid,uuid,text,text,uuid,uuid,timestamptz) from public,anon,authenticated;
revoke all on function public.hof_finish_store_verification(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.hof_prepare_google_purchase_check(uuid,uuid,text,text) to service_role;
grant execute on function public.hof_claim_google_acknowledgement(uuid,uuid,text,text,uuid,uuid,timestamptz) to service_role;
grant execute on function public.hof_confirm_google_purchase_acknowledgement(uuid,uuid,text,text,uuid,uuid,timestamptz) to service_role;
grant execute on function public.hof_finish_store_verification(uuid,uuid,uuid) to service_role;
commit;
