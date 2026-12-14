-- Only a current owned initial verification lease can complete its observation.
begin;
create function public.hof_apply_apple_initial_entitlement(
 p_owner uuid,p_intent uuid,p_nonce uuid,p_lease_token uuid,p_original text,p_transaction text,
 p_product text,p_billing text,p_state text,p_valid_until timestamptz,p_auto_renew boolean,p_checked_at timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare lease public.hof_store_verification_leases%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hof.subscription-checkout.v1:'||p_owner::text,0));
 select * into lease from public.hof_store_verification_leases where owner_id=p_owner and intent_id=p_intent
   and lease_token=p_lease_token and finished_at is null and lease_until>pg_catalog.clock_timestamp();
 if not found or not exists(select 1 from public.hof_store_entitlements e
   join public.hof_native_purchase_reservations n on n.intent_id=e.intent_id and n.owner_id=e.owner_id
   where e.owner_id=p_owner and e.intent_id=p_intent and e.check_nonce=p_nonce
     and e.checking_original_transaction_id=p_original and e.check_started_at>=lease.started_at
     and n.store='apple' and n.started_at is not null and n.abandoned_at is null) then
   raise exception 'Current owned initial Apple verification required' using errcode='55000';end if;
 perform 1 from public.hof_subscriptions where user_id=p_owner order by id for update;
 if (select count(*) from (select 1 from public.hof_subscriptions where user_id=p_owner limit 2) rows)>1
   or exists(select 1 from public.hof_subscriptions where user_id=p_owner
     and (status is null or status not in ('beta','canceled','incomplete_expired'))) then
   raise exception 'Existing subscription requires recovery' using errcode='55000';end if;
 return public.hof_apply_apple_entitlement(p_owner,p_intent,p_nonce,p_original,p_transaction,
   p_product,p_billing,p_state,p_valid_until,p_auto_renew,p_checked_at);
end;
$$;
revoke all on function public.hof_apply_apple_initial_entitlement(uuid,uuid,uuid,uuid,text,text,text,text,text,timestamptz,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.hof_apply_apple_initial_entitlement(uuid,uuid,uuid,uuid,text,text,text,text,text,timestamptz,boolean,timestamptz) to service_role;
commit;
