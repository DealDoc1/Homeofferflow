# Stripe test-webhook compatibility release candidate — November 29, 2026

Outcome: let the production webhook read the already-approved dedicated test
endpoint signing secret, preserving live-billing isolation and compatibility.
Scope: webhook configuration and failure-log redaction, admin boolean-only
readiness, regression tests and cache marker. Baseline production:
117f54f472bb3d158159f75f5bb69bd02a25cab7 / dpl_8rmGcNeKY4m5j9ctUmusAEiK72rJ.
No billing setting/credential, schema, grant, live record, packet or message is
changed. Automatic Git deployment remains disabled. One intentional release
requires full regression/CI/current capacity and spend checks; no preview.

Current metadata-only Vercel readback confirms STRIPE_TEST_WEBHOOK_SECRET is
present, sensitive and Production scoped. Live and legacy test variable metadata
remain separate. Decrypt=false; no values retrieved, printed or copied. The
previous approval/save evidence remains stripe-test-webhook-admin-readiness-
2026-10-29.md. That variable alone did not fix production: the deployed handler
still read the legacy alias. The isolated candidate is based on current
production in /private/tmp/hof-stripe-test-secret-release-2026-11-29,
branch codex/stripe-test-secret-release-nov29; do not deploy the root roadmap.

Dedicated name takes precedence, legacy name remains fallback. Existing strict
signature verification, timestamp checks and explicit live-mode separation are
preserved. Production cannot process sandbox billing events even if the allow
flag is set: its environment guard fails closed. Valid sandbox deliveries are
200 acknowledged/ignored BEFORE ledger or billing writes. Test-signed live and
invalid-signature deliveries remain 400. No event replay was done in preparation.
Failure logs now retain bounded event names/exception classes/status codes
instead of raw Stripe/transport/database/email exception bodies. Response/retry
semantics are unchanged. Admin reports dedicated-key presence only, never the
value or a claim of successful delivery. Missing-key copy accurately explains
that the legacy fallback still exists.

Focused verification: 77 tests pass in root; the isolated initial run had 76
before the new actual-module configuration case. The final full candidate run
includes that new case. Real handler tests load each explicit/legacy environment
and use locally generated fixture HMACs; valid test events are ignored with no
ledger/billing call, live payloads and invalid signatures are rejected. Existing
lifecycle/checkout suites cover live handling, isolation and redacted failure
sentinels. No real API key or provider request is used.

Both actual notice templates and existing CSS visually reviewed at 390x844 and
1280x900 with fictional boolean metrics. Document scrollWidth equals innerWidth
at both sizes, contrast/wrapping pass. CSP blocks external requests. Local tab
and server closed; viewport reset. No live customer or provider data in fixture.

State: implemented/integrated locally, focused-tested and visually reviewed;
not deployed. Candidate cache v245; root cache v433. Full regression, CI,
intentional deployment and canonical/admin verification remain. A real Stripe
signed delivery result is separate from configuration presence and must not be
claimed without observing it. No new charges or automatic deployments.

## Final candidate checks

Full candidate regression passed: 3,304 tests, 3,292 passed, 12 skips,
106.268 seconds, exit 0. Private lease sources were opted in. Negative-fixture
stdout is expected; final unittest result is OK. Log:
/private/tmp/hof-stripe-test-secret-full-2026-11-29.log. Exact-base preflight and
whitespace checks pass. Fresh rolling 24-hour deployment count is 4/12;
team dealdoc1s-projects infrastructure $0.0117639, remaining credit $19.9882361,
$3 reserve safe. Usage receipt outside Git:
/private/tmp/hof-stripe-release-usage-2026-11-29.json.
CI, intentional deployment and canonical/provider verification remain.
