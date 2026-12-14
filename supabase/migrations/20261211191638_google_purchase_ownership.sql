-- Immutable Google identity only. NEVER grants access, acknowledges a purchase,
-- closes a financial reservation, or accepts client-supplied proof as authority.
create table public.hof_google_subscription_owners (
  environment text not null check(environment in ('Production','Sandbox')),
  purchase_token_sha256 text not null check(purchase_token_sha256 ~ '^[a-f0-9]{64}$'),
  owner_id uuid not null,
  app_account_token uuid not null,
  intent_id uuid not null,
  linked_purchase_token_sha256 text check(linked_purchase_token_sha256 ~ '^[a-f0-9]{64}$'),
  package_name text not null default 'com.homeofferflow.agent' check(package_name='com.homeofferflow.agent'),
  encryption_key_id text not null check(encryption_key_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
  token_ciphertext text not null check(pg_catalog.length(token_ciphertext) between 63 and 5520 and token_ciphertext ~ '^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$'),
  first_product_id text not null check(first_product_id ~ '^[a-z0-9][a-z0-9_.]{0,39}$'),
  first_base_plan_id text not null check(first_base_plan_id ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'),
  first_billing text not null check(first_billing in ('monthly','annual')),
  first_observed_at timestamptz not null check(isfinite(first_observed_at)),
  created_at timestamptz not null default clock_timestamp() check(isfinite(created_at)),
  primary key(environment,purchase_token_sha256),
  unique(environment,purchase_token_sha256,owner_id,app_account_token),
  check(linked_purchase_token_sha256 is null or linked_purchase_token_sha256<>purchase_token_sha256),
  check(first_observed_at<=created_at+interval '5 seconds'),
  foreign key(owner_id,app_account_token) references public.hof_store_accounts(owner_id,app_account_token) on update restrict on delete restrict,
  foreign key(intent_id,owner_id) references public.hof_native_purchase_reservations(intent_id,owner_id) on update restrict on delete restrict,
  foreign key(environment,linked_purchase_token_sha256,owner_id,app_account_token)
    references public.hof_google_subscription_owners(environment,purchase_token_sha256,owner_id,app_account_token) on update restrict on delete restrict
);
create index hof_google_subscription_owners_owner_idx on public.hof_google_subscription_owners(owner_id,environment);
alter table public.hof_google_subscription_owners enable row level security;
revoke all on public.hof_google_subscription_owners from public,anon,authenticated,service_role;
grant select,insert on public.hof_google_subscription_owners to service_role;

create function public.hof_get_google_subscription_owner(p_owner uuid,p_environment text,p_token_sha256 text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid
    or p_environment is null or p_environment not in ('Production','Sandbox')
    or p_token_sha256 is null or p_token_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid Google purchase identity' using errcode='22023';end if;
  select pg_catalog.jsonb_build_object('googlePurchaseOwnershipVersion',1,'created',false,
    'userId',g.owner_id,'appAccountToken',g.app_account_token,'intentId',g.intent_id,'environment',g.environment,
    'purchaseTokenSha256',g.purchase_token_sha256,'linkedPurchaseTokenSha256',g.linked_purchase_token_sha256,
    'packageName',g.package_name,'encryptionKeyId',g.encryption_key_id,'tokenCiphertext',g.token_ciphertext,
    'firstProductId',g.first_product_id,'firstBasePlanId',g.first_base_plan_id,'firstBilling',g.first_billing,
    'firstObservedAt',g.first_observed_at,'createdAt',g.created_at) into result
    from public.hof_google_subscription_owners g where g.owner_id=p_owner
      and g.environment=p_environment and g.purchase_token_sha256=p_token_sha256;
  return result;
end;
$$;

create function public.hof_bind_google_subscription_owner(p_owner uuid,p_intent uuid,p_app_account_token uuid,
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
    and product_id=p_product and billing=p_billing and started_at is not null and abandoned_at is null;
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
revoke all on function public.hof_get_google_subscription_owner(uuid,text,text) from public,anon,authenticated;
revoke all on function public.hof_bind_google_subscription_owner(uuid,uuid,uuid,text,text,text,text,text,text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.hof_get_google_subscription_owner(uuid,text,text) to service_role;
grant execute on function public.hof_bind_google_subscription_owner(uuid,uuid,uuid,text,text,text,text,text,text,text,text,timestamptz) to service_role;
