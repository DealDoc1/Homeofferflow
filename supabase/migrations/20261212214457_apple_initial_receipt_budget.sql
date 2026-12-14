-- Bound an unbound initial Apple receipt before signature/OCSP/provider HTTP.
begin;
create function public.hof_claim_apple_initial_verification(p_owner uuid,p_intent uuid,p_request_hash text)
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
   raise exception 'Invalid initial Apple check' using errcode='22023';end if;
 -- Same order and keys as existing Apple/Google recovery/initial verification.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.apple-recovery-budget.v1',0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
 select r.* into n from public.hof_native_purchase_reservations r
   join public.hof_subscription_checkout_intents s on s.id=r.intent_id and s.owner_id=r.owner_id
   where r.owner_id=p_owner and r.intent_id=p_intent and r.request_hash=p_request_hash and r.store='apple'
   and r.google_base_plan_id is null and r.started_at is not null and r.abandoned_at is null
   and s.closed_at is null and s.stripe_session_id is null;
 if not found then raise exception 'Started Apple reservation required' using errcode='55000';end if;
 select * into parent from public.hof_subscription_checkout_intents where id=p_intent;
 select * into a from public.hof_store_accounts where owner_id=p_owner and app_account_token=n.app_account_token;
 if not found then raise exception 'Owned Apple account required' using errcode='55000';end if;
 stamp:=pg_catalog.clock_timestamp();
 hour_start:=pg_catalog.date_trunc('hour',stamp at time zone 'UTC') at time zone 'UTC';
 select * into lease from public.hof_store_verification_leases where owner_id=p_owner;
 if found and ((lease.finished_at is null and lease.lease_until>stamp) or lease.next_allowed_at>stamp) then
   return pg_catalog.jsonb_build_object('appleInitialCheckVersion',1,'claimed',false);end if;
 if exists(select 1 from public.hof_store_verification_windows where window_start=hour_start
   and ((scope_key='workspace' and attempts>=30) or (scope_key='owner:'||p_owner::text and attempts>=4))) then
   return pg_catalog.jsonb_build_object('appleInitialCheckVersion',1,'claimed',false);end if;
 delete from public.hof_store_verification_windows where window_start<hour_start-interval '2 days';
 insert into public.hof_store_verification_windows(scope_key,window_start,attempts)
   values('workspace',hour_start,1),('owner:'||p_owner::text,hour_start,1)
   on conflict(scope_key,window_start) do update set attempts=public.hof_store_verification_windows.attempts+1;
 insert into public.hof_store_verification_leases(owner_id,intent_id,lease_token,started_at,lease_until,next_allowed_at)
   values(p_owner,p_intent,token,stamp,stamp+interval '4 minutes',stamp+interval '1 minute')
   on conflict(owner_id) do update set intent_id=excluded.intent_id,lease_token=excluded.lease_token,
     started_at=excluded.started_at,lease_until=excluded.lease_until,next_allowed_at=excluded.next_allowed_at,finished_at=null;
 return pg_catalog.jsonb_build_object('appleInitialCheckVersion',1,'claimed',true,'userId',p_owner,
   'intentId',p_intent,'requestHash',n.request_hash,'appAccountToken',a.app_account_token,'accountCreatedAt',a.created_at,
   'environment',n.environment,'productId',n.product_id,'billing',n.billing,
   'reservationCreatedAt',parent.created_at,'reservationExpiresAt',parent.expires_at,'reservationStartedAt',n.started_at,
   'leaseToken',token,'checkStartedAt',stamp,'leaseUntil',stamp+interval '4 minutes');
end;
$$;
revoke all on function public.hof_claim_apple_initial_verification(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.hof_claim_apple_initial_verification(uuid,uuid,text) to service_role;
commit;
