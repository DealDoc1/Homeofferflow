# Saved lease-listing preview — November 28, 2026

Implemented and tested locally, not deployed. Follows draft checkpoint
`8288ec5d`. Baseline remains production `d3b863fb4fd2f5ca96fbd86ca846bc4b6e6b5217`;
this slice used no live mutations, messages, provider requests, paid calls,
remote builds or deployment slots.

## Behavior

The existing authenticated `preview_agreement` API now renders an owned saved
TXR-1102 draft through the reviewed lease renderer and lease packet composer.
It revalidates saved answers, source approval and revision, and uses the
agent's own professional context. Optional brokerage membership supplies
identity details; source ownership does not gate access.

Selected IABS comes only from the authenticated owner's exact saved profile
object, with record/version/size checks before and after loading. Missing IABS
is explicitly pending. Selected rental flood and lead forms resolve approved,
attested private library revisions, enforce source metadata/path and downloaded
SHA-256 checks, and retain their existing landlord completion controls and
remaining actions. Missing library documents remain pending; a mismatched or
unreadable source fails the preview instead of silently omitting it. Tenant
execution/receipt and landlord disclosure answers are never inferred.

The preview does not update the saved agreement or create/send a provider
document. Customer lease dispatch remains outside the signing allowlist.
Rental answer schemas, PDF renderers, geometry and composition rules are
unchanged. The shared sale preview behavior remains covered by its API tests.

## Verification

Pinned runtime, with exact private source opt-ins:

```text
python -m unittest tests.test_txr1102_preview_api tests.test_txr1102_draft_api tests.test_txr1101_api tests.test_txr_1102 tests.test_lease_disclosures tests.test_listing_packet -q
```

107 tests ran: 105 passed, two other opt-in checks skipped. Log:
`/private/tmp/hof-lease-preview-tests-2026-11-28.log`.
The new six tests cover owner denial, retired/revised sources, altered saved
parties, pending documents, tampered source hashes, unsafe storage paths,
owner IABS loading, and the real private-source render/composition boundary.
All HTTP traffic is mocked and provider traffic is forbidden.

The real-source ordinary case reproduces the retained reviewed recipe's
14-page count, extracted text on every page, and exact layout fingerprint
`43da47ab3b15cb1c0f1d3ed238690684c10628d0b3f48b64ec87fbdff3adbd74`.
Poppler rendered both outputs at 1100 pixels: all 14 PNG files were byte
identical. Page 14 was also visually inspected; no new geometry or layout
difference was introduced. Earlier branch/single-signer/Unicode renderer
evidence remains applicable to unchanged renderers; this ordinary comparison
does not claim fresh completed-provider proof for every branch.
Private comparison artifacts are under
`/private/tmp/hof-lease-preview-2026-11-28/`, outside Git.
`git diff --check` passed. No browser interview was added or visually reviewed.

## Next coordinated slice

Build the guided interview and review/entry/reopen surfaces on the saved-draft
and preview APIs, exposing pending documents and landlord/tenant remaining
actions clearly. Complete recipient confirmation and dispatch safeguards,
coordinate the TXR-1102 database constraint with that code, then perform
applicable workflow/browser and final release checks. Do not deploy this API
slice independently or present it as a live lease workflow.
