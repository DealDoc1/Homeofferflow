# Owner verification release — December 9, 2026

User outcome: confirm existing buyer QA delivery without resending, and prepare
one separately approved accuracy evaluation of the improved contract review.
Scope: owner admin UI/API, strict retained-buyer read-back, shared review request
and fixed v2 QA identity; related tests and evidence only.
Production base freshly verified: 405af72a82d94df3213d2f6f5fb0a7c12b39a158,
READY canonical dpl_ChoJTmf3Pqv2NhPeFLATFYc5px1a, exact local base tree698ffafb.
No renderer, source, font, geometry, signing fields, customer API activation,
schema migration or public package changes. Held appraisal4023edca excluded.

## Implemented and verified locally

Strict delivery read-back: same fixed document/recovery identity, all original
identity/test/source/parallel/recipient/geometry/required/control pins. Repeated
send requests remain a no-op before source/provider access. Read-only failure
remains reserved; success reports sent without changing historical notes or
claiming signatures are complete. Details: buyer-delivery-readback-2026-12-09.md.

Contract grounding: original PDF plus bounded untrusted page-labelled water
and closing excerpts preserve actual marks and printed-century/date fragments.
Actual product tests cover all three water paths and split year. Count/generate
share one request. No new dependency/model/tools; same input/output limits.
Details: contract-review-grounding-2026-12-09.md. This is improved model input,
not proof of live accuracy. Customer review remains disabled.

V2 uses fixed run f3e6a9db-a60b-4655-bad3-f3b4bc1de2c8 and revision
contract-review-fictional-grounding-2026-12-09-v2. Existing consumed v1 ID,
revision, receipt and no-replay reservation remain intact. Only code-pinned
check/run actions select v2; custom IDs/PDF/prompt/model/billing are rejected.
Same fictional12-page server recipe; owner+admin, fingerprint match, explicit
confirmation, <=20,000 counted input/1,600 output, durable unique claim,
compare-and-swap receipt and no replay. Maximum configured estimate$0.0074,
proposed approval cap$0.05 existing funded credit. NO new paid approval obtained
and NO model/count request or v2 reservation performed. Do not run until approved.

Focused51 tests passed,9 private-source skips. Full3397 tests passed,45skips,
61.009s (/private/tmp/hof-verification-release-full.log). Whitespace clean.
Actual admin markup/controller tested offline at390/1280, zero network, distinct
v1/v2 actions, v1 stays disabled, explicit v2 confirmation, single-flight,
saved/uncertain results disable repeats, read-only check clears confirmation,
no overflow and sanitized errors. Mobile screenshot visually inspected.
Artifacts: /private/tmp/hof-release-diagnostics-ui/verification-v2.cjs,
v2-390.png and v2-1280.png. No PDF generation/signing changes in this release.

## Cost and release constraints

Fresh dashboard: Nov22–Dec22 credit usage$0.34/$20 (up to1hour reporting lag),
$19.66 remaining, above$3 reserve. Billing connector returns404 Plan not found;
UI establishes current spend rather than interpreting API failure as no credit.
Connector lists exactly2 production deployments in preceding24hours, below12.
Project dashboard explicitly shows no connected Git repository; vercel.json
retains git.deploymentEnabled=false. No automatic Git deploy or preview.
Protected workflow will recheck schema/target/spend/capacity before prebuilt
production deploy. Do not change that workflow or waive any check.

Local checkpoint ready for exact-tree hosted CI. Not merged, deployed or
production verified at this evidence checkpoint. Existing buyer initials/signing
approval remains pending. No provider/model/customer/partner message or charge
in this slice. Future canonical read-only checks must verify delivery and both
fixed QA receipts after an authorized release; paid evaluation remains separate.
