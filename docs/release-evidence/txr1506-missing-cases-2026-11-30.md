# TXR-1506 uncovered-case preparation

Outcome: prepare only missing broker-role and long/Unicode consumer-notice
checks, reusing the already-passed ordinary two-consumer/associate component.
Scope: offline specimen builder and focused tests; production remains
`f74dd6c1a24e7516e4d55489474d207f24dea575` (PR #1492). No production source,
renderer, signing map, UI, schema or provider operation changed. No deployment
is needed for this local QA tool and no paid service is invoked.

`scripts/qa/txr1506_missing_cases.py` reads only the exact approved 06-15-26
blank, refusing other bytes before rendering. Its three cases are:

- One consumer and broker, standard answers: composite pages 1–6, 9 fields.
- Two consumers and broker, long/Unicode answers: pages 7–13, 19 fields.
- Two consumers and associate, long/Unicode answers: pages 14–20, 19 fields.

The artifact contains 20 pages and 47 namespaced fields. Every production field
retains its type, rectangle, required flag, recipient ID and case-relative page.
Original production roles remain intact: this is **not** a two-inbox provider
request. Any future reserved provider recipe must explicitly review that mapping.
The manifest explicitly records nothing_sent=true, completed_provider_review=false
and recipient_roles_remapped=false. The CLI has no send option and refuses to
reuse an output directory, preserving earlier annotations and review artifacts.
Private output directory/files use 0700/0600 permissions.

Actual-source artifacts are outside Git:
`/Users/andrewchristian/.codex/visualizations/2026/10/22/01a163f4-ae3a-70f0-8267-b68fa25ab51b/txr1506-missing-review-2026-11-30/`.
Source SHA-256:
`df83ca9db03a72c22da12838254915c3b34a9a4ac7f057340c454b73bc0055b4`.
Prepared packet SHA-256:
`645393f6fffe82913356b9db81ff6dc5f53d707f61736d1f0943c526a6dca791`.
Field SHA-256:
`bcd7c680ff908574aab41a86e98b6c0da0029576a70769b0cde94cdc224e0434`.
Versioned visible-glyph-positions-v2 layout:
`992f03f059bb556795f52da6d94ed955f4f7ebf7f1231db5a21bb4f88cf9f632`.
Raw PDF/content-stream hashes remain separate diagnostics.

Focused verification, with existing approved private source opt-in:
`python -m unittest tests.test_txr1506_missing_cases tests.test_txr1506_answer_bounds tests.test_txr_1506_renderer tests.test_txr1506_completed_provider_audit -q`.
All 19 tests pass, zero skips. The first new role assertion incorrectly expected
client1/client2 instead of the renderer's existing numeric 1/2 IDs; the assertion
was corrected after inspecting actual fields, without changing production roles.
Checks cover source rejection before rendering, no repeated covered case,
artifact preservation, complete production-map equality including continuation
roles, full Unicode answer preservation and the existing completed-case audit.
Final log: `/private/tmp/hof-txr1506-missing-tests-2026-11-30.log`.

Poppler 72-DPI visual inspection: composite pages 6, 12, 13, 19 and 20. The
single-consumer execution page, both long-answer execution pages and each
role-specific continuation are legible, source-bounded and show correct role
labels, full accented names and notice text with clear initials space. Poppler
emitted fontconfig cache warnings but completed successfully; the produced
images were inspected. No new source text or geometry was introduced.

No invitation, provider request, final signature, customer/partner message,
database mutation, new charge or deployment occurred. This preparation is
locally tested and visually reviewed; it does not close the full TXR-1506
roadmap row. Remaining evidence: a deliberate reserved fictional provider
recipe for these missing cases, any required final-disclosure consent, and
completed-provider PDF review. Do not resend the already-covered ordinary case
or change the released customer map based on unsigned artifacts alone.
