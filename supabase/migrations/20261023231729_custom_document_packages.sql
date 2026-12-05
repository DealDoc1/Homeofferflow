-- Durable agent-owned state for Custom Document Package preparation.
-- Package sends and signing lifecycle remain behind the server API.

begin;

create table if not exists public.hof_custom_document_packages (
  id uuid primary key default gen_random_uuid(),
  agent_user_id uuid not null references auth.users(id) on delete cascade,
  client_request_id uuid,
  transaction_type text not null check (transaction_type in ('buyer', 'seller', 'tenant', 'landlord')),
  document_codes jsonb not null check (
    case when jsonb_typeof(document_codes) = 'array'
      then jsonb_array_length(document_codes) between 1 and 20
      else false
    end
  ),
  client_info jsonb not null check (jsonb_typeof(client_info) = 'object'),
  catalog_version integer not null default 1 check (catalog_version > 0),
  version integer not null default 1 check (version > 0),
  status text not null default 'draft'
    check (status in ('draft', 'ready_for_review', 'sent', 'signed', 'void', 'failed')),
  content_fingerprint text,
  signwell_document_id text unique,
  signwell_status text,
  signwell_delivery_journal jsonb check (
    signwell_delivery_journal is null or jsonb_typeof(signwell_delivery_journal) = 'object'
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  signed_at timestamptz
);

alter table public.hof_custom_document_packages
  add column if not exists client_request_id uuid;

create index if not exists hof_custom_document_packages_agent_idx
  on public.hof_custom_document_packages (agent_user_id, updated_at desc);
create index if not exists hof_custom_document_packages_agent_status_idx
  on public.hof_custom_document_packages (agent_user_id, status, updated_at desc);
create unique index if not exists hof_custom_document_packages_agent_request_idx
  on public.hof_custom_document_packages (agent_user_id, client_request_id)
  where client_request_id is not null;

alter table public.hof_custom_document_packages enable row level security;

-- The authenticated app API returns agent-owned package state. Keep internal
-- recipient and delivery journal data behind that API for reads and writes.
drop policy if exists hof_custom_document_packages_select_own
  on public.hof_custom_document_packages;

revoke all on table public.hof_custom_document_packages from public;
revoke all on table public.hof_custom_document_packages from anon;
revoke all on table public.hof_custom_document_packages from authenticated;
grant all on table public.hof_custom_document_packages to service_role;

commit;
