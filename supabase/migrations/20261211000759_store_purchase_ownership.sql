-- Immutable identity only. These rows NEVER grant access or authorize charging.
-- Caller must verify the real Auth owner and Apple-signed account/transaction
-- evidence before binding. A supplied token or hash is NOT cryptographic proof.
create table public.hof_store_accounts (
  owner_id uuid primary key check (owner_id <> '00000000-0000-0000-0000-000000000000'::uuid),
  app_account_token uuid not null default gen_random_uuid() unique
    check (app_account_token <> '00000000-0000-0000-0000-000000000000'::uuid),
  created_at timestamptz not null default now() check (isfinite(created_at)),
  unique(owner_id,app_account_token)
);

create table public.hof_apple_subscription_owners (
  environment text not null check (environment in ('Production','Sandbox')),
  original_transaction_id text not null check (original_transaction_id ~ '^[1-9][0-9]{0,39}$'),
  owner_id uuid not null,
  app_account_token uuid not null,
  first_receipt_sha256 text not null check (first_receipt_sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now() check (isfinite(created_at)),
  primary key(environment,original_transaction_id),
  foreign key(owner_id,app_account_token)
    references public.hof_store_accounts(owner_id,app_account_token) on update restrict on delete restrict
);
create index hof_apple_subscription_owners_owner_idx
  on public.hof_apple_subscription_owners(owner_id,environment);

alter table public.hof_store_accounts enable row level security;
alter table public.hof_apple_subscription_owners enable row level security;
revoke all on public.hof_store_accounts,public.hof_apple_subscription_owners
  from public,anon,authenticated,service_role;
grant select,insert on public.hof_store_accounts,public.hof_apple_subscription_owners to service_role;
-- Even service_role cannot update/delete/truncate/reassign these identities.

create function public.hof_get_or_create_store_account(p_owner uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  item public.hof_store_accounts%rowtype;
  did_create boolean;
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid then
    raise exception 'Invalid store account' using errcode='22023';
  end if;
  -- Same owner lock as web checkout, for future atomic entitlement coordination.
  -- Sharing this lock does NOT itself implement native/web purchase reservation.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:' || p_owner::text,0));
  insert into public.hof_store_accounts(owner_id) values(p_owner)
    on conflict(owner_id) do nothing returning * into item;
  did_create := found;
  if not did_create then
    select * into item from public.hof_store_accounts where owner_id=p_owner;
    if not found then
      raise exception 'Store account could not be confirmed' using errcode='55000';
    end if;
  end if;
  return pg_catalog.jsonb_build_object('storeAccountVersion',1,'userId',item.owner_id,
    'appAccountToken',item.app_account_token,'createdAt',item.created_at,'created',did_create);
end;
$$;

create function public.hof_bind_apple_subscription_owner(
  p_owner uuid,p_app_account_token uuid,p_environment text,p_original_transaction_id text,p_receipt_sha256 text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  item public.hof_apple_subscription_owners%rowtype;
  did_create boolean;
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid
    or p_app_account_token is null or p_app_account_token='00000000-0000-0000-0000-000000000000'::uuid
    or p_environment is null or p_environment not in ('Production','Sandbox')
    or p_original_transaction_id is null or p_original_transaction_id !~ '^[1-9][0-9]{0,39}$'
    or p_receipt_sha256 is null or p_receipt_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid Apple ownership evidence' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:' || p_owner::text,0));
  if not exists (select 1 from public.hof_store_accounts
    where owner_id=p_owner and app_account_token=p_app_account_token) then
    raise exception 'Store account could not be confirmed' using errcode='42501';
  end if;
  -- Different accounts racing the same provider identity converge here.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'hof.apple-ownership.v1:' || p_environment || ':' || p_original_transaction_id,0));
  insert into public.hof_apple_subscription_owners(
    environment,original_transaction_id,owner_id,app_account_token,first_receipt_sha256)
    values(p_environment,p_original_transaction_id,p_owner,p_app_account_token,p_receipt_sha256)
    on conflict(environment,original_transaction_id) do nothing returning * into item;
  did_create := found;
  if not did_create then
    select * into item from public.hof_apple_subscription_owners
      where environment=p_environment and original_transaction_id=p_original_transaction_id;
    if not found or item.owner_id<>p_owner or item.app_account_token<>p_app_account_token then
      raise exception 'Apple ownership could not be confirmed' using errcode='42501';
    end if;
  end if;
  -- Renewals/retries can have a different receipt hash; never replace first proof.
  return pg_catalog.jsonb_build_object('appleOwnershipVersion',1,'userId',item.owner_id,
    'appAccountToken',item.app_account_token,'environment',item.environment,
    'originalTransactionId',item.original_transaction_id,'firstReceiptSha256',item.first_receipt_sha256,
    'createdAt',item.created_at,'created',did_create);
end;
$$;

revoke all on function public.hof_get_or_create_store_account(uuid) from public,anon,authenticated;
revoke all on function public.hof_bind_apple_subscription_owner(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.hof_get_or_create_store_account(uuid) to service_role;
grant execute on function public.hof_bind_apple_subscription_owner(uuid,uuid,text,text,text) to service_role;
