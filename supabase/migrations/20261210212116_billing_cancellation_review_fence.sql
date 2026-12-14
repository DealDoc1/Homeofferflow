-- Server-only consumed reviews. No raw billing IDs, receipt or secret is stored.
create table public.hof_billing_cancellation_reviews (
  review_hash text primary key check (review_hash ~ '^[a-f0-9]{64}$'),
  owner_id uuid not null check (owner_id <> '00000000-0000-0000-0000-000000000000'::uuid),
  identity_hash text not null check (identity_hash ~ '^[a-f0-9]{64}$'),
  request_id text not null check (request_id ~ '^[a-f0-9]{32}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (owner_id, request_id)
);
alter table public.hof_billing_cancellation_reviews enable row level security;
revoke all on public.hof_billing_cancellation_reviews from public, anon, authenticated, service_role;
grant select, insert on public.hof_billing_cancellation_reviews to service_role;

create function public.hof_claim_billing_cancellation_review(
  p_owner uuid, p_review_hash text, p_identity_hash text, p_request_id text,
  p_expires_at timestamptz
) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_owner is null or p_owner = '00000000-0000-0000-0000-000000000000'::uuid
      or p_review_hash is null or p_review_hash !~ '^[a-f0-9]{64}$'
      or p_identity_hash is null or p_identity_hash !~ '^[a-f0-9]{64}$'
      or p_request_id is null or p_request_id !~ '^[a-f0-9]{32}$'
      or p_expires_at is null or not isfinite(p_expires_at)
      or p_expires_at <= clock_timestamp()
      or p_expires_at > clock_timestamp() + interval '10 minutes' then
    raise exception 'Invalid cancellation review' using errcode = '22023';
  end if;
  insert into public.hof_billing_cancellation_reviews
    (review_hash,owner_id,identity_hash,request_id,expires_at)
    values (p_review_hash,p_owner,p_identity_hash,p_request_id,p_expires_at)
    on conflict do nothing;
  return found;
end;
$$;
revoke all on function public.hof_claim_billing_cancellation_review(uuid,text,text,text,timestamptz)
  from public, anon, authenticated;
grant execute on function public.hof_claim_billing_cancellation_review(uuid,text,text,text,timestamptz)
  to service_role;
