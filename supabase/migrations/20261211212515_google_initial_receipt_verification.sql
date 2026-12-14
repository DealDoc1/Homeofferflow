-- Initial unbound receipt gets the same budget/lease as owned recovery, before HTTP.
begin;
create function public.hof_claim_google_initial_verification(p_owner uuid,p_intent uuid,p_request_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 n public.hof_native_purchase_reservations%rowtype;
 a public.hof_store_accounts%rowtype;
 parent public.hof_subscription_checkout_intents%rowtype;
 lease public.hof_store_verification_leases%rowtype;
 stamp timestamptz; hour_start timestamptz; token uuid:=pg_catalog.gen_random_uuid();
begin
 if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid or p_intent is null
   or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$' then
   raise exception 'Invalid initial Google check' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.apple-recovery-budget.v1',0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
 select r.* into n from public.hof_native_purchase_reservations r
   join public.hof_subscription_checkout_intents s on s.id=r.intent_id and s.owner_id=r.owner_id
   where r.owner_id=p_owner and r.intent_id=p_intent and r.request_hash=p_request_hash and r.store='google'
   and r.google_base_plan_id is not null and r.started_at is not null and r.abandoned_at is null
   and s.closed_at is null and s.stripe_session_id is null;
 if not found then raise exception 'Started Google reservation required' using errcode='55000';end if;
 select * into parent from public.hof_subscription_checkout_intents where id=p_intent;
 select * into a from public.hof_store_accounts where owner_id=p_owner and app_account_token=n.app_account_token;
 if not found then raise exception 'Owned Google account required' using errcode='55000';end if;
 stamp:=pg_catalog.clock_timestamp();
 hour_start:=pg_catalog.date_trunc('hour',stamp at time zone 'UTC') at time zone 'UTC';
 select * into lease from public.hof_store_verification_leases where owner_id=p_owner;
 if found and ((lease.finished_at is null and lease.lease_until>stamp) or lease.next_allowed_at>stamp) then
   return pg_catalog.jsonb_build_object('googleInitialCheckVersion',1,'claimed',false);end if;
 if exists(select 1 from public.hof_store_verification_windows where window_start=hour_start
   and ((scope_key='workspace' and attempts>=30) or (scope_key='owner:'||p_owner::text and attempts>=4))) then
   return pg_catalog.jsonb_build_object('googleInitialCheckVersion',1,'claimed',false);end if;
 delete from public.hof_store_verification_windows where window_start<hour_start-interval '2 days';
 insert into public.hof_store_verification_windows(scope_key,window_start,attempts)
   values('workspace',hour_start,1),('owner:'||p_owner::text,hour_start,1)
   on conflict(scope_key,window_start) do update set attempts=public.hof_store_verification_windows.attempts+1;
 insert into public.hof_store_verification_leases(owner_id,intent_id,lease_token,started_at,lease_until,next_allowed_at)
   values(p_owner,p_intent,token,stamp,stamp+interval '4 minutes',stamp+interval '1 minute')
   on conflict(owner_id) do update set intent_id=excluded.intent_id,lease_token=excluded.lease_token,
     started_at=excluded.started_at,lease_until=excluded.lease_until,next_allowed_at=excluded.next_allowed_at,finished_at=null;
 return pg_catalog.jsonb_build_object('googleInitialCheckVersion',1,'claimed',true,'userId',p_owner,
   'intentId',p_intent,'requestHash',n.request_hash,'appAccountToken',a.app_account_token,'accountCreatedAt',a.created_at,
   'environment',n.environment,'productId',n.product_id,'basePlanId',n.google_base_plan_id,'billing',n.billing,
   'reservationCreatedAt',parent.created_at,'reservationExpiresAt',parent.expires_at,'reservationStartedAt',n.started_at,
   'leaseToken',token,'checkStartedAt',stamp,'leaseUntil',stamp+interval '4 minutes');
end;
$$;

-- Adopt, do not replace, the first lease after the real provider proof was bound.
create function public.hof_adopt_google_initial_check(p_owner uuid,p_intent uuid,p_request_hash text,p_lease_token uuid,p_token_sha256 text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 n public.hof_native_purchase_reservations%rowtype;
 lease public.hof_store_verification_leases%rowtype;
 b public.hof_google_subscription_owners%rowtype;
 ack public.hof_google_purchase_acknowledgements%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
 select * into n from public.hof_native_purchase_reservations where owner_id=p_owner and intent_id=p_intent
   and request_hash=p_request_hash and store='google' and google_base_plan_id is not null
   and started_at is not null and abandoned_at is null;
 if not found or not exists(select 1 from public.hof_subscription_checkout_intents where id=p_intent and owner_id=p_owner
   and stripe_session_id is null and closed_at is null) then
   raise exception 'Started Google reservation required' using errcode='55000';end if;
 select * into lease from public.hof_store_verification_leases where owner_id=p_owner and intent_id=p_intent
   and lease_token=p_lease_token and finished_at is null and lease_until>pg_catalog.clock_timestamp();
 if not found then raise exception 'Current initial Google lease required' using errcode='55000';end if;
 select * into b from public.hof_google_subscription_owners where owner_id=p_owner and intent_id=p_intent
   and environment=n.environment and purchase_token_sha256=p_token_sha256 and app_account_token=n.app_account_token
   and first_product_id=n.product_id and first_base_plan_id=n.google_base_plan_id and first_billing=n.billing;
 if not found then raise exception 'Owned reserved Google plan required' using errcode='55000';end if;
 insert into public.hof_google_purchase_acknowledgements(environment,purchase_token_sha256,owner_id,app_account_token,
   intent_id,check_nonce,check_started_at)
   values(n.environment,p_token_sha256,p_owner,n.app_account_token,p_intent,p_lease_token,lease.started_at)
   on conflict(environment,purchase_token_sha256) do update set check_nonce=excluded.check_nonce,
     check_started_at=excluded.check_started_at
   where public.hof_google_purchase_acknowledgements.owner_id=p_owner
     and public.hof_google_purchase_acknowledgements.intent_id=p_intent returning * into ack;
 if not found then raise exception 'Owned Google check required' using errcode='55000';end if;
 return pg_catalog.jsonb_build_object('googlePurchaseCheckVersion',1,'claimed',true,'userId',p_owner,
   'intentId',p_intent,'appAccountToken',n.app_account_token,'environment',n.environment,'purchaseTokenSha256',p_token_sha256,
   'leaseToken',p_lease_token,'checkNonce',p_lease_token,'checkStartedAt',lease.started_at,'leaseUntil',lease.lease_until,
   'acknowledgedAt',ack.acknowledged_at);
end;
$$;
revoke all on function public.hof_claim_google_initial_verification(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.hof_adopt_google_initial_check(uuid,uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.hof_claim_google_initial_verification(uuid,uuid,text) to service_role;
grant execute on function public.hof_adopt_google_initial_check(uuid,uuid,text,uuid,text) to service_role;

create or replace function public.hof_claim_google_acknowledgement(p_owner uuid,p_intent uuid,p_environment text,p_token_sha256 text,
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
  -- Do not issue a provider write when initial fulfillment is already known to conflict.
  perform 1 from public.hof_subscriptions where user_id=p_owner order by id for update;
  if exists(select 1 from public.hof_subscription_checkout_intents where id=p_intent and closed_at is null)
    and ((select count(*) from (select 1 from public.hof_subscriptions where user_id=p_owner limit 2) rows)>1
      or exists(select 1 from public.hof_subscriptions where user_id=p_owner
        and (status is null or status not in ('beta','canceled','incomplete_expired')))
      or exists(select 1 from public.hof_store_entitlements where owner_id=p_owner and environment='Production'
        and (state not in ('expired','revoked','superseded') or checked_at is null or checked_at<stamp-interval '2 minutes'))
      or exists(select 1 from public.hof_google_store_entitlements where owner_id=p_owner and environment='Production'
        and intent_id<>p_intent and (state not in ('expired','pending_canceled') or checked_at<stamp-interval '2 minutes'))) then
    raise exception 'Existing billing source requires recovery' using errcode='55000';end if;
  issued:=item.acknowledged_at is null and item.attempted_check_nonce is distinct from p_check_nonce;
  if issued then
    update public.hof_google_purchase_acknowledgements set attempted_check_nonce=p_check_nonce,attempt_started_at=stamp
      where environment=p_environment and purchase_token_sha256=p_token_sha256;
  end if;
  return pg_catalog.jsonb_build_object('googleAcknowledgementVersion',1,'issued',issued,'userId',p_owner,
    'intentId',p_intent,'environment',p_environment,'purchaseTokenSha256',p_token_sha256,'checkNonce',p_check_nonce);
end;
$$;
commit;
