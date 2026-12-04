# Custom package draft foundation — December 4, 2026

## Outcome and release boundary

Agents can validate a custom document selection, save shared client details,
reopen an owned draft and retrieve a bounded recent list through the existing
signed-in API. This checkpoint isolates the mature historical draft foundation
onto c0fa70d0959b, whose tree matches production a8e28221 (84b6da98).
It is implemented and tested locally, not deployed or customer activated.

Scope: three private draft helpers and five authenticated actions in
api/admin-dashboard.py; shared catalog/business rules; the existing historical
20261023231729 migration; schema snapshot/audit and focused tests. No signing,
PDF coordinates, dashboard UI, billing or existing helper behavior changes.
AST comparison proves every pre-existing top-level helper unchanged.

## Reliability and user-facing API behavior

- Caller identity comes from the verified session; every read/update filters
  by agent owner. No brokerage-seat or platform-admin gate is added.
- Client request UUID provides owner-scoped duplicate-create recovery; a reused
  key with different content is refused. Recovery retains signed/sent state.
- Edits require expected integer version, draft status and no provider ID.
- Saved IABS identity is loaded by the server for its owner, never supplied by
  the browser. Profile storage paths and delivery journals are not returned.
- The recent list is limited to 25 entries and excludes client emails.
- Uncertain saves return 503 with reopen/recent-package guidance, without an
  automatic write retry or backend error detail.
- Runtime handler tests verify signed-in save/reopen/list, no admin gate,
  authentication failure, rejected browser-controlled state and save recovery.
  No visual browser review is claimed because no UI changed.

## Verification

Project runtime: txr1101-runtime/bin/python.

- `python -m unittest discover -s tests -p 'test_custom*' -q`: 45 tests pass.
- `python -m unittest discover -s tests -p 'test_agent_document_package_rules.py' -q`:
  15 tests pass.
- `HOF_PG_QA_MODULES=<existing-local-postgres-runtime>/node_modules node
  scripts/qa/check_custom_document_packages_schema.cjs`: 51 assertions pass
  on isolated PostgreSQL 17.10, no TCP listener or hosted connection, zero
  signing requests. The first restricted attempt could not allocate shared
  memory; the scoped local retry passed and cleaned up its temporary server.
- `git diff --check`: pass.
- Read-only production information_schema check on acqylchftrjjoablvqyq returns
  no hof_custom_document_packages table on December 4. No migration applied.
- Checked current Supabase Data API grants/RLS guidance and changelog; no SDK
  or CLI upgrade introduced. Existing migration copied intact, not regenerated.

## Remaining launch work

This is progress toward original launch 2, not another completed launch.
The existing draft migration must be coordinated with the eventual package
API/UI activation and catalog snapshot match, then authenticated live save/
reopen and signing/provider completed-PDF evidence. Port reviewed UI and
preparation/send integration separately, preserving current production fixes.
Full regression belongs to the assembled release candidate, not this local
foundation. Preserve strict retained-buyer send guards; do not reset or resend
reserved QA packets on inference. Automatic Git deployments remain off.
No deployment, hosted mutation, provider request, customer message or charge.
