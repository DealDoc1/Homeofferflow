-- Revalidate billing at first launch; replay stays recovery-only. No new grants or API shape.
begin;
create or replace function public.hof_begin_native_purchase(p_owner uuid,p_intent uuid,p_request_hash text,p_app_account_token uuid)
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
    -- Recheck under the same owner lock used by store verification/application.
    -- Lock mutable web billing rows before reading: a committed concurrent webhook
    -- must be visible before the first OS launch is authorized.
    perform 1 from public.hof_subscriptions where user_id=p_owner order by id for update;
    if exists(select 1 from public.hof_store_verification_leases where owner_id=p_owner
        and finished_at is null and lease_until>pg_catalog.clock_timestamp())
      or exists(select 1 from public.hof_google_store_entitlements where owner_id=p_owner and environment='Production'
        and (state not in ('expired','pending_canceled') or checked_at<pg_catalog.clock_timestamp()-interval '2 minutes'))
      or exists(select 1 from public.hof_store_entitlements where owner_id=p_owner and environment='Production'
        and (state not in ('expired','revoked','superseded') or checked_at is null
          or checked_at<pg_catalog.clock_timestamp()-interval '2 minutes')) then
      raise exception 'Existing purchase requires recovery' using errcode='55000';
    end if;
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
commit;
