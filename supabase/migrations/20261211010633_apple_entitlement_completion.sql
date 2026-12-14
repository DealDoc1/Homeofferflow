-- Verified store evidence is separate from Stripe's mutable legacy row.
-- Service-only RPC inputs MUST originate from actual server provider verification.
alter table public.hof_apple_subscription_owners add constraint hof_apple_owned_identity
  unique(environment,original_transaction_id,owner_id,app_account_token);
create table public.hof_store_entitlements (
  owner_id uuid not null,
  environment text not null check(environment in ('Production','Sandbox')),
  app_account_token uuid not null,
  intent_id uuid not null references public.hof_native_purchase_reservations(intent_id),
  checking_original_transaction_id text not null,
  check_nonce uuid not null check(check_nonce<>'00000000-0000-0000-0000-000000000000'::uuid),
  check_started_at timestamptz not null check(isfinite(check_started_at)),
  original_transaction_id text,
  transaction_id text check(transaction_id ~ '^[1-9][0-9]{0,39}$'),
  product_id text check(product_id ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$'),
  billing text check(billing in ('monthly','annual')),
  state text not null default 'checking' check(state in ('checking','active','grace_period','expired','billing_retry','revoked','superseded')),
  valid_until timestamptz,
  auto_renew_enabled boolean,
  checked_at timestamptz,
  observation_nonce uuid,
  observation_hash text check(observation_hash ~ '^[a-f0-9]{64}$'),
  completed_at timestamptz,
  primary key(owner_id,environment),
  foreign key(environment,checking_original_transaction_id,owner_id,app_account_token)
    references public.hof_apple_subscription_owners(environment,original_transaction_id,owner_id,app_account_token),
  foreign key(environment,original_transaction_id,owner_id,app_account_token)
    references public.hof_apple_subscription_owners(environment,original_transaction_id,owner_id,app_account_token),
  check((state='checking' and original_transaction_id is null and transaction_id is null and product_id is null
      and billing is null and valid_until is null and checked_at is null and completed_at is null
      and auto_renew_enabled is null and observation_nonce is null and observation_hash is null)
    or (state<>'checking' and original_transaction_id is not null and transaction_id is not null and product_id is not null
      and billing is not null and checked_at is not null and isfinite(checked_at) and completed_at is not null
      and isfinite(completed_at) and auto_renew_enabled is not null and observation_nonce is not null and observation_hash is not null
      and ((state in ('active','grace_period') and valid_until is not null and isfinite(valid_until) and valid_until>checked_at)
        or (state not in ('active','grace_period') and valid_until is null))))
);
alter table public.hof_store_entitlements enable row level security;
revoke all on public.hof_store_entitlements from public,anon,authenticated,service_role;
grant select,insert on public.hof_store_entitlements to service_role;
grant update(intent_id,checking_original_transaction_id,check_nonce,check_started_at,original_transaction_id,
  transaction_id,product_id,billing,state,valid_until,auto_renew_enabled,checked_at,observation_nonce,observation_hash,completed_at)
  on public.hof_store_entitlements to service_role;

alter table public.hof_subscription_checkout_intents
  drop constraint hof_subscription_checkout_intents_close_reason_check,
  add constraint hof_subscription_checkout_intents_close_reason_check
    check(close_reason in ('expired_checkout','ended_subscription','store_not_started','store_verified_complete'));
alter table public.hof_subscription_checkout_intents
  drop constraint hof_subscription_checkout_intents_check1,
  add constraint hof_subscription_checkout_intents_check1 check(
    (closed_at is null and close_reason is null)
    or (closed_at is not null and close_reason is not null and isfinite(closed_at) and closed_at>=created_at
      and ((close_reason in ('expired_checkout','ended_subscription') and stripe_session_id is not null)
        or (close_reason in ('store_not_started','store_verified_complete') and stripe_session_id is null))));

create function public.hof_prepare_apple_entitlement_check(
  p_owner uuid,p_intent uuid,p_request_hash text,p_app_account_token uuid,p_original text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  n public.hof_native_purchase_reservations%rowtype;
  s public.hof_subscription_checkout_intents%rowtype;
  e public.hof_store_entitlements%rowtype;
  nonce uuid:=pg_catalog.gen_random_uuid();
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  select * into n from public.hof_native_purchase_reservations where intent_id=p_intent and owner_id=p_owner
    and request_hash=p_request_hash and app_account_token=p_app_account_token and store='apple'
    and started_at is not null and abandoned_at is null;
  if not found then raise exception 'Owned started purchase required' using errcode='55000';end if;
  select * into s from public.hof_subscription_checkout_intents where id=p_intent and stripe_session_id is null;
  if not found then raise exception 'Purchase intent could not be confirmed' using errcode='55000';end if;
  if not exists(select 1 from public.hof_apple_subscription_owners where owner_id=p_owner and app_account_token=p_app_account_token
    and environment=n.environment and original_transaction_id=p_original) then
    raise exception 'Apple ownership could not be confirmed' using errcode='42501';
  end if;
  select * into e from public.hof_store_entitlements where owner_id=p_owner and environment=n.environment;
  if s.closed_at is not null then
    if s.close_reason<>'store_verified_complete' or e.intent_id is distinct from p_intent or e.original_transaction_id is distinct from p_original then
      raise exception 'Current purchase requires recovery' using errcode='55000';
    end if;
  elsif e.intent_id is not null and e.intent_id<>p_intent then
    if e.state not in ('expired','revoked','superseded') or e.checked_at<pg_catalog.clock_timestamp()-interval '2 minutes' then
      raise exception 'Current purchase requires recovery' using errcode='55000';
    end if;
    -- A genuine new attempt after freshly verified end can replace the current
    -- projection. Immutable provider ownership and closed intent history remain.
    update public.hof_store_entitlements set intent_id=p_intent,state='checking',original_transaction_id=null,
      transaction_id=null,product_id=null,billing=null,valid_until=null,auto_renew_enabled=null,
      checked_at=null,observation_nonce=null,observation_hash=null,completed_at=null
      where owner_id=p_owner and environment=n.environment;
  end if;
  insert into public.hof_store_entitlements(owner_id,environment,app_account_token,intent_id,
    checking_original_transaction_id,check_nonce,check_started_at)
    values(p_owner,n.environment,p_app_account_token,p_intent,p_original,nonce,pg_catalog.clock_timestamp())
    on conflict(owner_id,environment) do update set checking_original_transaction_id=excluded.checking_original_transaction_id,
      check_nonce=excluded.check_nonce,check_started_at=excluded.check_started_at
    returning * into e;
  return pg_catalog.jsonb_build_object('appleEntitlementCheckVersion',1,'userId',p_owner,'intentId',p_intent,
    'environment',n.environment,'originalTransactionId',p_original,'nonce',e.check_nonce,'startedAt',e.check_started_at);
end;
$$;

create function public.hof_apply_apple_entitlement(
  p_owner uuid,p_intent uuid,p_nonce uuid,p_original text,p_transaction text,p_product text,p_billing text,
  p_state text,p_valid_until timestamptz,p_auto_renew boolean,p_checked_at timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  n public.hof_native_purchase_reservations%rowtype;
  s public.hof_subscription_checkout_intents%rowtype;
  e public.hof_store_entitlements%rowtype;
  proof text;
  did_apply boolean:=false;
begin
  if p_state is null or p_state not in ('active','grace_period','expired','billing_retry','revoked','superseded')
    or p_transaction is null or p_transaction !~ '^[1-9][0-9]{0,39}$'
    or p_product is null or p_product !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$'
    or p_billing is null or p_billing not in ('monthly','annual') or p_auto_renew is null
    or p_checked_at is null or not isfinite(p_checked_at)
    or (p_state in ('active','grace_period') and (p_valid_until is null or not isfinite(p_valid_until) or p_valid_until<=p_checked_at))
    or (p_state not in ('active','grace_period') and p_valid_until is not null) then
    raise exception 'Invalid verified Apple status' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  select * into n from public.hof_native_purchase_reservations where intent_id=p_intent and owner_id=p_owner
    and store='apple' and started_at is not null and abandoned_at is null;
  if not found then raise exception 'Owned started purchase required' using errcode='55000';end if;
  select * into e from public.hof_store_entitlements where owner_id=p_owner and environment=n.environment and intent_id=p_intent;
  if not found then raise exception 'Current verification required' using errcode='55000';end if;
  -- SHA256 is an idempotency fingerprint, not proof of provider authenticity.
  proof:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_array(
    p_owner,p_intent,p_original,p_transaction,p_product,p_billing,p_state,extract(epoch from p_valid_until),p_auto_renew,extract(epoch from p_checked_at))::text,'UTF8')),'hex');
  if e.observation_nonce=p_nonce and e.observation_hash=proof then
    null; -- Recover a lost application reply without replaying the mutation.
  else
    if e.check_nonce is distinct from p_nonce or e.checking_original_transaction_id is distinct from p_original
      or e.check_started_at<pg_catalog.clock_timestamp()-interval '3 minutes'
      or p_checked_at<e.check_started_at-interval '5 seconds' or p_checked_at>pg_catalog.clock_timestamp()+interval '5 seconds'
      or p_checked_at<pg_catalog.clock_timestamp()-interval '2 minutes' or e.observation_nonce=p_nonce then
      raise exception 'Current verification required' using errcode='55000';
    end if;
    select * into s from public.hof_subscription_checkout_intents where id=p_intent and stripe_session_id is null;
    if not found or (s.closed_at is not null and s.close_reason<>'store_verified_complete') then
      raise exception 'Purchase intent could not be confirmed' using errcode='55000';
    end if;
    if s.closed_at is null then
      if p_state not in ('active','grace_period') or p_valid_until<=pg_catalog.clock_timestamp()
        or n.product_id<>p_product or n.billing<>p_billing then
        raise exception 'Purchase is not currently active for the reserved plan' using errcode='55000';
      end if;
      if exists(select 1 from public.hof_subscriptions where user_id=p_owner
        and status in ('active','trialing','free_admin','past_due','incomplete','unpaid','paused')) then
        raise exception 'Existing subscription requires recovery' using errcode='55000';
      end if;
    elsif e.original_transaction_id is distinct from p_original then
      raise exception 'Current ownership required' using errcode='55000';
    end if;
    update public.hof_store_entitlements set original_transaction_id=p_original,transaction_id=p_transaction,
      product_id=p_product,billing=p_billing,state=p_state,valid_until=p_valid_until,auto_renew_enabled=p_auto_renew,
      checked_at=p_checked_at,observation_nonce=p_nonce,observation_hash=proof,completed_at=coalesce(completed_at,pg_catalog.clock_timestamp())
      where owner_id=p_owner and environment=n.environment returning * into e;
    if s.closed_at is null then
      update public.hof_subscription_checkout_intents set closed_at=pg_catalog.clock_timestamp(),close_reason='store_verified_complete'
        where id=p_intent and owner_id=p_owner and closed_at is null;
      if not found then raise exception 'Purchase completion could not be confirmed' using errcode='55000';end if;
    end if;
    did_apply:=true;
  end if;
  return pg_catalog.jsonb_build_object('storeEntitlementVersion',1,'userId',p_owner,'intentId',e.intent_id,
    'environment',e.environment,'originalTransactionId',e.original_transaction_id,'transactionId',e.transaction_id,
    'productId',e.product_id,'billing',e.billing,'state',e.state,'validUntil',e.valid_until,'checkedAt',e.checked_at,
    'applied',did_apply,'productionAccessEligible',e.environment='Production' and e.state in ('active','grace_period') and e.valid_until>pg_catalog.clock_timestamp(),
    'accessGranted',false);
