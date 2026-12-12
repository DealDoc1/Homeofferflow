# Custom package dashboard integration — December 4, 2026

## Outcome and scope

Original launch 2 advances after 9d5c95e753bf39489c7160f187d064c0765a7408.
The production-base dashboard now opens the reusable package dialog. Scoped
client-name handoff is wired to the existing short/long representation and
consumer-notice dialogs. Account changes remove package state and pending
handoffs. Existing transaction interview/Google address behavior remains.

The historical index was not copied. Only the dashboard entry, three prefill
calls, one account cleanup call, package CSS and versioned asset inclusion were
ported. Worker v248 advances to v249 and precaches the same versioned script.
The package UI is ported with its mature search, keyboard/focus, contact
validation, owner-draft recovery, preparation/check/review/send and signed
status/download behavior. The current package summary hides recent rows so
stale list labels do not compete with signer review or current signed status.
No API, schema, renderer or signing coordinates change in this checkpoint.

## Verification

- Project Python: tests.test_custom_document_package_ui,
  tests.test_pwa_baseline, tests.test_pwa_update_experience,
  tests.test_pwa_shared_context_privacy_runtime and
  tests.test_agent_package_handoff_status_runtime: 38 tests pass.
- `node --test tests/custom_package_*.runtime.cjs`: 41 tests pass.
- `node --test tests/service_worker_offline_shell.runtime.cjs`: two tests pass.
- `git diff --check` and Node syntax checks pass.
- Actual browser fixture runner scripts/qa/check_custom_package_dashboard.cjs
  passes at 1366x1000 and 390x844 using current index CSS and the actual package
  asset in a minimal dashboard shell. It exercises all four transaction library
  screens, multi-character search, buyer starter selection, two client contacts,
  uncertain-save preservation and same-key retry, close/reopen via recent draft,
  omitted-form check blocking, signer review, explicit send, status refresh,
  signed-PDF download and state cleanup. No page errors or horizontal overflow.
  Every request is intercepted; providerRequests=0 and externalRequests=0.
- The runner uses an independent temporary headless Chrome profile with existing
  local Playwright dependencies. It does not access the signed-in user browser.
  The first restricted launch failed; the scoped local run succeeded. Early
  harness-only mismatches (missing fixture packageId and expected filename)
  were corrected before the final passing run; no customer API change was
  needed to make those fixtures pass.
- Screenshots cover all four libraries plus details/review/signed state at both
  sizes. Final visual inspection covered mobile buyer library, mobile details,
  mobile signer review and desktop signed state. Text has readable contrast;
  contacts stack on mobile, the send control is reachable and visible, and
  current signing status is not accompanied by a stale recent-draft label.

Private browser output: October 22 workspace/
custom-package-ui-review-2026-12-04 (0700 directory, 0600 screenshots/receipt).
Browser receipts represent fictional fixture sends/downloads, not actual
provider completion or real PDF validity. Backend actual-source/provider-state
coverage is recorded separately in the prior composition/delivery evidence.

## Remaining release work

Reconcile the historical catalog's seller-listing availability and which
separate disclosure workflows can actually be combined; the current UI must
not imply universal package support from the presence of a source alone.
Complete coordinated package schema/readiness, assembled-candidate full
regression/preflight, fresh CI/cost/capacity and production/provider workflow
verification. Existing reserved buyer QA records remain untouched. This is a
local, tested, visually reviewed checkpoint; no deployment or launch completion.
No hosted mutation, customer invitation/message, routine preview or charge.
