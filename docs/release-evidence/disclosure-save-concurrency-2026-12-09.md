# Seller disclosure save concurrency — December 9, 2026

## Finding and outcome

Inspection while planning native disclosure preparation found that the existing
web update did an owner-scoped read and then PATCHed by ID/owner/brokerage/status/
no provider ID, without the read version. A second agent edit could commit in
between and be overwritten. The browser also read response preservation data from
its refreshed list cache rather than the snapshot actually opened in the form.

The existing disclosure-review database trigger already prevents erasing a signing
journal/provider ID and protects content after signing; this work does not claim
that production lacked those database protections. The HTTP save now avoids the
race, reports a clear conflict and preserves the editing state.

Before implementation, seven new handler tests reproduced the missing stale-
version checks, missing atomic predicates and untrusted success handling (five
failures/two missing-filter errors). Fictional HTTP fixture omits database triggers;
its signing-journal case demonstrates the HTTP gap, not a production database
bypass. Real trigger/row-lock tests are described below.

## Implementation

The existing update route accepts optional expectedUpdatedAt. Current web edits
send the exact timestamp captured on opening, including all database microseconds.
Malformed supplied versions stop before a write. Old callers omitting the field
retain API compatibility and still use a server-captured atomic version.

The owner/brokerage-scoped saved row now includes updated_at. Mismatched presented
version refuses before PATCH. The PATCH adds exact server-read updated_at plus
response_data->_hof_signature_delivery IS NULL, keeping status=draft and no
provider ID. Timestamp is URL-encoded without JS Date/float conversion. No private
answers are copied into the URL. PostgreSQL rechecks these predicates after row
lock waits; a losing save changes zero rows. Existing review/journal triggers stay.

Zero-row results return HTTP409/refreshRequired. Missing/malformed server versions,
transport/malformed/foreign/partial replies or unchanged save-version replies are
unconfirmed (503), never success. A valid representation must match exact requested
ID/owner/brokerage/status/prepared content and reset review fields, with no provider
ID and a fresh timestamp. Database trigger timestamps are accepted as the returned
version; they need not equal the application clock.

The browser pins a copied opened snapshot in a per-card WeakMap and its exact
version separately from the refreshing saved list. Successful verified replies
immediately replace both, so rapid next saves use the new version even if a list
refresh is old. New disclosure creation remains unchanged; after creation the next
save uses the returned ID/version. New-listing/handoff resets clear the snapshot.

On known409, on-screen entries stay unchanged, instructions ask the agent to keep
a copy/reopen the saved disclosure, and the stale form’s seller-review target is
cleared/disabled. Explicit reopening adopts the latest saved content/version.
Unconfirmed saves keep the existing check-saved-disclosures guidance. Starting a
save aborts an earlier preview so its late result cannot replace conflict guidance.
No auto-resave, overwrite, preview generation, review email or signing request.

No source/parser, PDF, coordinates, signing recipients, database schema/RLS,
allowance, subscription or native binary changed. This public web/API fix is
independent of the held package migrations and native feature release.

## Evidence

10 handler tests cover concurrent edits, stale opened versions, claims even without
timestamp change, tracked/status races, microsecond precision, healthy/legacy saves,
bad/missing versions and malformed/foreign/partial/stale replies. Existing review
revision test now supplies its actual saved timestamp and asserts explicit409.

Seven actual web load/save-handler runtime checks cover pinned snapshot/version
versus refreshed cache, retained entries/disabled review/no success preview,
explicit reopening, immediate next-version saves, create→edit, invalid replies,
stale account and aborted old preview. Ten existing interview-details checks still
pass. Python wrapper includes the new web checks in the main regression suite.
46 focused Python checks pass; 17 focused web runtime checks pass. The existing
23-case listing/disclosure handoff runner is included: its isolated context now
provides the new WeakMap, and actual GET-only requests plus snapshot/version
retention on Keep and clearing on explicit replacement are asserted.

Existing isolated PostgreSQL runner extended with real guarded-save predicates and
independent connections. **121 combined checks PASS** using the existing pinned
PostgreSQL17 runtime, actual review/questionnaire/purchase-binding migrations,
synthetic rows and private Unix socket, no TCP listener. Proves first-save-wins,
waiting stale editor changes zero rows, explicit fresh save works, signing claim
wins without losing its journal, and absent versus explicit-null/reserved JSON
semantics. Runner stops its own isolated server in finally; terminal exit0 and
postmaster.pid absence check passed. No installation or existing service changed.

One hosted **read-only constant VALUES query** independently confirms PostgreSQL
JSON predicate semantics: unclaimed=true, reserved=false, explicit_null=false.
No application table/customer row read or write. Supabase changelog and official
PostgREST filter/update docs were checked; no relevant SDK/CLI/schema change is
introduced. References:
https://supabase.com/changelog.md
https://docs.postgrest.org/en/stable/references/api/tables_views.html

Actual website CSS/card/interview/load/save handlers reviewed offline with
fictional replies at390x1000 and1366x1000: conflict, unconfirmed and explicit reopen.
Unsaved Unicode fields remain intact, all guidance readable/no horizontal overflow,
status visible after settled scroll. No external requests, real API saves, PDF
previews or sends. Fixture outcome: one synthetic POST per reached state; zero
previews. Local screenshots are not authenticated hosted acceptance.

Full native **1,423 pass, zero failures/skips**, 3.216s. Final backend candidate: **3,833 tests, OK, 48 existing skips**, 63.067s,
via PYTHONDONTWRITEBYTECODE=1 <existing-runtime>/bin/python -m unittest discover -s tests -q.
git diff --check clean. First backend run caught the missing snapshot
store in the isolated handoff fixture; it was corrected and strengthened, focused
checks passed, then the candidate suite was repeated. No production code changed
after that first candidate run.

Logs /private/tmp/hof-disclosure-save-red.log, hof-disclosure-save-focused.log,
hof-disclosure-save-affected.log, hof-disclosure-save-web.log,
hof-disclosure-save-postgres.log, hof-disclosure-save-full-backend.log,
hof-disclosure-save-full-backend-final.log,
hof-disclosure-save-full-native.log. Visuals/receipt:
/private/tmp/hof-disclosure-save-visual-20261209/; renderer sibling .mjs.
Portable tests/runner cases committed. Temporary fictional artifacts are not
transfer assets. Native bundle graph is unchanged; prior e9455c79 local bundle
proof retained, not rerun for this web/API-only change.

## Release boundary / next

Implemented/tested/visually reviewed locally; not deployed or production verified.
Next isolate this fix on current production/main, complete isolated candidate CI
and fresh cost/headroom checks, then one intentional prebuilt production release
and canonical verification. No native binary or held package migration required
for this independent fix. Do not deploy the native branch wholesale. Preserve
current public PDF/source/Gemini/owner-diagnostic fixes and disabled Git deploys.

Native disclosure interview/save/review remains roadmap work; it was not added by
this race fix. Owner TestFlight0.1.0(4) unchanged. Last verified production
ce20ff7b /dpl_8S6w1QFJb799YrCGFvdvDKsqvPtp retained, not refreshed here.
No hosted writes, customer/partner messages, provider/model calls, cloud builds,
previews/deployments, new dependencies/charges or automation.
