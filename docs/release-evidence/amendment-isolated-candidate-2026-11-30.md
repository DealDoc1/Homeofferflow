# Amendment replacement isolated release candidate

Outcome: safely enable one fictional amendment replacement after independently
verified expiry, preserving the original reservation and customer signing map.
This is QA enablement, not a completed customer-form launch.

GitHub main was freshly verified as
`606c72fcb5c3ecda3d84c0ee2ed9bf382993cebe` on November 30. The bounded
implementation from roadmap checkpoints `6ea023467` and `4e0b01892` was applied
without conflicts to `/private/tmp/hof-amendment-expired-qa-release-2026-11-30`,
branch `codex/amendment-expired-qa-release-nov30`. Historical checkout changes
and unrelated roadmap state were excluded.

Full regression: `python -m unittest discover -s tests -q`, using the existing
pinned runtime and opt-in private buyer fixtures with their recorded IABS pin.
**3,327 tests ran in 107.856 seconds: 3,299 passed, 28 environment-dependent
skips.** Log: `/private/tmp/hof-amendment-release-full-2026-11-30.log`.
Whitespace passes. No application code changed after this result.

The isolated actual-source preparation contains five cases, seven pages and
24 signing fields. Source SHA-256 remains
`d12909bcbd014080948eb6f9771231ba1b1d98c64eaf07e87ab0faa1118b8d36`;
fields remain
`8b7e2fc87889ab1816e534be095edb0897d3ffc130d762025e70781f525ca6ee`;
visible-glyph-positions-v2 layout remains
`a9fae3131eafa8a2d2b9e5a86f87d473b348f8f7e2fd391d0d8234f94eef8ff7`.
Raw candidate packet hash is
`b20b00134c9e72b2aaeb614bff4379f711bdf06d2da1f3c216c710e9344d73da`.
All seven Poppler 72-DPI PNGs are byte-identical to the November 29 reference
artifacts, including signer-count branches and Unicode continuation pages.
Comparison and artifacts: `/private/tmp/hof-amendment-release-layout-2026-11-30/`.
This establishes unchanged rendering, not completed-provider PDF approval.

Diff review confirms the customer renderer, public index/service worker,
showing QA recipe, schema, dependencies and environment settings are unchanged.
Existing owner controls and reserve-once recovery are retained. No new public
UI, native-device review or live browser review is claimed.

No push, PR, CI dispatch, production deployment, database mutation, provider
request, invitation, final signature, purchase or new charge occurred in this
slice. Automatic Git deployments remain disabled. Before deployment: refresh
main, pass exact-head CI and release preflight, independently confirm current
cost/capacity and included provider test allowance, then use the intentional
prebuilt workflow. Before any replacement: exercise the exact predecessor guard
and verify old receipts unchanged. New signatures and completed-provider PDF
review remain separate required evidence.
