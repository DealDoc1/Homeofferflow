-- Durable checkout identity, not authorization to charge or proof of expiry.
-- Ship with the server coordinator; do not enable checkout via this table alone.
create table public.hof_subscription_checkout_intents (
  id uuid primary key default gen_random_uuid()
    check (id <> '00000000-0000-0000-0000-000000000000'::uuid),
  owner_id uuid not null
    check (owner_id <> '00000000-0000-0000-0000-000000000000'::uuid),
  request_hash text not null check (request_hash ~ '^[a-f0-9]{64}$'),
  stripe_session_id text check (stripe_session_id ~ '^cs_[A-Za-z0-9_]{1,200}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  closed_at timestamptz,
  close_reason text check (close_reason in ('expired_checkout','ended_subscription')),
  check (isfinite(created_at) and isfinite(expires_at)
    and expires_at = created_at + interval '24 hours'),
  check ((closed_at is null and close_reason is null)
    or (closed_at is not null and close_reason is not null
      and stripe_session_id is not null and isfinite(closed_at) and closed_at >= created_at))
);
create unique index hof_subscription_checkout_one_open_owner
  on public.hof_subscription_checkout_intents(owner_id) where closed_at is null;
create unique index hof_subscription_checkout_unique_session
  on public.hof_subscription_checkout_intents(stripe_session_id) where stripe_session_id is not null;
alter table public.hof_subscription_checkout_intents enable row level security;
revoke all on public.hof_subscription_checkout_intents from public,anon,authenticated,service_role;
grant select,insert on public.hof_subscription_checkout_intents to service_role;
grant update(stripe_session_id,closed_at,close_reason)
  on public.hof_subscription_checkout_intents to service_role;

create function public.hof_reserve_subscription_checkout(p_owner uuid,p_request_hash text)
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

create function public.hof_attach_subscription_checkout_session(
  p_owner uuid,p_intent_id uuid,p_request_hash text,p_session_id text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid
    or p_intent_id is null or p_intent_id='00000000-0000-0000-0000-000000000000'::uuid
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
    or p_session_id is null or p_session_id !~ '^cs_[A-Za-z0-9_]{1,200}$' then
    raise exception 'Invalid checkout session identity' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:' || p_owner::text,0));
  update public.hof_subscription_checkout_intents set stripe_session_id=p_session_id
    where owner_id=p_owner and id=p_intent_id and request_hash=p_request_hash
      and closed_at is null and (stripe_session_id is null or stripe_session_id=p_session_id);
  return found;
end;
$$;

-- The calling server MUST verify fresh Stripe ownership and definitive expiry/
-- ended subscription before closing. A reason string or elapsed clock is not proof.
create function public.hof_close_subscription_checkout(
  p_owner uuid,p_intent_id uuid,p_request_hash text,p_session_id text,p_reason text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid
    or p_intent_id is null or p_intent_id='00000000-0000-0000-0000-000000000000'::uuid
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
    or p_session_id is null or p_session_id !~ '^cs_[A-Za-z0-9_]{1,200}$'
    or p_reason is null or p_reason not in ('expired_checkout','ended_subscription') then
    raise exception 'Invalid checkout recovery' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:' || p_owner::text,0));
  update public.hof_subscription_checkout_intents
    set closed_at=pg_catalog.clock_timestamp(),close_reason=p_reason
    where owner_id=p_owner and id=p_intent_id and request_hash=p_request_hash
      and stripe_session_id=p_session_id and closed_at is null;
  return found;
end;
$$;

revoke all on function public.hof_reserve_subscription_checkout(uuid,text) from public,anon,authenticated;
revoke all on function public.hof_attach_subscription_checkout_session(uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.hof_close_subscription_checkout(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.hof_reserve_subscription_checkout(uuid,text) to service_role;
grant execute on function public.hof_attach_subscription_checkout_session(uuid,uuid,text,text) to service_role;
grant execute on function public.hof_close_subscription_checkout(uuid,uuid,text,text,text) to service_role;
