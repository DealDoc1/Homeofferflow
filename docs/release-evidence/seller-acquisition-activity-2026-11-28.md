# Seller acquisition activity uses accurate units

Outcome: make seller/FSBO acquisition decisions from correctly labeled activity.
Scope: two existing Admin cards, their shared display helpers, focused rendering
regressions and shell cache marker. Authoritative production is lease release
6ac5b2586f8e74a5ab8177fe153e843a7d937c86 / dpl_GRKyd6wuJEfs6t2f6kph2rouwrSr.
Automatic Git deployments remain disabled. No preview or deployment occurred.

The API uses raw event counts for fsbo_landing_viewed/cta_selected,
fsbo_support_paths_expanded and fsbo_guide_viewed/cta_selected. These are not
matched visitor cohorts. The homebuyer/agent correction is already deployed;
the seller and FSBO guide cards still claimed percentage conversion and unique
visitors for repeated actions. Those two cards now compute display ratios from
counts, use actions per 100 landing or guide views, retain channels/surfaces
with actions but no recorded view, and explain repeat/direct entries. Support
expansions are labeled as events. Legacy percentage values cannot override the
correct units. Shared helper's optional unit is restricted to two fixed labels;
existing homebuyer/agent defaults are preserved. Other funnels and downstream
seller-review cohort metrics are outside this slice. Backend API field names,
values, events, database and privacy behavior are unchanged.

Validation:
- Two new actual-card tests failed before the change, then passed.
- Eight Node helper/card checks pass, including missing denominators, measured
  zero, repeated actions, direct entry, escaping and unchanged existing cards.
- 94 focused Python tests pass: test_fsbo_landing_funnel,
  test_homebuyer_landing_funnel, test_agent_landing_funnel,
  test_admin_funnel_activity_runtime and test_public_pwa_install_funnel.
- Fictional localhost fixture extracts actual changed cards/helpers and existing
  CSS. Phone 390x844 and desktop 1280x900 visually reviewed; document scrollWidth
  equals innerWidth at both widths. Long activity units and missing-view notes
  wrap without clipping. CSP prevents external connections. No customer data,
  provider request, visitor identity, live event or outbound message was used.
  Temporary server/tab closed and viewport reset.

Implemented locally, focused-tested and visually reviewed. Not deployed.
Local historical shell v431 is not the next production version: isolated release
must port this bounded diff onto current production and bump shell v242 to v243
(or recheck if production changes). Do not deploy the historical roadmap branch.
Run the full suite once on the final release candidate, then normal CI/preflight,
fresh headroom/spend, one intentional prebuilt release and canonical verification.

## Isolated production candidate

Ported only the two-card/helper/test diff onto verified production 6ac5b258
in /private/tmp/hof-seller-acquisition-release-2026-11-28, branch
codex/seller-acquisition-release-nov28. Production cache marker is v243.
No renderer, signing, API, schema, workflow or deployment-setting change.
The root historical branch and its untracked mobile folder are not shipped.
The fictional review above uses identical card/helper text to this candidate.

Final candidate full regression: 3,289 tests, 3,277 passed, 12 private-source
skips, 106.727 seconds, exit 0. Lease private sources were opted in. Log is
/private/tmp/hof-seller-release-full-2026-11-28.log. Existing negative-fixture
messages in stdout are expected; unittest's final result is OK. Patch checks
and exact-base release preflight passed with the existing deploy author.

Fresh pre-release Vercel readback: two rolling 24-hour deployments of the
12-deployment limit. Existing team context dealdoc1s-projects is verified.
Infrastructure use $0.0104484, credit remaining $19.9895516, $3 reserve safe.
Raw sanitized usage receipt stays outside Git at
/private/tmp/hof-seller-release-usage-2026-11-28.json. Automatic Git deployment
is false in vercel.json. CI, one intentional production workflow and canonical
verification remain required before claiming deployment. No preview created.
