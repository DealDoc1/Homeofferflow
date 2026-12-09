# Preserve merged diagnostics in the packages/AI release — December 9, 2026

Outcome: deploying buyer/custom document packages and uploaded-contract review
must retain the owner-only diagnostics and one-time paid-QA safeguards already
merged in PR1498. This is release preparation, not a new customer feature or a
claim that provider launch evidence is complete.

## Inputs and scope

Preserved frozen capacity candidate aa5edad228b687df78a4c721346820e237fb0d47
on codex/contract-review-pdf-capacity-dec9. Integration is on separate local
branch codex/packages-review-diagnostics-dec9 in the existing candidate checkout.
Diagnostics localac444a9d / merged89ddcb9120c99c2098f747718b7896ef942c039b
have tree39aa8ece85f0a9a70acf8ec515a38fec79b60bfc; exact remotee0d560ed CI48373042442
passed unit tests, golden rendering, signer geometry and schema preflight.

Applied the exact diagnostics delta except lib/contract_ai_review.py, which was
already byte-identical in the public candidate. Integrated admin API/controller,
allowlisted provider-state display, fixed paid-QA helper/tests and required admin
PDF/font bundle inclusion. Existing strict buyer admission remains unchanged.
Preserved the public review-only3MiB limit,25-page/1600-output limits, consent,
existing quotas, default-off activation, and customer shell255.

## Verification

96 focused tests passed,10 private-source skips:
 tests.test_contract_review_release_qa, tests.test_buyer_qa_send_recovery,
 tests.test_uploaded_contract_ai_review, tests.test_custom_document_package_ui,
 tests.test_custom_package_preparation, tests.test_custom_package_preview,
 tests.test_custom_package_disclosure_integration,
 tests.test_custom_package_source_composition.

Exact owner controller SHA256:
ad21e3a3edd0e50d8899bc884c576024f030f6ccb1f7bb0888e7486960d0cf55
Exact owner markup SHA256:
63b2114717aea9ff5ac803e586654309edb6e29600f060f818a18535bb140549
Both equal the mobile390/desktop1280 reviewed diagnostics components; reuse
that unchanged visual evidence. Both review and fixed-QA helpers are byte-
identical to the tested merged diagnostics. Existing package UI remains covered
by the actual-source focused tests; no interview or PDF mapping edits.

All four migration SHA256 values still exactly match
packages-ai-migrations-2026-12-08.json; no migrations were applied.
Full regression:3,554 tests passed,48 private-source skips,60.511seconds.
Log:/private/tmp/hof-packages-diagnostics-full.log. Whitespace checks pass.

## Release boundary

Canonical alias read still points to dpl_DsUi5rAne79PuYimLtPkCU4WW1f5; production
has not advanced to the merged diagnostics. Automatic Git deployments remain
false. No preview, deploy, schema/flag/environment change, provider signing,
paid generation, customer/partner message, credentials or new charge.

Owner is handling Google/Vercel credential replacement through manual browser
control. Do not operate the browser until control is returned. The support
follow-up is already sent; paid-QA approval remains unused. After credential
replacement: verify funded-key mapping, release diagnostics with current cost/
capacity checks, run the fixed authorized test and inspect findings. Retained
buyer completion and assembled-package final-PDF proof remain necessary before
coordinated public2/3 deployment with the four pinned migrations.
