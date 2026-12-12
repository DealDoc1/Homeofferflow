# Existing appraisal font-cache fix revalidated — December 9, 2026

Hosted PR1497 run 48380850140 failed the unchanged long Unicode appraisal
continuation assertion: pdfplumber extracted `(cid:1)` instead of 李. This is
the same pypdf 4.3.1 temporary-reader identity-cache defect already corrected
in preserved checkpoint 467ee7e20a4a0c6c1fdc954a8b9fb443286b61ad.

Reused that checkpoint's lib/txr_1948.py and deterministic reader-lifetime test
byte-for-byte; aligned the admin renderer revision with its existing
txr-1948-2026-11-04-reader-cache-v3. No dependency, source, font, signing field,
recipient, API shape or geometry change. Reset only a temporary reader's clone
translation after all its resources have been imported. A forced-collection
regression fails before the fix; the adopted regression checks collected readers
cannot alias a continuation import, complete Unicode and bounded reader lifetime.

44 focused tests passed. Exact reconciled candidate full regression: 3,563 tests
passed, 48 skipped, 62.850s; log /private/tmp/hof-reader-cache-reconciled-full.log.
Fresh offline matrix: 12 baseline/fixed pairs across ordinary
single/two-party, waiver, partial-waiver and long Unicode single/two-party,
each using editable tracked and synthetic flat source. All 16 fixed pages retain
complete overflow and identical pagination. Poppler comparison: zero changed
pixels across every pair. Long Unicode continuation visually rechecked; previous
ordinary/branch visual review remains applicable to pixel-identical output.
Private artifacts: /private/tmp/hof-txr1948-cache-20261209/manifest.json and
render-comparison.json. These are fictional local QA, not provider proof.

This checkpoint is local and held. PR1497 has NOT been updated with this fix;
its hosted failure must not be represented as green. The original November
evidence in the roadmap checkout records missing authenticated point-of-use
and completed provider signature/continuation review for this renderer scope.
Those requirements remain; another form's buyer packet does not satisfy them.
Do not waive preflight, silently add this renderer to a production bundle, or
claim deployment from local tests. Existing November branch is preserved.

Current production remains 405af72a82d94df3213d2f6f5fb0a7c12b39a158,
dpl_ChoJTmf3Pqv2NhPeFLATFYc5px1a. No provider request, new signature, model call,
migration, customer activation, deployment, preview or charge in this slice.
