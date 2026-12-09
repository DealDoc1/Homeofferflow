# AI uploaded-contract review production integration — December 7, 2026

## Bounded outcome

Recovered preserved candidate 94a444fc into the linked checkout
contract-review-integration-2026-12-07 on codex/contract-review-integration-dec7.
Integrated production-equivalent c0fa70d0 (same source tree as released a8e28221)
without altering the missing historical temporary worktree or its branch.
Fresh GitHub main still reports a8e28221afed5fdceee89a2d2e2488a0f03e6dc8.

The merge had one conflict, the installed-shell version. Candidate shell v249
follows production v248. This number must be reconciled with any later release
before activation; the separate unreleased package candidate uses v253.

Production admin dashboard, Stripe webhook, subscription projection, retained
buyer recovery and released TXR-1508 source code are byte-identical to c0fa70d0.
Runtime differences against production are limited to the existing AI endpoint,
uploaded-review helper/UI and shell marker. Existing offer-model selection and
privacy/response fixes remain intact.

The production PDF-viewer regression that an older AI checkpoint had removed
is retained and adapted to the shared page-aware preview helper. Eleven actual
Node runtime checks verify unsandboxed PDF viewing, citation fragments, original
downloads, keyboard focus and offline-shell behavior.

## Verification

- 59 focused Python checks pass, 9 optional-source skips: uploaded AI review,
  existing offer review, cost/source contracts, Stripe test webhook,
  retained buyer recovery, subscriptions and lease draft API.
- Full assembled candidate: 3,369 tests in 55.297 seconds, 45 skips, zero failures.
  Command: project runtime Python -m unittest discover -s tests -q.
  Log: /private/tmp/hof-ai-integration-full-2026-12-07.log.
- All 11 preview/offline-shell Node runtime checks pass.
- New reusable scripts/qa/check_uploaded_contract_review_dashboard.cjs exercises
  the actual review UI, shared preview helpers and CSS at 390x844 and 1280x1000.
  It intercepts every request and uses fictional PDF/results, not a customer
  contract or Gemini. Both viewport journeys pass consent-before-send, exact PDF
  request, page-2 navigation, Escape/focus return and account cleanup. External
  requests=0; provider requests=0. No overflow observed.
- Both findings screenshots were visually inspected: readable file/consent and
  findings text, cited-page control, and uncertainty wording.
- Private screenshots/receipt/checksums are in the sibling
  ai-contract-review-ui-2026-12-07 directory. The initial fixture tried writing a
  seek-dependent PDF to stdout; it was corrected to use a memory buffer before
  the final successful browser run.
- No PDF renderer/signature coordinates changed. Existing source/output parsing
  and schema tests remain green. Whitespace and new-script syntax checks pass.
- Release preflight is run after the merge checkpoint, so it compares the
  integrated committed tree rather than the older pre-merge HEAD.

## Activation remains off

Missing ENABLE_GEMINI_CONTRACT_REVIEW defaults to disabled; focused tests verify
that a configured key alone never enables file reads/processing. No activation
flag, API key, billing setting, rate-limit configuration, live database, partner
message, preview deployment or production deployment was changed. No Gemini
generation request or new charge occurred.

Current public [billing guidance](https://aistudio.google.com/docs/billing#verify-billing)
still distinguishes paid-tier history from serving readiness. Current
[service terms](https://aistudio.google.com/docs/terms#paid-services) distinguish
active paid-project processing from unpaid services. These documents were read
without credentials or generation. They do not verify the private project's
current state.

The last private readback on November 27 found unfinished prepay setup. It is
historical, not a current balance assertion. Production key-to-project mapping,
active paid-service data handling, available authorized budget/cap and a permitted
fictional end-to-end provider run remain unverified. Do not switch confidential
contracts to unpaid processing or create/fund another project to bypass these
dependencies.

Before launch: verify those account/provider requirements, reconcile the final
release base/shell, finish exact-head CI and fresh release cost/capacity checks,
then intentionally deploy and verify the canonical workflow. Four launches
remain 1/4. This checkpoint advances #3's local readiness; it does not activate it
or replace #2's outstanding completed-signing verification.
