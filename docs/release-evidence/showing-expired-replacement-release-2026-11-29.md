# Isolated showing-form replacement QA release

Outcome: enable one necessary fictional replacement for the exact expired
TXR-1508 placement test while preserving all historical reservations. Candidate
is isolated from production `47d8d60b59668989b4ff9e47844d0a293f6be56e`.
Scope is the fixed showing recipe, read-only predecessor gate and tests only.
No migration, customer renderer/map, signature geometry, public UI, API contract,
native source, dependency or environment variable is changed. Automatic Git
deployment stays disabled. The web shell remains v245 because browser assets
are byte-identical; no cache invalidation is needed for this backend-only change.

Approved source and authorization: existing private TXR-1508 02-25-26 source
SHA-256 `b0c9a058a1333b4ee46f9fbaab2a54d306f8b087bca6d7c9b417ee95e52ede40`;
existing approved source-vault attestation and owner release authority remain.
The source was downloaded through the existing signed-in Storage UI, with no
credential extraction, new permission or public source exposure.

Signing plan: two existing approved QA inboxes, explicit test mode, parallel
completion, no reminders and no added signature page. The fixed gate checks
the exact predecessor run/document/receipt, source revision, metadata, recipients
and expired status before source access or a new revision-specific reservation.
Active, completed, unknown or mismatched predecessor responses fail closed.
The existing reserve-once coordinator protects concurrent and ambiguous sends.
No old run is reset, changed, replayed, cancelled or relabeled passed.

Rendered signed-PDF QA boundary: the existing expired packet cannot be finished.
This release enables QA only; it does not promote the customer signing map.
The locally rebuilt four-page specimen is byte-identical to the previously
reviewed candidate, PDF SHA-256
`345cbfa8e8495a3f65438d960eff18c10c06b7c8730040a8fcb01db808e86295`,
with all 21 field placements retaining SHA-256
`fb9a303670525c6719bd88e6283c99530910bd40a3d0c1eae70cc82a114233d7`.
Reuse the unchanged unsigned-page review; no new completed-provider visual pass
is claimed. Both fictional signers and final corrected PDF review remain required
before any later customer-map promotion. No actual agreement is replaced.

Regression and UX: 99 focused actual-source checks pass at the local source
checkpoint `75500cb1`. The isolated application diff is identical to that slice.
Fixed failure messages report nothing was sent; existing owner controls and
recovery remain unchanged. No public layout or screenshot is changed.
Full candidate regression passed: 3,313 tests in 98.402 seconds, 3,285 passed
and 28 environment-dependent private-source skips. Log:
`/private/tmp/hof-showing-expired-release-full-final-2026-11-29.log`.
The first run stopped on a missing local IABS hash setting; supplying its
recorded checksum fixed test setup without changing application code. Exact
isolated actual-source reconstruction independently matches all four PDF pages
and all 21 fields. The unchanged customer map and public assets match production.
Exact-commit CI must still pass before release.

Fresh pre-release cost checks: November 29, 22:31 UTC, 4/12 rolling deployments;
infrastructure usage $0.011802872196, remaining credit $19.988197127804,
$3 reserve preserved. Receipt is
`/private/tmp/hof-showing-release-usage-2026-11-29.json`. SignWell account billing
independently shows Free API with unlimited test API documents. No plan change,
payment or billable live packet is authorized. Recheck release capacity/spend
through the existing intentional production workflow immediately before deploy.

Release authority: the owner's standing roadmap authorization applies to this
bounded QA-enablement work. No customer/partner outreach or new charges. Full
release/schema/project/author/cost gates are retained. Use one intentional
prebuilt production workflow after exact CI, with no preview. After release,
verify canonical API/PWA, unchanged public asset hashes, owner-only access,
the live predecessor gate and ledger preservation. Any necessary test create
must use the existing fixed owner control; no arbitrary request settings.
