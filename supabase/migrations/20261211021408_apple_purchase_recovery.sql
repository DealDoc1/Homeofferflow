-- Server-only refresh of an existing owned purchase; never starts a charge.
alter table public.hof_native_purchase_reservations add constraint hof_native_recovery_owner_identity unique(intent_id,owner_id);
create table public.hof_store_verification_windows (
  scope_key text not null check(scope_key='workspace' or scope_key ~ '^owner:[a-f0-9-]{36}$'),
  window_start timestamptz not null check(isfinite(window_start)),
  attempts integer not null check(attempts between 1 and 30),
  primary key(scope_key,window_start)
);
create index hof_store_verification_window_age on public.hof_store_verification_windows(window_start);
create table public.hof_store_verification_leases (
  owner_id uuid primary key references public.hof_store_accounts(owner_id),
  intent_id uuid not null,
  lease_token uuid not null check(lease_token<>'00000000-0000-0000-0000-000000000000'::uuid),
  started_at timestamptz not null check(isfinite(started_at)),
  lease_until timestamptz not null check(isfinite(lease_until)),
  next_allowed_at timestamptz not null check(isfinite(next_allowed_at)),
  finished_at timestamptz,
  foreign key(intent_id,owner_id) references public.hof_native_purchase_reservations(intent_id,owner_id),
  check(lease_until>=started_at and next_allowed_at>=started_at
    and (finished_at is null or (isfinite(finished_at) and finished_at>=started_at)))
);
alter table public.hof_store_verification_windows enable row level security;
alter table public.hof_store_verification_leases enable row level security;
revoke all on public.hof_store_verification_windows,public.hof_store_verification_leases from public,anon,authenticated,service_role;
grant select,insert,delete on public.hof_store_verification_windows to service_role;
grant update(attempts) on public.hof_store_verification_windows to service_role;
grant select,insert on public.hof_store_verification_leases to service_role;
grant update(intent_id,lease_token,started_at,lease_until,next_allowed_at,finished_at) on public.hof_store_verification_leases to service_role;

create function public.hof_claim_apple_purchase_recovery(p_owner uuid,p_intent uuid,p_environment text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  n public.hof_native_purchase_reservations%rowtype;
  parent public.hof_subscription_checkout_intents%rowtype;
  account public.hof_store_accounts%rowtype;
  entitlement public.hof_store_entitlements%rowtype;
  binding public.hof_apple_subscription_owners%rowtype;
  lease public.hof_store_verification_leases%rowtype;
  original_id text;
  stamp timestamptz;
  hour_start timestamptz;
  token uuid:=pg_catalog.gen_random_uuid();
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid
    or p_environment is null or p_environment not in ('Production','Sandbox') then
    raise exception 'Invalid purchase recovery' using errcode='22023';end if;
  -- No code holding the owner lock subsequently requests this budget lock.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.apple-recovery-budget.v1',0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
  if p_intent is null then
    select intent_id into p_intent from public.hof_store_entitlements where owner_id=p_owner and environment=p_environment;
    if not found then raise exception 'A verified app receipt is required' using errcode='55000';end if;
  end if;
  select * into n from public.hof_native_purchase_reservations where owner_id=p_owner and intent_id=p_intent
    and store='apple' and environment=p_environment and started_at is not null and abandoned_at is null;
  if not found then raise exception 'Owned purchase requires recovery' using errcode='55000';end if;
  select * into parent from public.hof_subscription_checkout_intents where id=p_intent and owner_id=p_owner
    and stripe_session_id is null and (closed_at is null or close_reason='store_verified_complete');
  if not found then raise exception 'Owned purchase requires recovery' using errcode='55000';end if;
  select * into account from public.hof_store_accounts where owner_id=p_owner and app_account_token=n.app_account_token;
  if not found then raise exception 'Owned purchase requires recovery' using errcode='55000';end if;
  select * into entitlement from public.hof_store_entitlements where owner_id=p_owner and environment=p_environment and intent_id=p_intent;
  if not found then raise exception 'A verified app receipt is required' using errcode='55000';end if;
  original_id:=coalesce(entitlement.original_transaction_id,entitlement.checking_original_transaction_id);
  select * into binding from public.hof_apple_subscription_owners where owner_id=p_owner
    and environment=p_environment and app_account_token=n.app_account_token and original_transaction_id=original_id;
  if not found then raise exception 'Owned purchase requires recovery' using errcode='55000';end if;
  stamp:=pg_catalog.clock_timestamp();
  hour_start:=pg_catalog.date_trunc('hour',stamp at time zone 'UTC') at time zone 'UTC';
  select * into lease from public.hof_store_verification_leases where owner_id=p_owner;
  if found and ((lease.finished_at is null and lease.lease_until>stamp) or lease.next_allowed_at>stamp) then
    return pg_catalog.jsonb_build_object('applePurchaseRecoveryVersion',1,'claimed',false);end if;
  if exists(select 1 from public.hof_store_verification_windows where window_start=hour_start
    and ((scope_key='workspace' and attempts>=30) or (scope_key='owner:'||p_owner::text and attempts>=4))) then
    return pg_catalog.jsonb_build_object('applePurchaseRecoveryVersion',1,'claimed',false);end if;
  delete from public.hof_store_verification_windows where window_start<hour_start-interval '2 days';
  insert into public.hof_store_verification_windows(scope_key,window_start,attempts)
    values('workspace',hour_start,1),('owner:'||p_owner::text,hour_start,1)
    on conflict(scope_key,window_start) do update set attempts=public.hof_store_verification_windows.attempts+1;
  insert into public.hof_store_verification_leases(owner_id,intent_id,lease_token,started_at,lease_until,next_allowed_at)
    values(p_owner,p_intent,token,stamp,stamp+interval '4 minutes',stamp+interval '1 minute')
    on conflict(owner_id) do update set intent_id=excluded.intent_id,lease_token=excluded.lease_token,
      started_at=excluded.started_at,lease_until=excluded.lease_until,next_allowed_at=excluded.next_allowed_at,finished_at=null;
  return pg_catalog.jsonb_build_object('applePurchaseRecoveryVersion',1,'claimed',true,'userId',p_owner,
    'intentId',p_intent,'environment',p_environment,'leaseToken',token,'leaseUntil',stamp+interval '4 minutes',
    'appAccountToken',account.app_account_token,'accountCreatedAt',account.created_at,
    'requestHash',n.request_hash,'productId',n.product_id,'billing',n.billing,
    'createdAt',parent.created_at,'expiresAt',parent.expires_at,'startedAt',n.started_at,
    'originalTransactionId',binding.original_transaction_id,'firstReceiptSha256',binding.first_receipt_sha256,
    'ownershipCreatedAt',binding.created_at);
end;
$$;

create function public.hof_finish_apple_purchase_recovery(p_owner uuid,p_intent uuid,p_lease_token uuid)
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
revoke all on function public.hof_claim_apple_purchase_recovery(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.hof_finish_apple_purchase_recovery(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.hof_claim_apple_purchase_recovery(uuid,uuid,text) to service_role;
grant execute on function public.hof_finish_apple_purchase_recovery(uuid,uuid,uuid) to service_role;
