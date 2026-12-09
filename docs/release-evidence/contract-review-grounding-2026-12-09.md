# Contract review evidence grounding — December 9, 2026

Outcome: reduce factual checkbox/date errors in uploaded resale-contract review.
Scope: shared Gemini request construction, bounded PDF layout excerpts, tests;
no renderer, customer UI, response schema or activation changes.
Last verified production: 405af72a / dpl_ChoJTmf3Pqv2NhPeFLATFYc5px1a.
Constraint: customer review remains off; the v1 one-call approval is consumed.
No new generation, token-count request, deployment, migration or charge here.
Completion evidence: real-PDF extraction across all water paths, split-year
preservation, count/generation request parity, authorization/quota regressions,
visual comparison with fictional source pages, then a separately authorized
live model evaluation before any accuracy or customer-readiness claim.

The actual v1 model reported §7I(3) selected though §7I(1) was checked and called
June 30 + printed 20 + filled 31 conflicting. The same PDF's pypdf layout
extraction preserves `qX (1)` versus unchecked alternatives and `June 30, 20 31`.
This correction supplies those original fragments as bounded untrusted data,
with PDF page references, alongside the unchanged inline PDF. It does not
derive selected choices from printed option text or invent a normalized date.
Instructions require inspecting marks, combining a visibly adjacent printed
century and filled year, and abstaining when text/visual evidence conflicts.

At most one water excerpt (2,600 characters) and one closing excerpt (800) are
included; extraction stops once both are found. Missing anchors, scanned text,
unknown layouts and extraction failures supply no supplement. Original PDF
visual review remains necessary. Embedded instructions stay untrusted data;
there are still no tools, URLs or remote-file operations in the model request.
No new runtime dependency. Same model, 1,600 output cap, 25 pages and 3 MiB bound.
Token counting and generation now use one request builder so supplementary
content cannot escape the fixed QA input budget. Existing v1 receipt/no-replay
reservation is unchanged and must never be cleared or rerun.

44 focused cases pass, including real renderer PDFs for all three water choices,
unchanged unchecked choices, named provider, split closing year, no invented
normalized date, scans/malformed fallback, exact count/generation parity and
existing authorization/consent/quota/no-replay gates. The actual fictional pages
5 and 6 were visually checked again against the extracted fragments; no PDF
was changed. Full regression: 3,566 tests passed, 48 skipped, 60.548s; log
/private/tmp/hof-review-grounding-full.log. git diff --check passed.

This proves the model receives better evidence, not that it now reasons
correctly. No live model evaluation of this correction has occurred. Customer
activation and the AI accuracy gate remain held. This branch also contains the
separate, locally verified but unreleased TXR-1948 checkpoint 4023edca; do not
deploy that renderer without its documented signing/source evidence. A future
owner-diagnostics-only release should isolate these three review files rather
than silently importing unrelated held renderer work.
