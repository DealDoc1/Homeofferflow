# TXR-1102 lease-listing production candidate — November 28, 2026

## Release

Locally verified candidate on `codex/lease-listing-release-nov28`, worktree
`/private/tmp/hof-lease-release-2026-11-28`, based on production
`d3b863fb4fd2f5ca96fbd86ca846bc4b6e6b5217`.
The live Vercel baseline was rechecked: `dpl_2GWNjMaAqTLeUXVPuhN78oFBhbH9`, READY.
No production deployment or live migration occurred in this candidate work.

Scope: TXR-1102 lease listing, saved private drafts, interview, complete-packet
preview, landlord/professional recipient review and tracked parallel sending.
Integrated roadmap checkpoints `8288ec5d`, `91d554b4`, `c1cfc8d2`, `6e6c13df`
selectively; the historical roadmap branch is not a release source wholesale.
Production's strict fingerprint validation, open packet summary and existing
buyer/notices behavior are preserved. Shell candidate is v242.

## Approved source

Read-only live library verification confirms approved private source revisions
and the exact reviewed hashes, with authorization_attested=true:

- TXR-1102 / 01-05-26: `30ae702ee94d71fc2aec5717f0d1b6d78b4fea53b5b418f7d74b39f658e44657`.
- TXR-2015 / 09-01-25: `8a2439f6c191063a3abfe500d7a523e9fe9bb0265b03f663990e424ccedd3581`.
- TXR-2008 / 10-14-03: `c6aaeefec282b09d5981a76326c1fd4e2a317ee6b4618184c16cf14b3e57372b`.

Sources remain in private brokerage-form-sources storage. Source bytes are not
committed. The API checks approval, source revision and renderer hashes; rental
sources also have their pinned metadata/hash verified before composition.

## Authorization

Existing source-library authorization and agent attestation are preserved.
The authenticated agent owns each draft; source-host identity is audit data and
does not require a brokerage seat. The owner's standing roadmap/release
instruction authorizes completing this existing enhancement within its release
checks. Compensation is entered explicitly and remains negotiable; no terms or
landlord facts are invented. No new legal text or source geometry is introduced.

## Signing plan

One or two Landlords, followed in recipient identity order by the authenticated
Associate or an explicit Broker contact; invitations are simultaneous, with
apply_signing_order=false. All recipients require distinct confirmed email
addresses. IABS is information only. Unconfirmed rental facts stay for landlord
completion. Tenant execution/receipt and lead pamphlet/report delivery remain
separate, visible actions; requested-but-missing documents remain pending.
The exact reviewed packet fingerprint and map revision are required before
provider creation. Retained attempts resume their existing provider record.

## Rendered signed-PDF QA / completed signature visual QA

Reuse is limited to the existing ordinary lease specimen:
SignWell document `940f1c1a-d5be-4fff-bad3-a66d55765841`, completed by Landlord
and Associate. Its preserved 14-page completed artifact SHA-256 was rechecked:
`837d5f877d6d7a6cf7998c303b445e0ab02a4ee0219cf4f7c02b0edf6cafbfba`.
Private artifact remains outside Git under the second workspace's
`lease-listing-completed-2026-11-28/completed.pdf`.

`lease-completed-provider-review-2026-11-03.md` records the actual signed-page,
initial, signature, date and disclosure-choice review. No new signature was
submitted by this work. All eight renderer/shared-helper files listed there
are byte-identical to reviewed tree `3d912b0c837df38ed879bb3b289036e977fe7b80`
in this candidate. The ordinary adapter reproduces layout fingerprint
`43da47ab3b15cb1c0f1d3ed238690684c10628d0b3f48b64ec87fbdff3adbd74`;
its prior adapter comparison rendered all 14 pages pixel-identically to the
reviewed recipe. No PDF geometry change requires a new changed-page review.
This is not completed-provider evidence for every branch or another form.

Authenticated QA: actual owner-scoped HTTP handlers execute against fictional
auth/database/provider transports; real private source bytes pass through the
actual adapter. The ordinary mocked provider roundtrip retains 14 pages,
44 fields, four checkbox groups and two conditional rules. Dropped persisted
controls prevent sending. Account isolation, stale contacts/maps/packets,
ambiguous saves and same-provider recovery are covered. This is local QA,
not a claim of live customer execution of the unreleased endpoint.

## Regression

Final candidate full regression, pinned Python 3.12 runtime, actual lease/rental
source opt-ins: 3,289 tests, 3,277 passed and 12 skipped; 107.783 seconds.
Log: `/private/tmp/hof-lease-final-full-regression-2026-11-28.log`.
The earlier full run exposed four outdated route/registration test contracts;
updated tests retain real-start fallback and address/account isolation checks.
The final run passes. No functional candidate code changed afterward.

The isolated PostgreSQL 17 migration runner passes 22 checks: old/new form
support, unchanged rows, idempotence, RLS/private function properties, service
access, unvalidated constraint refusal and unexpected-constraint drift refusal.
No TCP listener or hosted connection is used. Migration generated by official
Supabase CLI 3.4.0:
`20261129040749_add_txr1102_lease_listing_drafts.sql`.

Current live constraint is validated and still excludes TXR-1102; this
migration has NOT been applied. It preserves all 15 existing form codes,
adds lease_listing_ready while retaining the core v1 contract, and changes
no table grants or policies. The release schema check requires lease readiness.
The release preflight now recognizes this exact activation migration and
requires lease-scoped authorization, source and signed/point-of-use QA evidence.

Baseline security advisors were inspected: two grouped schema-discovery
warnings already exist. Live catalog verification confirms RLS enabled and
anon SELECT denied on agreements, agent documents and source tables; existing
authenticated agreement/IABS access is unchanged. The synthetic runner's
direct-read denial checks describe its fixture grants, not a claim that live
authenticated owner reads are revoked. No access policy was changed.

Browser: actual integrated package chooser opens the lease interview at mobile
390×844 and desktop 1280×900; Back restores focus. Earlier scoped fixtures
reviewed all six interview steps, save/reopen/recovery and recipient/packet
review at both sizes. Fixtures use fictional data, mocked transport and CSP
blocking external connections. Google registration has companion isolation
runtime coverage; no paid Places request was made. Viewport overrides reset.

## Release authority and deployment decision

Owner standing authorization: continuously finish verified roadmap enhancements
and deploy after the required release verification and cost checks. Public
scope is preparing/reviewing the lease listing and supported landlord
attachments; no tenant signature, delivery, brokerage oversight or missing
attachment is represented as completed by this packet.

Ready for production deployment: no, until exact-commit GitHub CI, fresh
Vercel headroom/cost and disabled-auto-deploy verification, coordinated live
migration/readiness and the intentional prebuilt release are complete.
Automatic Git deployment must remain disabled. No preview, paid service,
customer/partner message, live packet or new automation was created.
Rollback: restore the previous deployment while retaining additive schema and
all saved/provider records; do not delete lease drafts or signature journals.
After deployment, verify the canonical assets, lease entry, schema capability,
private owner flow and existing seller/buyer smoke checks without customer QA.
