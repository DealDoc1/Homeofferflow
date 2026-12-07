# AI upload-review integration — December 7, 2026

The recovered contract-review-integration-2026-12-07 checkout integrates the
disabled AI candidate with current production-equivalent c0fa70d0/a8e28221.
Current admin, Stripe, subscription, retained buyer-recovery and TXR-1508 runtime
files remain byte-identical to production. Only merge conflict: shell marker,
v249 after production v248 (reconcile if the separate v253 package ships first).
Full candidate passes 3,369 tests (45 skips); 59 focused checks pass (9 skips),
and 11 preview/offline-shell Node checks pass. Offline phone/desktop consent,
cited-page, focus-return and account-cleanup journeys pass; findings screenshots
were reviewed, external/provider requests=0. Production viewer regression is
retained against the shared citation-aware helper. No AI activation, provider
call, billing/key change, push, hosted write or deployment. Current private
project/key/budget/data handling and a permitted fictional provider run remain
unverified; November 27's prepay readback is historical. Exact final CI/release/
cost/canonical gates remain. Four-launch accounting stays 1/4.
Evidence: docs/release-evidence/uploaded-contract-production-integration-2026-12-07.md.

# HomeOfferFlow current lease release state

November 28, 2026. This checkout is the isolated release candidate, not the
historical roadmap workspace. The broader roadmap remains in that workspace.

Candidate branch: `codex/lease-listing-release-nov28`.
Path: `/private/tmp/hof-lease-release-2026-11-28`.
Production baseline: `d3b863fb4fd2f5ca96fbd86ca846bc4b6e6b5217`.

The complete TXR-1102 interview/draft/preview/recipient/dispatch path is
integrated locally. Full regression: 3,289 tests, 3,277 passed, 12 skipped.
The coordinated migration passes 22 isolated PostgreSQL checks and is not
applied live. Launch/recipient UI was reviewed at desktop and mobile sizes.
Shell candidate: v242. Existing ordinary completed-provider evidence is reused
only after verifying the unchanged renderer/helper tree and artifact checksum.

GitHub CI, fresh Vercel cost/headroom and automatic-deployment checks,
coordinated live migration/readiness, one intentional prebuilt deployment and
canonical production verification remain. Do not deploy the historical roadmap
branch, create routine previews or deploy documentation alone.

See `docs/release-evidence/lease-listing-production-candidate-2026-11-28.md`.
