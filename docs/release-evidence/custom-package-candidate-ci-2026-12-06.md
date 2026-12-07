# Custom package candidate CI and release readback — December 6, 2026

## Verified candidate

Existing draft PR1497 was fast-forwarded, without force, from bf0d10f7 to
67860bb15e6793aeb4f4acfe9c64271f871b8fb6. The remote Git tree is exactly
b781eb1ec27f15a9b5511f4c5386a16f156acdbf, matching locally verified implementation
checkpoint e1b6fdd40857552a8ede5114d3a7365d30380a4b. Only tracked reviewed files
were uploaded; ignored/untracked assets were not included. No local fetch,
reset, conflict resolution, merge or push was used.

[Exact-head CI 47616296785](https://github.com/DealDoc1/Homeofferflow/actions/runs/47616296785)
completed successfully. All steps pass:
- Committed comparison whitespace.
- 3,526 tests in 195.640 seconds, 48 skips.
- Approved golden packet rendering.
- Standalone TXR signature geometry.
- Supabase branch preflight.

Local verification of the same tree was 3,526 tests with 38 skips. These are
distinct environments and coverage claims. Optional private sources account
for different skip counts; completed-provider signing is not inferred.
PR remains OPEN/DRAFT and its Supabase Preview check is SKIPPED.

## Current production, costs and schema

Fresh GitHub main and Vercel production deployment agree:
a8e28221afed5fdceee89a2d2e2488a0f03e6dc8,
READY dpl_DsUi5rAne79PuYimLtPkCU4WW1f5. Canonical production remains
https://www.homeofferflow.com. This work did not deploy the candidate.

Production source vercel.json still has git.deploymentEnabled=false. Vercel
deployment history reports zero deployments after this candidate update,
including after CI completion. No routine preview was created.

The billing connector returned Plan not found; the existing protected-main,
read-only capacity workflow was used instead, without changing billing.
[Capacity check 47616347374](https://github.com/DealDoc1/Homeofferflow/actions/runs/47616347374)
passed at 2026-12-06 06:08:01 UTC:
- 0 deployments in rolling 24 hours, conservative threshold 12.
- Infrastructure credit used $0.03 during November 22–December 21.
- $19.97 unconsumed, with $3.00 reserved.

This is a dated readback, not permission to skip a fresh check immediately
before release.

A catalog-only production read confirms the package table/snapshot, ordinary
reservation table/snapshot and disclosure reservation table/mixed RPC/snapshot
are all absent. No application rows were read for this schema check. Required
coordinated migration order remains:
1. 20261023231729_custom_document_packages.sql
2. 20261205021444_custom_document_package_schema_snapshot.sql
3. 20261205030135_signing_source_reservations.sql
4. 20261206053319_disclosure_signing_reservations.sql

Do not apply unrelated historical migrations or activate the candidate without
the exact schema checks and completed provider evidence.

The unchanged local release preflight against production-equivalent c0fa70d0
passes. That preflight reports no protected source/coordinate change; it does
not establish multi-file provider completion.

## Exact signing dependency

The signed-in browser is unavailable in this session. A fresh Node runtime
capability check reports no browser or agentBrowser handle. A read-only macOS
Chrome fallback failed inside the restricted session; the scoped approved
fallback then ended with AppleEvent timed out (-1712). No browser credentials
were extracted, no signing action was taken, and no provider request was sent.

A narrowly scoped read of retained fictional QA run
da451911-ec05-47bd-a6ea-7a574b5f1774 confirms its saved receipt is still
unconfirmed/created, test_mode=true, associated with the retained draft
fdaf5aae-6ddd-48af-a76d-d1dc0e2d4136. This is persisted receipt state, not a
fresh SignWell status query. No reset, new packet, resend or recovery was
performed. An authenticated provider/browser path must inspect the retained
request before taking further action; the assembled multi-file candidate also
still needs completed-provider signing/PDF review.

No request for a new login is justified by these checks: provider authentication
itself was not inspected. The evidenced missing capability is browser control.

## Checkpoint and remaining work

PR title/body now describe the final package implementation and outstanding
release requirements. No production schema write, deployment, customer/partner
message, signing invitation, new charge or automation change occurred.

Private tree/commit/ref inputs, exact-tree verification, CI/capacity receipts,
sanitized logs, migration SHA-256 values and verified checksums (15 files) are
preserved outside Git in the sibling package-release-verification-2026-12-06
directory. Evidence-only local commits after e1b6fdd4 do not change its
CI-verified application candidate.

Remaining: authenticated provider completion, coordinated schema/readiness,
fresh capacity check at release, one intentional production release and
canonical authenticated workflow/PDF verification. Four-launch accounting stays
1/4. Keep the standing goal active and continue independent safe roadmap work
while signing access is unavailable.
