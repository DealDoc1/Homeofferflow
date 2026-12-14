-- Internal verified Google completion. Deploy with shared API/readiness and recovery.
begin;
alter table public.hof_google_purchase_acknowledgements
  add column confirmed_check_nonce uuid,
  add column confirmed_checked_at timestamptz,
  add constraint hof_google_ack_current_confirmation check(
    (confirmed_check_nonce is null)=(confirmed_checked_at is null)
    and (confirmed_check_nonce is null or (confirmed_check_nonce<>'00000000-0000-0000-0000-000000000000'::uuid
      and isfinite(confirmed_checked_at))));
grant update(confirmed_check_nonce,confirmed_checked_at) on public.hof_google_purchase_acknowledgements to service_role;

create table public.hof_google_store_entitlements (
  owner_id uuid not null,
  environment text not null check(environment in ('Production','Sandbox')),
  app_account_token uuid not null,
  intent_id uuid not null,
  purchase_token_sha256 text not null,
  product_id text not null check(product_id ~ '^[a-z0-9][a-z0-9_.]{0,39}$'),
  base_plan_id text not null check(base_plan_id ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'),
  billing text not null check(billing in ('monthly','annual')),
  state text not null check(state in ('pending','active','paused','grace_period','on_hold','canceled','expired','pending_canceled')),
  acknowledged boolean not null,
  valid_until timestamptz,
  auto_renew_enabled boolean not null,
  checked_at timestamptz not null check(isfinite(checked_at)),
  observation_nonce uuid not null check(observation_nonce<>'00000000-0000-0000-0000-000000000000'::uuid),
  observation_hash text not null check(observation_hash ~ '^[a-f0-9]{64}$'),
  completed_at timestamptz not null check(isfinite(completed_at)),
  primary key(owner_id,environment),
  foreign key(environment,purchase_token_sha256,owner_id,app_account_token)
    references public.hof_google_subscription_owners(environment,purchase_token_sha256,owner_id,app_account_token),
  foreign key(intent_id,owner_id) references public.hof_native_purchase_reservations(intent_id,owner_id),
  check((state in ('active','grace_period','canceled') and valid_until is not null and isfinite(valid_until) and valid_until>checked_at)
    or (state not in ('active','grace_period','canceled') and valid_until is null)),
  check((state<>'active' or auto_renew_enabled) and (state<>'canceled' or not auto_renew_enabled))
);
alter table public.hof_google_store_entitlements enable row level security;
revoke all on public.hof_google_store_entitlements from public,anon,authenticated,service_role;
grant select,insert on public.hof_google_store_entitlements to service_role;
grant update(intent_id,purchase_token_sha256,product_id,base_plan_id,billing,state,acknowledged,valid_until,
  auto_renew_enabled,checked_at,observation_nonce,observation_hash,completed_at) on public.hof_google_store_entitlements to service_role;

create function public.hof_apply_google_entitlement(p_owner uuid,p_intent uuid,p_environment text,p_token_sha256 text,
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
    and store='google' and environment=p_environment and started_at is not null and abandoned_at is null;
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
revoke all on function public.hof_apply_google_entitlement(uuid,uuid,text,text,uuid,uuid,text,text,text,text,boolean,timestamptz,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.hof_apply_google_entitlement(uuid,uuid,text,text,uuid,uuid,text,text,text,text,boolean,timestamptz,boolean,timestamptz) to service_role;

create or replace function public.hof_confirm_google_purchase_acknowledgement(p_owner uuid,p_intent uuid,p_environment text,p_token_sha256 text,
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
  update public.hof_google_purchase_acknowledgements set acknowledged_at=coalesce(acknowledged_at,p_checked_at),
    confirmed_check_nonce=p_check_nonce,confirmed_checked_at=p_checked_at
    where environment=p_environment and purchase_token_sha256=p_token_sha256 returning * into item;
  return pg_catalog.jsonb_build_object('googleAcknowledgementVersion',1,'confirmed',true,'userId',p_owner,
    'intentId',p_intent,'environment',p_environment,'purchaseTokenSha256',p_token_sha256,'checkNonce',p_check_nonce,
    'acknowledgedAt',item.acknowledged_at,'checkedAt',p_checked_at);
end;
$$;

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
  if exists(select 1 from public.hof_google_store_entitlements e where e.owner_id=p_owner and e.environment='Production'
    and (e.state not in ('expired','pending_canceled') or e.checked_at<pg_catalog.clock_timestamp()-interval '2 minutes')) then
    raise exception 'Current Google subscription requires recovery' using errcode='55000';end if;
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

create or replace function public.hof_effective_agent_subscription(p_owner uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  legacy jsonb;
  e public.hof_store_entitlements%rowtype;
  g public.hof_google_store_entitlements%rowtype;
  active_apple boolean;
  active_google boolean;
  cadence text;
  until_at timestamptz;
  renew boolean;
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid then
    raise exception 'Invalid subscription owner' using errcode='22023';end if;
  if (select count(*) from (select 1 from public.hof_subscriptions where user_id=p_owner limit 2) rows)>1 then
    raise exception 'Current subscription could not be confirmed' using errcode='55000';end if;
  select pg_catalog.jsonb_build_object('role',role,'plan',plan,'status',status,'packet_limit',packet_limit,
    'trial_ends_at',trial_ends_at,'current_period_end',current_period_end,'cancel_at_period_end',cancel_at_period_end,'cancel_at',cancel_at)
    into legacy from public.hof_subscriptions where user_id=p_owner;
  select * into e from public.hof_store_entitlements where owner_id=p_owner and environment='Production';
  select * into g from public.hof_google_store_entitlements where owner_id=p_owner and environment='Production';
  active_apple:=coalesce(e.state in ('active','grace_period') and e.valid_until>pg_catalog.statement_timestamp(),false);
  active_google:=coalesce(g.acknowledged and g.state in ('active','grace_period','canceled') and g.valid_until>pg_catalog.statement_timestamp(),false);
  if legacy->>'status'='free_admin' then
    return pg_catalog.jsonb_build_object('effectiveSubscriptionVersion',1,'userId',p_owner,'source','legacy','subscription',legacy,'verificationRequired',false);
  end if;
  if active_apple and active_google then raise exception 'Multiple billing sources require recovery' using errcode='55000';end if;
  if active_apple or active_google then
    if legacy->>'status' in ('active','trialing') then raise exception 'Multiple billing sources require recovery' using errcode='55000';end if;
    cadence:=case when active_google then g.billing else e.billing end;
    until_at:=case when active_google then g.valid_until else e.valid_until end;
    renew:=case when active_google then g.auto_renew_enabled else e.auto_renew_enabled end;
    return pg_catalog.jsonb_build_object('effectiveSubscriptionVersion',1,'userId',p_owner,
      'source',case when active_google then 'google' else 'apple' end,'verificationRequired',false,
      'subscription',pg_catalog.jsonb_build_object('role','agent','plan','agent_starter_'||cadence,'status','active','packet_limit',10,
        'trial_ends_at',null,'current_period_end',until_at,'cancel_at_period_end',not renew,'cancel_at',case when renew then null else until_at end));
  end if;
  return pg_catalog.jsonb_build_object('effectiveSubscriptionVersion',1,'userId',p_owner,
    'source',case when legacy is null then 'none' else 'legacy' end,'subscription',legacy,
    'verificationRequired',coalesce(e.state in ('checking','active','grace_period','billing_retry')
      or (e.state in ('expired','revoked','superseded') and e.checked_at<pg_catalog.statement_timestamp()-interval '2 minutes'),false)
      or coalesce(g.state in ('pending','active','paused','grace_period','on_hold','canceled')
        or (g.state in ('expired','pending_canceled') and g.checked_at<pg_catalog.statement_timestamp()-interval '2 minutes'),false));
end;
$$;
commit;
