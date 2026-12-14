-- Reuse the existing global open-owner intent, not a competing native lock row.
-- Native request hashes use a distinct server-owned namespace. Existing web
-- coordinator rejects a mismatching unbound intent BEFORE any Stripe creation.
alter table public.hof_subscription_checkout_intents
  add constraint hof_checkout_native_identity unique(id,owner_id,request_hash);
alter table public.hof_subscription_checkout_intents
  drop constraint hof_subscription_checkout_intents_close_reason_check,
  add constraint hof_subscription_checkout_intents_close_reason_check
    check(close_reason in ('expired_checkout','ended_subscription','store_not_started'));
alter table public.hof_subscription_checkout_intents
  drop constraint hof_subscription_checkout_intents_check1,
  add constraint hof_subscription_checkout_intents_check1 check(
    (closed_at is null and close_reason is null)
    or (closed_at is not null and close_reason is not null and isfinite(closed_at) and closed_at>=created_at
      and ((close_reason in ('expired_checkout','ended_subscription') and stripe_session_id is not null)
        or (close_reason='store_not_started' and stripe_session_id is null))));

create table public.hof_native_purchase_reservations (
  intent_id uuid primary key,
  owner_id uuid not null,
  request_hash text not null check(request_hash ~ '^[a-f0-9]{64}$'),
  app_account_token uuid not null,
  store text not null check(store in ('apple','google')),
  environment text not null check(environment in ('Production','Sandbox')),
  product_id text not null check(product_id ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$'),
  billing text not null check(billing in ('monthly','annual')),
  created_at timestamptz not null default now() check(isfinite(created_at)),
  started_at timestamptz,
  abandoned_at timestamptz,
  foreign key(intent_id,owner_id,request_hash)
    references public.hof_subscription_checkout_intents(id,owner_id,request_hash) on update restrict on delete restrict,
  foreign key(owner_id,app_account_token) references public.hof_store_accounts(owner_id,app_account_token)
    on update restrict on delete restrict,
  check((started_at is null or (isfinite(started_at) and started_at>=created_at))
    and (abandoned_at is null or (isfinite(abandoned_at) and abandoned_at>=created_at))
    and not(started_at is not null and abandoned_at is not null))
);
create index hof_native_purchase_owner_idx on public.hof_native_purchase_reservations(owner_id);
alter table public.hof_native_purchase_reservations enable row level security;
revoke all on public.hof_native_purchase_reservations from public,anon,authenticated,service_role;
grant select,insert on public.hof_native_purchase_reservations to service_role;
grant update(started_at,abandoned_at) on public.hof_native_purchase_reservations to service_role;

create function public.hof_guard_native_purchase_reservation()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if row(new.intent_id,new.owner_id,new.request_hash,new.app_account_token,new.store,new.environment,new.product_id,new.billing,new.created_at)
    is distinct from row(old.intent_id,old.owner_id,old.request_hash,old.app_account_token,old.store,old.environment,old.product_id,old.billing,old.created_at)
    or (old.started_at is not null and new.started_at is distinct from old.started_at)
    or (old.abandoned_at is not null and new.abandoned_at is distinct from old.abandoned_at) then
    raise exception 'Native purchase identity and effect markers are immutable' using errcode='55000';
  end if;
  return new;
end;
$$;
revoke all on function public.hof_guard_native_purchase_reservation() from public,anon,authenticated,service_role;
create trigger hof_native_purchase_monotonic before update on public.hof_native_purchase_reservations
  for each row execute function public.hof_guard_native_purchase_reservation();

create function public.hof_reserve_native_purchase(p_owner uuid,p_app_account_token uuid,p_store text,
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
    or item.abandoned_at is not null then
    raise exception 'Existing purchase requires recovery' using errcode='55000';
  end if;
  return pg_catalog.jsonb_build_object('nativePurchaseReservationVersion',1,'intentId',item.intent_id,
    'userId',item.owner_id,'requestHash',item.request_hash,'appAccountToken',item.app_account_token,
    'store',item.store,'environment',item.environment,'productId',item.product_id,'billing',item.billing,
    'createdAt',shared->>'createdAt','expiresAt',shared->>'expiresAt','startedAt',item.started_at,'created',(shared->>'created')::boolean);
end;
$$;

create function public.hof_begin_native_purchase(p_owner uuid,p_intent uuid,p_request_hash text,p_app_account_token uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  item public.hof_native_purchase_reservations%rowtype;
  did_start boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  select n.* into item from public.hof_native_purchase_reservations n
    join public.hof_subscription_checkout_intents s on s.id=n.intent_id
    where n.intent_id=p_intent and n.owner_id=p_owner and n.request_hash=p_request_hash and n.app_account_token=p_app_account_token
      and n.abandoned_at is null and s.closed_at is null and s.stripe_session_id is null;
  if not found then raise exception 'Purchase reservation could not be confirmed' using errcode='55000';end if;
  did_start := item.started_at is null;
  if did_start then
    if (select count(*) from (select 1 from public.hof_subscriptions where user_id=p_owner limit 2) limited)>1
      or exists(select 1 from public.hof_subscriptions where user_id=p_owner
      and (status is null or status not in ('beta','canceled','incomplete_expired')))
      or exists(select 1 from public.hof_subscription_checkout_intents where id=p_intent and expires_at<=pg_catalog.clock_timestamp()) then
      raise exception 'Existing purchase requires recovery' using errcode='55000';
    end if;
    update public.hof_native_purchase_reservations set started_at=pg_catalog.clock_timestamp()
      where intent_id=p_intent returning * into item;
  end if;
  -- Only the first committed/replied call may launch the OS purchase flow.
  -- A lost reply/repeated call returns newlyStarted=false: recover, never relaunch.
  return pg_catalog.jsonb_build_object('nativePurchaseStartVersion',1,'intentId',item.intent_id,
    'userId',item.owner_id,'requestHash',item.request_hash,'startedAt',item.started_at,'newlyStarted',did_start);
end;
$$;

create function public.hof_abandon_unstarted_native_purchase(p_owner uuid,p_intent uuid,p_request_hash text,p_app_account_token uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  update public.hof_native_purchase_reservations n set abandoned_at=pg_catalog.clock_timestamp()
    from public.hof_subscription_checkout_intents s
    where n.intent_id=p_intent and n.owner_id=p_owner and n.request_hash=p_request_hash and n.app_account_token=p_app_account_token
      and n.started_at is null and n.abandoned_at is null and s.id=n.intent_id and s.closed_at is null and s.stripe_session_id is null;
  if not found then return false;end if;
  update public.hof_subscription_checkout_intents set closed_at=pg_catalog.clock_timestamp(),close_reason='store_not_started'
    where id=p_intent and owner_id=p_owner and request_hash=p_request_hash and closed_at is null and stripe_session_id is null;
  if not found then raise exception 'Purchase reservation could not be confirmed' using errcode='55000';end if;
  return true;
end;
$$;

revoke all on function public.hof_reserve_native_purchase(uuid,uuid,text,text,text,text,text) from public,anon,authenticated;
revoke all on function public.hof_begin_native_purchase(uuid,uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.hof_abandon_unstarted_native_purchase(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.hof_reserve_native_purchase(uuid,uuid,text,text,text,text,text) to service_role;
grant execute on function public.hof_begin_native_purchase(uuid,uuid,text,uuid) to service_role;
grant execute on function public.hof_abandon_unstarted_native_purchase(uuid,uuid,text,uuid) to service_role;
