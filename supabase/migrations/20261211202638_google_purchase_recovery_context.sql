-- Read-only private recovery context; no raw token or purchase/provider mutation.
begin;
create function public.hof_google_purchase_recovery_context(p_owner uuid,p_intent uuid,p_environment text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  n public.hof_native_purchase_reservations%rowtype;
  parent public.hof_subscription_checkout_intents%rowtype;
  account public.hof_store_accounts%rowtype;
  leaves text[];
begin
  if p_owner is null or p_owner='00000000-0000-0000-0000-000000000000'::uuid
    or p_environment is null or p_environment not in ('Production','Sandbox') then
    raise exception 'Invalid Google recovery context' using errcode='22023';end if;
  if p_intent is null then
    -- An unresolved started attempt takes precedence over an older ended receipt.
    -- The existing unique open-owner index prevents choosing between open intents.
    select r.intent_id into p_intent from public.hof_native_purchase_reservations r
      join public.hof_subscription_checkout_intents i on i.id=r.intent_id and i.owner_id=r.owner_id
      where r.owner_id=p_owner and r.store='google' and r.environment=p_environment
        and r.started_at is not null and r.abandoned_at is null and i.closed_at is null and i.stripe_session_id is null;
    if not found then
      select intent_id into p_intent from public.hof_google_store_entitlements where owner_id=p_owner and environment=p_environment;
      if not found then raise exception 'Saved owned Google purchase required' using errcode='55000';end if;
    end if;
  end if;
  select * into n from public.hof_native_purchase_reservations where owner_id=p_owner and intent_id=p_intent
    and store='google' and environment=p_environment and started_at is not null and abandoned_at is null;
  if not found then raise exception 'Saved owned Google purchase required' using errcode='55000';end if;
  select * into parent from public.hof_subscription_checkout_intents where owner_id=p_owner and id=p_intent and stripe_session_id is null
    and (closed_at is null or close_reason='store_verified_complete');
  if not found or (parent.closed_at is not null and not exists(select 1 from public.hof_google_store_entitlements
    where owner_id=p_owner and environment=p_environment and intent_id=p_intent)) then
    raise exception 'Current owned Google purchase required' using errcode='55000';end if;
  select * into account from public.hof_store_accounts where owner_id=p_owner and app_account_token=n.app_account_token;
  if not found then raise exception 'Saved owned Google purchase required' using errcode='55000';end if;
  select pg_catalog.array_agg(o.purchase_token_sha256) into leaves from public.hof_google_subscription_owners o
    where o.owner_id=p_owner and o.app_account_token=n.app_account_token and o.intent_id=p_intent and o.environment=p_environment
      and not exists(select 1 from public.hof_google_subscription_owners successor where successor.owner_id=o.owner_id
        and successor.environment=o.environment and successor.intent_id=o.intent_id
        and successor.linked_purchase_token_sha256=o.purchase_token_sha256);
  -- Never choose the most recent token from an ambiguous fork or unrelated pair.
  if coalesce(pg_catalog.array_length(leaves,1),0)<>1 then
    raise exception 'Unique owned Google purchase required' using errcode='55000';end if;
  return pg_catalog.jsonb_build_object('googleRecoveryContextVersion',1,'userId',p_owner,'intentId',p_intent,
    'environment',p_environment,'appAccountToken',account.app_account_token,'accountCreatedAt',account.created_at,
    'purchaseTokenSha256',leaves[1]);
end;
$$;
revoke all on function public.hof_google_purchase_recovery_context(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.hof_google_purchase_recovery_context(uuid,uuid,text) to service_role;
commit;