end;
$$;

revoke all on function public.hof_prepare_apple_entitlement_check(uuid,uuid,text,uuid,text) from public,anon,authenticated;
revoke all on function public.hof_apply_apple_entitlement(uuid,uuid,uuid,text,text,text,text,text,timestamptz,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.hof_prepare_apple_entitlement_check(uuid,uuid,text,uuid,text) to service_role;
grant execute on function public.hof_apply_apple_entitlement(uuid,uuid,uuid,text,text,text,text,text,timestamptz,boolean,timestamptz) to service_role;

-- Existing public web receipt contract remains unchanged.
-- Effective read is a stable server-only projection. API/quota consumers must
-- explicitly adopt it before native purchases are activated.
create function public.hof_effective_agent_subscription(p_owner uuid)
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
    'verificationRequired',coalesce(e.state in ('checking','active','grace_period','billing_retry'),false));
end;
$$;
revoke all on function public.hof_effective_agent_subscription(uuid) from public,anon,authenticated;
grant execute on function public.hof_effective_agent_subscription(uuid) to service_role;

create or replace function public.hof_reserve_subscription_checkout(p_owner uuid,p_request_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  item public.hof_subscription_checkout_intents%rowtype;
  did_create boolean;
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid checkout intent' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:' || p_owner::text,0));
  if exists(select 1 from public.hof_store_entitlements e where e.owner_id=p_owner and e.environment='Production'
    and (e.state not in ('expired','revoked','superseded') or e.checked_at is null or e.checked_at<pg_catalog.clock_timestamp()-interval '2 minutes')
    and not exists(select 1 from public.hof_subscription_checkout_intents i
      join public.hof_native_purchase_reservations n on n.intent_id=i.id
      where i.owner_id=p_owner and i.id=e.intent_id and i.closed_at is null)) then
    raise exception 'Current store subscription requires recovery' using errcode='55000';
  end if;
  if exists (select 1 from public.hof_subscriptions s where s.user_id=p_owner
    and s.status in ('active','trialing','free_admin','past_due','incomplete','unpaid','paused')) then
    raise exception 'Current subscription requires recovery' using errcode='55000';
  end if;
  insert into public.hof_subscription_checkout_intents(owner_id,request_hash)
    values(p_owner,p_request_hash)
    on conflict(owner_id) where closed_at is null do nothing
    returning * into item;
  did_create := found;
  if not did_create then
    select * into item from public.hof_subscription_checkout_intents
      where owner_id=p_owner and closed_at is null;
    if not found then
      raise exception 'Checkout intent could not be confirmed' using errcode='55000';
    end if;
  end if;
  -- Preserve the winning request hash, even when another plan was requested.
  -- Time passing never frees an unresolved intent: provider evidence is required.
  return pg_catalog.jsonb_build_object('checkoutIntentVersion',1,'intentId',item.id,
    'userId',item.owner_id,'requestHash',item.request_hash,'sessionId',item.stripe_session_id,
    'createdAt',item.created_at,'expiresAt',item.expires_at,'created',did_create);
end;
$$;
