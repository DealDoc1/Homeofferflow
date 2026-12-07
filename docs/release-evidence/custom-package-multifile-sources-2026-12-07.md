# Separate-record package source verification — December 7, 2026

## Outcome and scope

Close a local verification gap before the custom-package release: the existing
actual-source test used one bundled representation/notice/IABS file. That test
cannot establish correct per-file signature arrays for two independently
selected prepared forms. This slice adds an actual API preparation test for
separate TXR-1507 and TXR-1506 records in both selected file orders, with IABS
appended through the existing information-document path.

Fresh read-only GitHub main is a8e28221afed5fdceee89a2d2e2488a0f03e6dc8.
Application implementation remains e1b6fdd4. No runtime, renderer, coordinate,
source, schema, API or UI asset change. No deployment, hosted request, secret
access, new packet, charge or customer/partner message. Git deployments remain
disabled; all previous provider reservations are unchanged.

## Checks and review

New tests/test_custom_package_multifile_sources.py executes the actual
_prepare_agent_document_package_signing method with licensed, SHA-pinned blank
sources and saved IABS. All database/storage responses are intercepted fixtures.
Each unexpected operation fails the test. Contacts use example.test; these
outputs are not ready-to-send invitations or completed signatures.

Eight source cases pass: ordinary one-client, two-client, broker and long/Unicode
continuation, each agreement-first and notice-first. Assertions cover:

- Requested file order even when database rows arrive in another order.
- Correct source PDF page streams and media boxes in both provider files.
- Exact shared-renderer field arrays with local page numbering and recipient
  roles, including independent continuation lengths.
- One IABS append to the first selected file; no fields on IABS pages and no
  duplicate inclusion. Saved IABS snapshot/owner arguments are checked.
- Stable simultaneous invitations, draft preparation and omitted empty groups.
- Two bounded source GETs, owner-scoped initial reads, correct file names and
  information-document metadata.

Focused command (actual source opt-in supplied): project runtime Python
-m unittest tests.test_custom_package_multifile_sources
tests.test_custom_package_source_composition tests.test_agent_document_package_rules
tests.test_custom_package_disclosure_integration -q.
Result: 29 tests, 0 skips, all pass in 0.835 seconds. The new test contains eight
subcases; do not report those as eight independently counted unittest methods.
A deliberate in-memory corruption assigning the first file's field map to the
second file produces eight detected failures and zero errors. No corruption was
written to source. Syntax and whitespace checks pass.

Rendered and visually reviewed ten selected execution/continuation pages across
ordinary single-client, two-client, broker and long/Unicode cases. Guides show
legible execution fields above their lines, correct professional/client labels,
continuation text and initials areas, with no file-order shift. These are
unsigned field guides, not provider-rendered completed signatures. Existing
customer UI is unchanged; no new browser/device UX claim.

Private artifacts: sibling multifile-source-review-2026-12-07 directory (0700),
32 unsigned/guide PDFs, source/field manifest, ten PNG pages, two review sheets,
focused log and checksums. All 46 listed artifact hashes were independently
re-read and matched. Licensed PDFs/IABS remain outside Git. The system Python
lacked Pillow; rendering used the existing project runtime without installation.
The system Python cache permission prevented py_compile; compile() and the
actual test imports verified syntax without cache writes.

## Remaining release requirements

This improves local source/topology evidence only. Actual multi-file provider
completion and completed-PDF/current-map review remain required. The retained
single-file buyer draft does not supply that evidence. Do not bypass its
status/reservation guards or treat this offline fixture as a replacement send.

Prior CI47616296785 covers the unchanged application implementation but predates
this added test. No CI rerun or full-suite repeat was needed during this
test-only slice; the final release candidate must include the new check and
pass exact-head CI. Coordinated schema readiness, fresh cost/capacity checks,
intentional production deployment and canonical verification remain open.
