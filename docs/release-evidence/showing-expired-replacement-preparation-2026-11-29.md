# Prepare one protected replacement for expired showing QA

Outcome: resume the missing completed-provider TXR-1508 clearance review without
resetting or replaying its expired reservation. Scope: the fixed operator-only
showing recipe, its pre-reservation identity/expiry check and regressions.
Production baseline remains `47d8d60b`; no release or provider send occurred.
Automatic Git deployments remain disabled. Keep this QA-only change isolated
from unrelated historical source before any intentional production deployment.

The old document `64a23541-7738-462f-ba5f-0aaa25e1c950` is expired, confirmed
in SignWell November 29. Its original run
`1f033d4b-58ea-46c6-940f-17795e14d22b`, production environment, scenario
`5d409d9a-98ae-40e1-9fa1-2da1251cb0bc`, prior QA revision and source commit
were independently read from the ledger. None is changed.

The new fixed revision is `txr-1508-2026-11-29-expired-replacement-v3`.
Before downloading source or reserving a new attempt, it verifies that exact
historical run/receipt and makes a redirect-refusing read of that exact provider
document. Identity, test mode, reviewed source commit, name, metadata, parallel
signing and the two approved inboxes must match, and status must be expired.
Already reviewed, active, completed, unknown, malformed, failed or redirected
responses refuse the operation with fixed sanitized wording. The existing
new-revision unique reservation still prevents concurrent/ambiguous retries.
Checking or repeating a recorded new attempt does not invoke the preparation
gate or send another packet. Customer routes cannot supply custom inputs.

The name/subject/message identify a replacement for expired QA, and fixed
metadata identifies the prior document. Source, renderer, corrected candidate
map, customer map, recipients, signing order, provider transport and completion
controls are unchanged. No third inbox, credential retrieval, new permission
or historical receipt mutation is introduced.

Validation:
- 99 focused tests pass, zero skips, covering replacement identity/expiry,
  guard sequencing, sanitized failures, new reservation only, concurrency,
  ordinary coordinator behavior, actual-source transport, readback, corrected
  geometry, rendering, customer geometry baselines and signing request paths.
  Log: `/private/tmp/hof-showing-replacement-focused-2026-11-29.log`.
- The initial 65-test run had one private buyer-source skip. Supplying the
  existing private source directory closed that skip in the final run above.
- Downloaded the approved source using existing authenticated Supabase Storage
  UI; SHA-256 matches `b0c9a058a1333b4ee46f9fbaab2a54d306f8b087bca6d7c9b417ee95e52ede40`.
- Rebuilt the actual three-case/four-page specimen and validated its payload.
  Its PDF is byte-identical to the reviewed candidate:
  `345cbfa8e8495a3f65438d960eff18c10c06b7c8730040a8fcb01db808e86295`.
  All 21 fields retain hash
  `fb9a303670525c6719bd88e6283c99530910bd40a3d0c1eae70cc82a114233d7`.
  Reuse the unchanged four-page visual evidence in
  `txr1508-provider-clearance-2026-10-13.md`; no new signed-PDF pass is claimed.
- Private source, unsigned specimen and manifests are outside Git under the
  second workspace's `showing-replacement-private-2026-11-29/`, directory 0700,
  files 0600. No PDF or recipient data is added to Git.
- Source UX review: fixed failure wording says nothing was sent; the existing
  owner control, two-inbox completion and reserved-attempt recovery remain.
  No public layout changed or new browser screenshot is claimed.
- `git diff --check` passes.

Implemented and locally verified only. Next: port this bounded diff to fresh
production main, run exact-candidate regression/release checks, confirm fresh
Vercel headroom and provider allowance, then one intentional prebuilt release
if justified. Only after the deployed guard verifies the exact predecessor may
the existing owner control create one necessary fictional replacement. Complete
both authorized signing/disclosure steps and inspect the final corrected PDF
before promoting the customer map. Do not reset the old run or label this
preparation a form launch. No customer packet, provider create/send, email,
database write, preview, deployment or new charge occurred in this slice.
