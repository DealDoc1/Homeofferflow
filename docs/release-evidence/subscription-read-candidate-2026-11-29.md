# Owner-scoped subscription display API — November 29, 2026

Outcome: reuse stable server business-data access for account onboarding and
future native clients. Scope: authenticated read-only load_agent_subscription,
allowlisted projection, both web bootstrap readers, stale-response guards and
focused tests. Current production baseline is 28b6820141085a14a54e5f36382b8c9f8b9c5ac3.
No schema, billing write, Stripe request, entitlement calculation, signing or
PDF change is included. No new service or cost. Automatic Git deployment stays
disabled; no preview or documentation-only deployment.

The prior local API implementation was not deployed. It is now integrated on
current production in /private/tmp/hof-subscription-read-release-2026-11-29,
branch codex/subscription-read-release-nov29. The server verifies the session,
rejects client-selected account/billing data, requests only eight display fields
and excludes owner/Stripe identifiers. Missing row stays null; duplicate or
malformed store shape fails closed. Known storage failure returns sanitized 503.
Existing customer inactive and platform-admin free_admin fallback rules remain.
The old early browser subscription insert path is removed from this candidate.
No row is created by opening the account screen.

Both web readers now discard success AND failure after an account/token/epoch
change or a newer refresh. Six executable actual-helper/loader runtime cases
cover request shape/authentication, null and bad responses, missing token,
customer/admin fallback, cross-account late success/failure and same-session
refresh races. Existing billing-card copy/layout and fallback logic are reused;
UX review is source plus executable state transition review, not a new browser
screenshot or device claim.

Focused candidate: 73 Python tests pass across subscription projection,
platform-admin fallback, actual-loader runtime and OnDemand brokerage launch.
The six Node runtime checks pass; root customer-audience runtime also passes
36 checks. Root focused subscription run passes 13 tests; isolated candidate
passes 12 because its older fallback suite has one fewer source assertion.
No tests or verification mutate live customer billing or signing records.

State: locally implemented, focused-tested, UX/state-transition reviewed;
not deployed. Historical root shell will be v432; isolated candidate shell v244.
Full regression, CI, current live schema/cost headroom and one intentional
prebuilt release with authenticated canonical readback remain before launch.
Do not ship the historical roadmap branch or its untracked mobile folder.

## Final candidate verification

Full isolated candidate regression passed: 3,297 tests, 3,285 passed, 12 skips,
106.444 seconds, exit 0. Private lease sources were opted in. Existing negative
fixture stdout is expected; unittest result is OK. Log:
/private/tmp/hof-subscription-full-2026-11-29.log. Exact-base preflight and
patch whitespace checks pass. Existing deploy author is unchanged.

Live catalog confirms all nine queried column contracts (verified owner plus
eight display fields) exist with expected UUID/text/integer/Boolean/timestamp
types. No subscription/customer row was read for that schema check. No
migration or grant change is required. Fresh Vercel headroom: three rolling
24-hour deployments / 12 limit. Existing team context is dealdoc1s-projects,
infrastructure $0.0106294, credit remaining $19.9893706, reserve $3 safe.
Usage receipt: /private/tmp/hof-subscription-release-usage-2026-11-29.json.
Automatic Git deployment remains disabled. CI and intentional deployment with
canonical/authenticated verification remain; no deployment claimed yet.
