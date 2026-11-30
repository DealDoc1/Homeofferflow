# Completed corrected TXR-1508 provider review

The current SignWell completion notification, Gmail `1a22cca8df17aa98`,
arrived November 30 at 14:10 UTC. Its X-SW-Document header matches retained
replacement `22ee6f9c-06d4-449c-ae9d-4c302b5960dc`; both approved fictional
signers are completed. No new signature, disclosure acceptance or invitation
was performed during this review. Earlier pending-signature notes are superseded
by this observed completion, not by inference from a prior approval.

The exact attached PDF was recovered privately outside Git at
`/Users/andrewchristian/.codex/visualizations/2026/10/22/01a163f4-ae3a-70f0-8267-b68fa25ab51b/showing-completed-review-2026-11-30/completed.pdf`.
It is 830,344 bytes, four pages, SHA-256
`c7df865aa7e3619bbd288d81aa93331705cb2ebcc7d9a2a69baf9a73da3b19ef`.
All pages explicitly carry the nonbinding test-mode marking. No editable fields
or Widget annotations remain. No private signing/download URL is retained here.

Visual review at 96 DPI covered all four pages: two-customer broker case,
associate mixed-representation case, long/Unicode main page and continuation.
All 12 initials and nine dates are visible above the printed rules; professional
and customer rows are distinct. Associate and other-broker checkbox selections
match their case. Full Élodie Hernández and Zoë O'Connell names remain readable
on the continuation with all three role-specific initials. No clipping, missing
mark, caption overlap or incorrect role label was observed.

`scripts/qa/audit_txr1508_completed.py` independently measures the immutable
provider PDF, requiring its exact checksum, four-page shape, test marks and
absence of editable widgets. All 12 bitmap origins/heights match the exact
reviewed candidate map uniquely, and all nine date strings are valid and clear
the source rules. The measured scale for THIS completed artifact is 0.75 points
per provider pixel with its +1/-1 origin padding; the older recovered provider
artifact used a different measured scale. No historical calibration is changed.
Field pin remains
`fb9a303670525c6719bd88e6283c99530910bd40a3d0c1eae70cc82a114233d7`.
Sanitized measurements are committed in
`tests/fixtures/txr1508_completed_replacement_geometry.json`.

23 focused tests pass with zero skips using explicit private completed-PDF
opt-in: completed replacement audit, provider-clearance guards, showing recipe
and answer bounds. Tests reject shifted, missing, duplicate/extra marks,
superseded lower positions, changed field pins, printed-rule crossings and an
unreviewed PDF. Final log:
`/private/tmp/hof-showing-completed-tests-2026-11-30.log`.

Production remains `f74dd6c1` (PR #1492). This is completed-provider evidence for
the corrected candidate, not customer-map promotion. The customer-map release
still requires a bounded implementation, focused/full regression, source checks,
exact CI, fresh spend/capacity and intentional deployment. No new deployment,
provider call, message, purchase or paid API use occurred in this review.

The exact three-row reconciliation in
`scripts/operations/reconcile_showing_completed_qa_2026_11_30.sql` passed a
transactional rollback dry run. Fresh full-row digests after rollback match the
original run, scenario and roadmap pins. Its guarded operational write records
this run/scenario as passed while preserving the overall roadmap as
in_progress/partial until the corrected customer map is promoted. Historical
expired showing and all four buyer reservations must remain unchanged.

The guarded write completed successfully. Fresh readback shows run and scenario
passed, notes phase/provider_status completed and visual_review passed; the
overall roadmap remains in_progress/partial. A second identical execution was
a no-op: all three full-row fingerprints remain identical before/after replay.
Run fingerprint is `791cf3b8478b64ffebde003f8fc3d43c`, scenario
`456df0df232c9366562a28e4822392b6`, roadmap
`c391eaea261b88508f67f109f7bd7c50`. The expired predecessor and all four buyer
full-row fingerprints still match their preserved baseline. No original
reservation, customer document, source catalog entry or customer map changed.
