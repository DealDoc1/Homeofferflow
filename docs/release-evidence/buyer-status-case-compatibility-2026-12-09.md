# Retained buyer lifecycle status compatibility — December 9, 2026

Outcome: recognize the same provider lifecycle status regardless of spelling
case or surrounding whitespace, without treating a different state as ready.
Production baseline89ddcb9120c99c2098f747718b7896ef942c039b /
dpl_8Nh8NjDCSK7RRnTwzTXPwvs1dysW has the same tree as localac444a9d.

## Evidence and change

Live read-only retained buyer Check still fails only draft_status and renders
API status unknown / draft flag not returned. Existing code compared the raw
status to lower-case draft and its display discarded capitalized values.
The current SignWell integration guide uses capitalized Completed in its
GET-status example; its status guide labels Draft. Case normalization is a
compatibility correction. The current retained document's exact status is not
yet established; do not claim capitalization is its root cause before live QA.

One allowlisted canonicalizer now serves diagnostic display, strict draft
admission and confirmation of an already-issued send. It strips surrounding
whitespace and lowercases strings only. Created remains Created, not Draft.
Unknown values remain unknown. No additional state can qualify as draft; there
is no substitution based on UI appearance, missing draft flag or support email.

All current identity/name/test-mode/recipient/parallel/metadata/geometry/required/
completion checks remain. Atomic claim and second readback remain. A changed
state after claim prevents sending; uncertain responses retain the reservation.
No replay, reset, new document, recipient, API action or public API shape added.

## Verification

47 focused tests pass,10 private-source skips:
 tests.test_buyer_qa_send_recovery, tests.test_contract_review_release_qa,
 tests.test_signwell_qa_transport, tests.test_operator_signing_controls_runtime.

New non-private cases isolate status spelling while holding the independent
geometry/completion evidence constant. They cover Draft/DRAFT/whitespace,
non-string and unknown values, Created and all non-draft lifecycle states,
other readiness mismatches, read-only checks, post-claim status changes,
capitalized send responses, and foreign/non-test send responses. Existing
actual-source tests remain guarded; the historical temporary source directory
is absent in this checkout and those tests were not represented as executed.

Actual owner-controller runtime confirms only ready enables Send; diagnostic
status never substitutes for readiness and arbitrary provider strings stay
hidden. No markup/styles, interview, packet source or PDF/signature mapping
changed; functional UI review suffices for this server response correction.
Full regression:3,384 tests passed,45 private-source skips,60.607seconds.
Log:/private/tmp/hof-buyer-status-case-full.log. Whitespace checks pass.

## Boundary

Local implementation only so far. No provider request/send, signing, database
reservation, migration, credential/flag change, paid generation, preview or
production deployment for this slice. The previous one-time Gemini QA remains
reserved/completed and must not be repeated. Public AI remains unactivated.
Before release: exact-tree hosted CI, fresh Vercel capacity/spend, intentional
prebuilt release, canonical authentication/runtime checks and read-only retained
buyer status verification. Only a verified ready response may enable its
existing one-time support-directed recovery; never reset that receipt.

Sources:
- https://developers.signwell.com/reference/building-with-the-signwell-api-for-ai-coding-agents
- https://help.signwell.com/article/297-types-of-document-statuses
