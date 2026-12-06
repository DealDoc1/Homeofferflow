# Saved-form signing reservations — December 5, 2026

## Outcome and release boundary

One owned saved standalone agreement can now be reserved for exactly one
standalone or custom-package signing destination before any provider create,
readback or recovery/send call. This closes the locally confirmed gap where a
package tracked only itself and left its underlying draft available to another
signing path. Scope: standalone agreement sources and custom-package requests.
Seller-disclosure records retain their existing separate path; their future
custom-package adapter must extend reservation coverage before being enabled.

Implemented and tested locally on top of 51c06005. Not deployed, not GitHub-CI
verified for this head, and not provider-completed. PR1497 remains the older
CI-passed candidate. No customer or fictional provider request was sent.

## Atomic database behavior

CLI 2.81.3 generated migration 20261205030135_signing_source_reservations.sql:
b75216d69e20bf49ff44c425a9681f718da528cccd518a2b1e62200c2febfb5f

The service-only reservation table uses agreement_id as its primary key.
The invoker RPC verifies package and source ownership, bounded distinct source
IDs, expected updated_at versions and existing signing state. It locks source
rows in sorted order. The whole transaction rolls back on any conflict, so a
batch cannot reserve only its first few forms. An existing package can recover
only its original complete source set; standalone recovery stays with that
standalone source. No network check or process-local lock substitutes for this.

Package-owned source updates, including no-op updates that could activate later
triggers, are refused. Reserved sources cannot change ownership. The guard is
a narrow definer function in the nonexposed hof_signing_private schema; it only
rejects writes and checks authenticated ownership or trusted service/admin
execution. It grants no write access and returns no private reservation data.
Existing unclaimed owner writes and standalone lifecycle writes remain usable.
Deleting a package cannot free an uncertain request. Explicit source/account
deletion cleans associated reservations. No automatic expiry or blind reset.

Table RLS is enabled. PUBLIC, anon and authenticated have no table or RPC access;
service_role gets SELECT/INSERT, but cannot UPDATE/DELETE/TRUNCATE reservations.
Main and schema RPCs use SECURITY INVOKER with search_path=pg_catalog; default
PUBLIC execution is revoked. Guard schema/function permissions are restricted.
Current Supabase function and changelog guidance was checked; no SDK/CLI upgrade:
https://supabase.com/docs/guides/database/functions
https://supabase.com/changelog.md

## API and release gate

The shared delivery adapter now calls the reservation RPC before both fresh
creation and tracked recovery. Failed, missing, malformed or timed-out RPC
results stop before any provider interaction. Conflict and stale-version
messages are safe, actionable and omit provider/database bodies. Package review
identity includes its server-loaded source IDs/versions. Standalone request
fingerprints and existing provider journals stay unchanged.

The deployment readiness script now requires an exact catalog snapshot of the
reservation table columns/defaults/constraints/indexes/RLS/grants, all relevant
routine definitions/settings/permissions, the enabled guard trigger and private
schema access. Missing RPC/table, altered routine, disabled trigger or extra
browser privileges fail closed. The RPC uses exactly the checked-in catalog-only
query; it never reads application rows. Reviewed schema contract SHA-256:
9380a75a7f1ce9dec157a6cfc1c156aca90cbb434cae7af8afb8d17771d18360

Fresh read-only production catalog check confirms package table/snapshot and
reservation table/claim RPC/snapshot are all absent. Apply package table migration
20261023231729, package snapshot 20261205021444 and this reservation migration
with the application release; run both exact schema gates before deploying.
No migrations were applied and no existing hosted data or reservations changed.

## Verification

API/schema full regression: 3,500 tests in 71.182 seconds, 21 skips, no failures.
After that run, the small conflict-message/cache follow-up passes 25 focused
UI/reservation/readiness tests and the final offline browser journeys below.
Exact-head CI and the next assembled release candidate full run remain required.

Focused Python batches pass: 55 reservation/readiness/preview/delivery checks,
92 existing rendering/send/disclosure checks, and 58 sale/lease API checks (two
optional source combinations skipped in that targeted batch). Existing listing
transport fixtures were updated to acknowledge the new required internal RPC;
the first full run exposed 22 such fixture failures. They now assert exact
owner/source/version inputs instead of bypassing the reservation. A separate
source-edit test now proves refusal before even creating a private provider draft.

87 isolated PostgreSQL 17.10 assertions pass against the checked-in contract.
The server has no TCP listener and accepts no hosted URL. Independent sessions
race package/package and package/standalone claims: exactly one destination wins.
Actual observed row-lock waits cover an edit during review and a write waiting
on an uncommitted package reservation. Tests cover rollback, stable same-request
recovery, forbidden ownership changes, genuine non-admin authenticated sessions,
no-op write refusal, account cleanup, private ACLs and executable-contract drift.
No signing requests. No packages installed; the existing pinned local runtime
in the roadmap checkout was reused.

No PDF geometry changed. Browser review found the existing 409 handler overwrote
specific guidance, and the production error sanitizer only accepts known customer
message prefixes. The handler now preserves sanitized guidance; reservation and
stale-review messages use allowed plain-language wording. Worker v251 and the
versioned package asset cover this follow-up. No sanitizer rules were broadened.

Final offline phone/desktop runs load the actual production sanitizer. Both seller
and lease reservation-conflict cases preserve checked forms, hide Send, and show
“prepare a new copy”; no second request is sent. Both relevant screens were
visually inspected. Existing buyer recovery/download and all four libraries also
pass, with externalRequests=0 and providerRequests=0. Artifacts:
sibling source-reservation-ui-review-2026-12-05. Private initial/corrected/final
logs and checksums are in source-reservation-release-verification-2026-12-05,
0700/0600, outside Git. Completed-provider/canonical signing remains a separate
release requirement.

## Remaining roadmap work

Wire disclosure owner records into custom packages with equivalent reservation
coverage. Improve prepared-form discovery to identify already-reserved sources
before selection; the send boundary is already fail-closed. Finish actual
provider composition/signing/PDF evidence, exact-head CI, coordinated live schema
readiness, fresh Vercel headroom/cost checks and intentional canonical release.
Automatic Git deployments stay off. No push, preview, deployment, real provider
call, customer/partner message, paid service or duplicate scheduled report.
