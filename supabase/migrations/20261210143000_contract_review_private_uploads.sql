-- Coordinate with the large-contract upload API and authenticated cleanup job.
-- No client table/object policies: browsers receive only an insert-only signed
-- upload capability for one server-selected PDF path. No IABS policy changes.
begin;
create table public.hof_contract_review_uploads (
  id uuid primary key,
  -- No cascading auth FK: cleanup metadata must survive account deletion until
  -- Storage API deletion is confirmed. No customer names, filenames or findings.
  owner_id uuid not null,
  byte_size integer not null check (byte_size between 5 and 20971520),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  status text not null default 'pending'
    check (status in ('pending','processing','completed','failed','cancelled')),
  created_at timestamptz not null default now(),
  cleanup_after timestamptz not null default now() + interval '2 hours 5 minutes'
);
create index hof_contract_review_uploads_cleanup_idx on public.hof_contract_review_uploads(cleanup_after);
alter table public.hof_contract_review_uploads enable row level security;
revoke all on public.hof_contract_review_uploads from public, anon, authenticated;
grant select, insert, update, delete on public.hof_contract_review_uploads to service_role;

create function public.hof_reserve_contract_review_upload(p_id uuid, p_owner uuid, p_bytes integer, p_sha256 text)
returns setof public.hof_contract_review_uploads
language plpgsql security definer set search_path = '' as $$
begin
  if p_id is null or p_owner is null or p_id = '00000000-0000-0000-0000-000000000000'::uuid
    or p_owner = '00000000-0000-0000-0000-000000000000'::uuid
    or p_bytes is null or p_bytes not between 5 and 20971520
    or p_sha256 is null or p_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid contract upload';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(7313023121::bigint);
  -- At most 200 MiB of unpurged PDF capacity across this feature. Expired
  -- records still count until actual Storage API removal is confirmed.
  if (select count(*) from public.hof_contract_review_uploads) >= 10 then
    return;
  end if;
  return query insert into public.hof_contract_review_uploads(id,owner_id,byte_size,sha256)
    values(p_id,p_owner,p_bytes,p_sha256) returning *;
end;
$$;
revoke all on function public.hof_reserve_contract_review_upload(uuid,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.hof_reserve_contract_review_upload(uuid,uuid,integer,text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('contract-review-uploads','contract-review-uploads',false,20971520,array['application/pdf']::text[])
on conflict(id) do update set public=false,file_size_limit=20971520,allowed_mime_types=array['application/pdf']::text[];
-- Restrictive policy also protects this bucket if an older permissive policy
-- elsewhere in the project is broader than intended. Other buckets are unchanged.
create policy hof_contract_review_uploads_deny_client on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'contract-review-uploads')
  with check (bucket_id <> 'contract-review-uploads');
commit;
