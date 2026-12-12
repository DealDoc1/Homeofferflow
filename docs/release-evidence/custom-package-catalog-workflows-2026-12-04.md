# Reconcile package catalog with supported workflows — December 4, 2026

## Outcome and scope

Advance original launch 2 after 1c89c63a2b0c5c618ae753476b8184851248cdb2.
The library now distinguishes existing listing/disclosure workflows from forms
that the current custom-package adapter can combine. This fixes two concrete
mismatches: seller/lease listings were labeled source-only despite their existing
guided workflows; seller/water disclosures could be selected into a package
whose prepared-form loader reads only standalone agreements.

TXR-1101, TXR-1102, TREC-55-1 and TREC-61-0 now use ready availability plus
package_mode=separate_only. Each has an Open separately action for a matching
transaction, using fixed existing listing/disclosure openers. Labels remain
visible across the full library and clarify the separate preparation/signing
path. Server validation refuses inclusion in a custom package before contacts
or source preparation are entered, with a direct separate-workflow instruction.
The well-notice dependency remains in catalog metadata for its existing flow.

Opening a separate workflow retains current package document choices in memory,
without saving contacts or changing the package. It does not claim those
separate documents have been added to the package. A missing opener now leaves
the screen and choices intact with inline recovery guidance; the old behavior
removed the screen before checking availability. No renderer, coordinates,
provider adapter, source authority or brokerage-seat gate changed.

## Verification

- 208 focused Python tests pass, zero skips, with existing private buyer source
  and IABS pins supplied. Same prior 207-module-set checks plus the catalog's
  standalone-ready/separate-only contract regression.
- `node --test tests/custom_package_*.runtime.cjs`: 43 tests pass, including
  separate-only eligibility and missing-opener preservation.
- Offline browser runner passes at 1366x1000 and 390x844. Both runs open seller
  listing, seller disclosure and lease listing through fixed existing opener
  callbacks, return to the library and verify checked package choices persist.
  It also rechecks all four libraries and buyer save/retry/reopen/stale-review/
  fictional-send/status/download. providerRequests=0; externalRequests=0.
- Final mobile disclosure and desktop lease-listing controls visually reviewed.
  Their concise Open separately buttons have document-specific accessible
  labels. No horizontal overflow or page errors in the fixture journeys.
- Node syntax and `git diff --check` pass. No full regression claim yet.

The browser validates the package-to-workflow handoff using local opener
callbacks; it does not claim a newly authenticated end-to-end listing/disclosure
signing run. Existing individual workflow release/source evidence is retained.
Private screenshots/receipt remain outside Git in the October 22 workspace's
custom-package-ui-review-2026-12-04 directory.

## Remaining end state

Combined seller/lease listing and seller-disclosure support remains unfinished
roadmap work; this checkpoint provides truthful access to their existing flows,
not a replacement claim that those combined packages are complete. Continue
assembled-candidate release verification and coordinated schema/readiness;
full regression, CI, fresh costs and actual provider/canonical evidence are
still required. Preserve the current buyer QA reservations and strict send
guards. No hosted mutation, real invitation/message, deployment or charge.
