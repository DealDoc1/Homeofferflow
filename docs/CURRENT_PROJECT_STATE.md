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
