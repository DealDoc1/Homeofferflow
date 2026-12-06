# Disclosure signing reservations — December 5, 2026

## Outcome and scope

Prevent a reviewed disclosure from being reused by a standalone send, combined
package, or purchase offer while another signing request owns it. Preserve
same-request recovery and existing PDF fields, recipients and delivery identity.

Scope: disclosure source reservation migration, tracked-delivery adapter,
catalog-only release check and isolated database/workflow tests. Last recorded
production revision is a8e28221; this batch makes no production change. Automatic
Git deployments remain off. No hosted SQL, provider request, customer data,
message, charge, tool installation, push or deployment.

## Implementation

CLI-generated migration 20261206053319_disclosure_signing_reservations.sql adds a
service-only/RLS disclosure reservation table. The invoker RPC
hof_reserve_document_signing_sources reserves ordinary agreements and disclosure
records in one transaction. Lock order is package, sorted ordinary sources,
sorted disclosure sources; disclosure failure rolls back ordinary claims too.
UUIDs are scoped by source table, including identical IDs in the two tables.

The RPC validates owner/current source and review versions, durable proof for
every seller, matching package sellers/property, seller transaction, absence of
named buyer receipt signers, and existing purchase/packet/provider bindings.
Package retries retain the full source set. Standalone delivery/recovery reserves
the disclosure before any provider creation, inspection or recovery.

Private rejecting triggers pin search_path and verify owner or trusted service.
They freeze package sources and seller proof after reservation; standalone
provider/journal lifecycle and review telemetry remain usable. Package deletion
does not release a potentially live signing source. Explicit source deletion and
ordinary account cleanup cascade reservation records.

The package component now supplies its render revision. The delivery adapter
accepts separate server-loaded disclosure references and submits mixed references
in one RPC; existing ordinary-only request/context behavior remains unchanged.
This does NOT yet connect disclosure selection/discovery to the catalog: those
forms remain separate until that integration is complete.

Release readiness requires the exact new catalog contract: table, constraints,
indexes, RLS/grants, RPC and private function definitions, both triggers and
private schema permissions. Missing or altered objects refuse release. Query/RPC
read catalogs only; no application rows or credentials are returned.

## Verification

- 406 focused Python workflow tests pass, 3 optional-source skips, across 62
  custom-package, seller-disclosure/review, SignWell and schema-readiness modules.
  Log: /private/tmp/hof-disclosure-reservations-focused-tests.log.
- 89 isolated PostgreSQL 17.10 assertions pass against the checked-in contract.
  Command: HOF_PG_QA_MODULES=<existing pinned local runtime> node
  scripts/qa/check_disclosure_signing_reservations.cjs.
- Actual checked-in review-revision and purchase-disclosure migrations are applied
  in the isolated fixture alongside both reservation migrations. Multi-connection
  tests observe real row-lock waits, then verify package/package, proof/send,
  edit/send and purchase/package race outcomes. Purchase binding is exercised
  through its actual offer-journal trigger, not a replacement mock.
- Tests cover whole-transaction rollback, current per-seller proof, malformed
  requests, ownership and genuine non-admin authenticated sessions, source-set
  retention, same-request retry, cross-table UUIDs, forbidden proof changes,
  telemetry, deletion and executable-contract drift.
- Offline HTTP adapter tests prove reservation refusal happens before provider
  creation/inspection/persistence and before retrying an existing document.
  Existing send-contract fixtures verify the new owner/version/review inputs
  while retaining provider field inspection and supported send options.
- Whitespace checks pass. No PDF geometry or UI markup changed; no newly changed
  PDF pages or screens require visual review in this batch. Existing sanitized
  conflict/review guidance is reused.
- The first broader test run exposed three old disclosure transport fixtures that
  treated the new RPC as a provider create. Those fixtures now validate the exact
  RPC inputs. Final broader run is clean. Initial database fixture version reads
  were corrected to use the transaction that owns the uncommitted binding.
- No full release suite was claimed or repeated for this bounded slice. Final
  assembled-candidate full suite/CI and actual-provider completion remain.

Local runtime only: no TCP listener, no hosted URL accepted, synthetic records;
database process and temporary directory removed in finally.

## Remaining release work

Connect typed disclosure selection/discovery and composition, then complete the
actual-provider package journey. Release the required schema and application
together after exact candidate CI/full verification, fresh Vercel capacity/cost
checks and canonical smoke/PDF verification. PR1497 still contains the older
candidate; this checkpoint is not covered by that older CI run. Four-launch
accounting remains 1/4.

References reviewed: [Supabase database functions](https://supabase.com/docs/guides/database/functions)
and [PostgreSQL 17 row locking](https://www.postgresql.org/docs/17/explicit-locking.html).
