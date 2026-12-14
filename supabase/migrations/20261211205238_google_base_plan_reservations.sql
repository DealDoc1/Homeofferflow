-- Exact immutable Google base plan. Legacy native v1 rows keep NULL/default shape.
begin;
alter table public.hof_native_purchase_reservations add column google_base_plan_id text,
  add constraint hof_native_google_base_plan check(google_base_plan_id is null or
    (store='google' and google_base_plan_id ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'));

create or replace function public.hof_guard_native_purchase_reservation()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if row(new.intent_id,new.owner_id,new.request_hash,new.app_account_token,new.store,new.environment,new.product_id,new.billing,new.created_at,new.google_base_plan_id)
    is distinct from row(old.intent_id,old.owner_id,old.request_hash,old.app_account_token,old.store,old.environment,old.product_id,old.billing,old.created_at,old.google_base_plan_id)
    or (old.started_at is not null and new.started_at is distinct from old.started_at)
    or (old.abandoned_at is not null and new.abandoned_at is distinct from old.abandoned_at) then
    raise exception 'Native purchase identity and effect markers are immutable' using errcode='55000';
  end if;
  return new;
end;
$$;

create function public.hof_reserve_google_purchase_v2(p_owner uuid,p_app_account_token uuid,
  p_environment text,p_product_id text,p_base_plan_id text,p_billing text,p_request_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  shared jsonb;
  item public.hof_native_purchase_reservations%rowtype;
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid
    or p_app_account_token is null or p_app_account_token='00000000-0000-0000-0000-000000000000'::uuid
    or p_environment is null or p_environment not in ('Production','Sandbox')
    or p_product_id is null or p_product_id !~ '^[a-z0-9][a-z0-9_.]{0,39}$'
    or p_base_plan_id is null or p_base_plan_id !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'
    or p_billing is null or p_billing not in ('monthly','annual')
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid native purchase reservation' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  if (select count(*) from (select 1 from public.hof_subscriptions where user_id=p_owner limit 2) limited)>1
    or exists(select 1 from public.hof_subscriptions where user_id=p_owner and
      (status is null or status not in ('active','trialing','free_admin','past_due','incomplete','unpaid','paused','beta','canceled','incomplete_expired'))) then
    raise exception 'Current subscription could not be confirmed' using errcode='55000';
  end if;
  if not exists(select 1 from public.hof_store_accounts where owner_id=p_owner and app_account_token=p_app_account_token) then
    raise exception 'Store account could not be confirmed' using errcode='42501';
  end if;
  shared := public.hof_reserve_subscription_checkout(p_owner,p_request_hash);
  if shared->>'requestHash'<>p_request_hash or shared->>'sessionId' is not null then
    raise exception 'Existing purchase requires recovery' using errcode='55000';
  end if;
  select * into item from public.hof_native_purchase_reservations where intent_id=(shared->>'intentId')::uuid;
  if not found then
    if (shared->>'created')::boolean is not true then
      raise exception 'Existing purchase requires recovery' using errcode='55000';
    end if;
    insert into public.hof_native_purchase_reservations(intent_id,owner_id,request_hash,app_account_token,store,environment,product_id,billing,google_base_plan_id)
      values((shared->>'intentId')::uuid,p_owner,p_request_hash,p_app_account_token,'google',p_environment,p_product_id,p_billing,p_base_plan_id)
      returning * into item;
  end if;
  if item.owner_id<>p_owner or item.request_hash<>p_request_hash or item.app_account_token<>p_app_account_token
    or item.store<>'google' or item.environment<>p_environment or item.product_id<>p_product_id or item.billing<>p_billing
    or item.google_base_plan_id is distinct from p_base_plan_id or item.abandoned_at is not null then
    raise exception 'Existing purchase requires recovery' using errcode='55000';
  end if;
  return pg_catalog.jsonb_build_object('nativePurchaseReservationVersion',2,'intentId',item.intent_id,
    'userId',item.owner_id,'requestHash',item.request_hash,'appAccountToken',item.app_account_token,
    'store',item.store,'environment',item.environment,'productId',item.product_id,'billing',item.billing,'basePlanId',item.google_base_plan_id,
    'createdAt',shared->>'createdAt','expiresAt',shared->>'expiresAt','startedAt',item.started_at,'created',(shared->>'created')::boolean);
end;
$$;

revoke all on function public.hof_reserve_google_purchase_v2(uuid,uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.hof_reserve_google_purchase_v2(uuid,uuid,text,text,text,text,text) to service_role;

create or replace function public.hof_bind_google_subscription_owner(p_owner uuid,p_intent uuid,p_app_account_token uuid,
  p_environment text,p_token_sha256 text,p_linked_sha256 text,p_product text,p_base_plan text,p_billing text,
  p_key_id text,p_ciphertext text,p_observed_at timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  n public.hof_native_purchase_reservations%rowtype;
  existing public.hof_google_subscription_owners%rowtype;
  stamp timestamptz;
  did_create boolean:=false;
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid
    or p_intent is null or p_app_account_token is null
    or p_environment is null or p_environment not in ('Production','Sandbox')
    or p_token_sha256 is null or p_token_sha256 !~ '^[a-f0-9]{64}$'
    or (p_linked_sha256 is not null and (p_linked_sha256 !~ '^[a-f0-9]{64}$' or p_linked_sha256=p_token_sha256))
    or p_product is null or p_product !~ '^[a-z0-9][a-z0-9_.]{0,39}$'
    or p_base_plan is null or p_base_plan !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'
    or p_billing is null or p_billing not in ('monthly','annual')
    or p_key_id is null or p_key_id !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'
    or p_ciphertext is null or pg_catalog.length(p_ciphertext) not between 63 and 5520 or p_ciphertext !~ '^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$'
    or p_observed_at is null or not pg_catalog.isfinite(p_observed_at) then
    raise exception 'Invalid Google purchase identity' using errcode='22023';end if;
  -- Same owner lock as every checkout; then one token lock across owners.
  -- Linked rows are immutable and only read: never acquire another owner lock.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.google-owner.v1:'||p_environment||':'||p_token_sha256,0));
  stamp:=pg_catalog.clock_timestamp();
  if p_observed_at>stamp+interval '5 seconds' or p_observed_at<stamp-interval '2 minutes' then
    raise exception 'A current Google observation is required' using errcode='55000';end if;
  select * into n from public.hof_native_purchase_reservations where intent_id=p_intent and owner_id=p_owner
    and app_account_token=p_app_account_token and store='google' and environment=p_environment
    and product_id=p_product and billing=p_billing and started_at is not null and abandoned_at is null
    and (google_base_plan_id is null or google_base_plan_id=p_base_plan);
  if not found or p_observed_at<n.started_at-interval '5 seconds' then
    raise exception 'Owned Google purchase requires recovery' using errcode='55000';end if;
  if not exists(select 1 from public.hof_subscription_checkout_intents where id=p_intent and owner_id=p_owner
    and stripe_session_id is null and (closed_at is null or close_reason='store_verified_complete')) then
    raise exception 'Owned Google purchase requires recovery' using errcode='55000';end if;
  select * into existing from public.hof_google_subscription_owners where environment=p_environment and purchase_token_sha256=p_token_sha256;
  if found then
    if existing.owner_id<>p_owner or existing.app_account_token<>p_app_account_token or existing.intent_id<>p_intent
      or existing.linked_purchase_token_sha256 is distinct from p_linked_sha256 then
      raise exception 'Google purchase belongs to another saved context' using errcode='42501';end if;
  else
    if p_linked_sha256 is not null and not exists(select 1 from public.hof_google_subscription_owners
      where environment=p_environment and purchase_token_sha256=p_linked_sha256 and owner_id=p_owner and app_account_token=p_app_account_token) then
      raise exception 'Linked Google ownership could not be confirmed' using errcode='42501';end if;
    insert into public.hof_google_subscription_owners(environment,purchase_token_sha256,owner_id,app_account_token,
      intent_id,linked_purchase_token_sha256,encryption_key_id,token_ciphertext,first_product_id,first_base_plan_id,first_billing,first_observed_at)
      values(p_environment,p_token_sha256,p_owner,p_app_account_token,p_intent,p_linked_sha256,p_key_id,p_ciphertext,p_product,p_base_plan,p_billing,p_observed_at);
    did_create:=true;
  end if;
  return public.hof_get_google_subscription_owner(p_owner,p_environment,p_token_sha256)||pg_catalog.jsonb_build_object('created',did_create);
end;
$$;

create or replace function public.hof_apply_google_entitlement(p_owner uuid,p_intent uuid,p_environment text,p_token_sha256 text,
  p_check_nonce uuid,p_lease_token uuid,p_product text,p_base_plan text,p_billing text,p_state text,
  p_acknowledged boolean,p_valid_until timestamptz,p_auto_renew boolean,p_checked_at timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  n public.hof_native_purchase_reservations%rowtype;
  parent public.hof_subscription_checkout_intents%rowtype;
  binding public.hof_google_subscription_owners%rowtype;
  verification public.hof_google_purchase_acknowledgements%rowtype;
  e public.hof_google_store_entitlements%rowtype;
  proof text;
  stamp timestamptz;
  did_apply boolean:=false;
begin
  if p_owner is null or p_environment is null or p_environment not in ('Production','Sandbox')
    or p_state is null or p_state not in ('pending','active','paused','grace_period','on_hold','canceled','expired','pending_canceled')
    or p_token_sha256 is null or p_token_sha256 !~ '^[a-f0-9]{64}$'
    or p_product is null or p_product !~ '^[a-z0-9][a-z0-9_.]{0,39}$'
    or p_base_plan is null or p_base_plan !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'
    or p_billing is null or p_billing not in ('monthly','annual') or p_acknowledged is null or p_auto_renew is null
    or p_checked_at is null or not isfinite(p_checked_at)
    or (p_state in ('active','grace_period','canceled') and (p_valid_until is null or not isfinite(p_valid_until) or p_valid_until<=p_checked_at))
    or (p_state not in ('active','grace_period','canceled') and p_valid_until is not null)
    or (p_state='active' and not p_auto_renew) or (p_state='canceled' and p_auto_renew) then
    raise exception 'Invalid verified Google status' using errcode='22023';end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  -- Same order as packet mutation. Stripe updates cannot race a checked legacy row.
  perform 1 from public.hof_subscriptions where user_id=p_owner order by id for update;
  select * into n from public.hof_native_purchase_reservations where intent_id=p_intent and owner_id=p_owner
    and store='google' and environment=p_environment and started_at is not null and abandoned_at is null
    and (google_base_plan_id is null or google_base_plan_id=p_base_plan);
  if not found then raise exception 'Owned Google purchase required' using errcode='55000';end if;
  select * into binding from public.hof_google_subscription_owners where environment=p_environment and purchase_token_sha256=p_token_sha256
    and owner_id=p_owner and app_account_token=n.app_account_token and intent_id=p_intent;
  if not found or binding.first_product_id<>p_product or binding.first_base_plan_id<>p_base_plan or binding.first_billing<>p_billing then
    raise exception 'Owned Google plan required' using errcode='55000';end if;
  select * into parent from public.hof_subscription_checkout_intents where id=p_intent and owner_id=p_owner
    and stripe_session_id is null and (closed_at is null or close_reason='store_verified_complete');
  if not found then raise exception 'Current Google purchase required' using errcode='55000';end if;
  select * into e from public.hof_google_store_entitlements where owner_id=p_owner and environment=p_environment;
  proof:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_array(
    p_owner,p_intent,p_environment,p_token_sha256,p_product,p_base_plan,p_billing,p_state,p_acknowledged,
    extract(epoch from p_valid_until),p_auto_renew,extract(epoch from p_checked_at))::text,'UTF8')),'hex');
  if e.intent_id=p_intent and e.purchase_token_sha256=p_token_sha256 and e.observation_nonce=p_check_nonce and e.observation_hash=proof then
    null; -- Exact lost application reply: read receipt only, no mutation or new financial close.
  else
    stamp:=pg_catalog.clock_timestamp();
    select * into verification from public.hof_google_purchase_acknowledgements where owner_id=p_owner and intent_id=p_intent
      and environment=p_environment and purchase_token_sha256=p_token_sha256 and check_nonce=p_check_nonce;
    if not found or p_checked_at<stamp-interval '2 minutes' or p_checked_at>stamp+interval '5 seconds'
      or p_checked_at<verification.check_started_at-interval '5 seconds'
      or not exists(select 1 from public.hof_store_verification_leases where owner_id=p_owner and intent_id=p_intent
        and lease_token=p_lease_token and finished_at is null and lease_until>stamp and started_at=verification.check_started_at)
      or (p_acknowledged and (verification.confirmed_check_nonce is distinct from p_check_nonce
        or verification.confirmed_checked_at is distinct from p_checked_at))
      or e.observation_nonce=p_check_nonce then
      raise exception 'Current verified Google observation required' using errcode='55000';end if;
    if e.intent_id is not null and e.intent_id<>p_intent then
      if e.state not in ('expired','pending_canceled') or e.checked_at<stamp-interval '2 minutes' then
        raise exception 'Existing Google purchase requires recovery' using errcode='55000';end if;
    elsif e.intent_id=p_intent and e.purchase_token_sha256<>p_token_sha256
      and binding.linked_purchase_token_sha256 is distinct from e.purchase_token_sha256 then
      raise exception 'Current Google token ownership required' using errcode='55000';
    end if;
    if parent.closed_at is null then
      if p_state<>'active' or not p_acknowledged or p_valid_until<=stamp or n.product_id<>p_product or n.billing<>p_billing then
        raise exception 'Purchase is not active and acknowledged for the reserved plan' using errcode='55000';end if;
      if exists(select 1 from public.hof_store_entitlements where owner_id=p_owner and environment='Production'
        and (state not in ('expired','revoked','superseded') or checked_at<stamp-interval '2 minutes')) then
        raise exception 'Existing Apple purchase requires recovery' using errcode='55000';end if;
    end if;
    if p_state in ('active','grace_period','canceled') and p_acknowledged then
      if (select count(*) from (select 1 from public.hof_subscriptions where user_id=p_owner limit 2) rows)>1
        or exists(select 1 from public.hof_subscriptions where user_id=p_owner and
          (status is null or status not in ('beta','canceled','incomplete_expired')))
        or exists(select 1 from public.hof_store_entitlements where owner_id=p_owner and environment='Production'
          and state not in ('expired','revoked','superseded')) then
        raise exception 'Existing billing source requires recovery' using errcode='55000';end if;
    end if;
    insert into public.hof_google_store_entitlements(owner_id,environment,app_account_token,intent_id,purchase_token_sha256,
      product_id,base_plan_id,billing,state,acknowledged,valid_until,auto_renew_enabled,checked_at,observation_nonce,observation_hash,completed_at)
      values(p_owner,p_environment,n.app_account_token,p_intent,p_token_sha256,p_product,p_base_plan,p_billing,p_state,p_acknowledged,
        p_valid_until,p_auto_renew,p_checked_at,p_check_nonce,proof,stamp)
      on conflict(owner_id,environment) do update set intent_id=excluded.intent_id,purchase_token_sha256=excluded.purchase_token_sha256,
        product_id=excluded.product_id,base_plan_id=excluded.base_plan_id,billing=excluded.billing,state=excluded.state,
        acknowledged=excluded.acknowledged,valid_until=excluded.valid_until,auto_renew_enabled=excluded.auto_renew_enabled,
        checked_at=excluded.checked_at,observation_nonce=excluded.observation_nonce,observation_hash=excluded.observation_hash,
        completed_at=case when public.hof_google_store_entitlements.intent_id=excluded.intent_id then public.hof_google_store_entitlements.completed_at else excluded.completed_at end
      returning * into e;
    if parent.closed_at is null then
      update public.hof_subscription_checkout_intents set closed_at=pg_catalog.clock_timestamp(),close_reason='store_verified_complete'
        where id=p_intent and owner_id=p_owner and closed_at is null;
      if not found then raise exception 'Google purchase completion could not be confirmed' using errcode='55000';end if;
    end if;
    did_apply:=true;
  end if;
  return pg_catalog.jsonb_build_object('googleStoreEntitlementVersion',1,'userId',p_owner,'intentId',e.intent_id,
    'environment',e.environment,'purchaseTokenSha256',e.purchase_token_sha256,'productId',e.product_id,'basePlanId',e.base_plan_id,
    'billing',e.billing,'state',e.state,'acknowledged',e.acknowledged,'validUntil',e.valid_until,'checkedAt',e.checked_at,
    'applied',did_apply,'productionAccessEligible',e.environment='Production' and e.acknowledged
      and e.state in ('active','grace_period','canceled') and e.valid_until>pg_catalog.clock_timestamp(),'accessGranted',false);
end;
$$;

create or replace function public.hof_reserve_native_purchase(p_owner uuid,p_app_account_token uuid,p_store text,
  p_environment text,p_product_id text,p_billing text,p_request_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  shared jsonb;
  item public.hof_native_purchase_reservations%rowtype;
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid
    or p_app_account_token is null or p_app_account_token='00000000-0000-0000-0000-000000000000'::uuid
    or p_store is null or p_store not in ('apple','google')
    or p_environment is null or p_environment not in ('Production','Sandbox')
    or p_product_id is null or p_product_id !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$'
    or p_billing is null or p_billing not in ('monthly','annual')
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid native purchase reservation' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  if (select count(*) from (select 1 from public.hof_subscriptions where user_id=p_owner limit 2) limited)>1
    or exists(select 1 from public.hof_subscriptions where user_id=p_owner and
      (status is null or status not in ('active','trialing','free_admin','past_due','incomplete','unpaid','paused','beta','canceled','incomplete_expired'))) then
    raise exception 'Current subscription could not be confirmed' using errcode='55000';
  end if;
  if not exists(select 1 from public.hof_store_accounts where owner_id=p_owner and app_account_token=p_app_account_token) then
    raise exception 'Store account could not be confirmed' using errcode='42501';
  end if;
  shared := public.hof_reserve_subscription_checkout(p_owner,p_request_hash);
  if shared->>'requestHash'<>p_request_hash or shared->>'sessionId' is not null then
    raise exception 'Existing purchase requires recovery' using errcode='55000';
  end if;
  select * into item from public.hof_native_purchase_reservations where intent_id=(shared->>'intentId')::uuid;
  if not found then
    if (shared->>'created')::boolean is not true then
      raise exception 'Existing purchase requires recovery' using errcode='55000';
    end if;
    insert into public.hof_native_purchase_reservations(intent_id,owner_id,request_hash,app_account_token,store,environment,product_id,billing)
      values((shared->>'intentId')::uuid,p_owner,p_request_hash,p_app_account_token,p_store,p_environment,p_product_id,p_billing)
      returning * into item;
  end if;
  if item.owner_id<>p_owner or item.request_hash<>p_request_hash or item.app_account_token<>p_app_account_token
    or item.store<>p_store or item.environment<>p_environment or item.product_id<>p_product_id or item.billing<>p_billing
    or item.google_base_plan_id is not null or item.abandoned_at is not null then
    raise exception 'Existing purchase requires recovery' using errcode='55000';
  end if;
  return pg_catalog.jsonb_build_object('nativePurchaseReservationVersion',1,'intentId',item.intent_id,
    'userId',item.owner_id,'requestHash',item.request_hash,'appAccountToken',item.app_account_token,
    'store',item.store,'environment',item.environment,'productId',item.product_id,'billing',item.billing,
    'createdAt',shared->>'createdAt','expiresAt',shared->>'expiresAt','startedAt',item.started_at,'created',(shared->>'created')::boolean);
end;
$$;

commit;
