# Existing ordinary lease QA completed and reviewed — November 3, 2026

## Exact existing packet and authorized action

Packet: QA ONLY - ordinary lease listing - 3d912b0c837d.
Provider document: 940f1c1a-d5be-4fff-bad3-a66d55765841.
Pinned renderer tree: 3d912b0c837df38ed879bb3b289036e977fe7b80.
QA recipe: txr1102-ordinary-rental-disclosures-2026-10-20-v1.

The owner explicitly approved completing this same fictional Associate signer
in the existing invitation. The connected main inbox contained the Landlord
invitation; the fixed QA recipe identified the separate Associate mailbox.
That mailbox was already signed in in the owner's Chrome session. Used its
original October 21 invitation, not the Landlord link as another identity.
The exact signer page displayed the matching packet name, the test-mode/not
legally-binding notice, completed fields, and Final Step / Agree & Finish.
Dismissed the test notice and finished the already-prepared Associate signature.
SignWell then displayed Document complete and stated that the completed copy
would be emailed. Inbox delivery is not asserted.

No new packet, create request, send/resend, reminder, customer/partner message,
credential entry or paid service was used. Finalizing the approved test signature
is the external mutation. Provider completion notifications are part of that
existing two-recipient QA workflow; no manual email was sent. Temporary Chrome
mail/signer tabs were closed and the original inbox account menu restored.

## Downloaded completed artifact

Downloaded through the original signer page's PDF control and preserved the
provider-returned PDF unchanged in a private local QA folder:
/private/tmp/hof-lease-completed-qa-2026-11-03/Completed-ordinary-lease-QA.pdf

- 14 pages, 1,640,557 bytes.
- SHA-256: 837d5f877d6d7a6cf7998c303b445e0ab02a4ee0219cf4f7c02b0edf6cafbfba.
- Test-mode Not Valid / NOT LEGALLY VALID markings are present as expected.
- No AcroForm /Sig certificate field; this is the test-mode provider copy, not
  evidence of a production cryptographic certificate or appended audit trail.
- Original download remains in Downloads; no signed PDF was edited or flattened.
- PDF, review PNGs and checksum manifest stay outside Git. Private folder mode
  0700 and PDF/manifest mode 0600. No invitation link/token is committed.

## Actual completed-provider visual review

Used the PDF skill's read/render workflow. Poppler rendered full pages 11–14 at
1400-pixel scale and the relevant footer strips on pages 1–10. Reviewed every
listing page's Associate/Landlord initials, page 11 execution signatures/dates
and Associate role checkbox, page 12 flood choices and Landlord signature/date,
page 13 lead choices and lower Associate signature/date row, and page 14 known-
lead explanation and initials. The expected five signatures appear on the right
roles/rows; date text is above its line and legible. Tenant receipt/checks,
Tenant signatures, second Landlord and other-agent rows remain blank.

The reviewed fictional choices are: not aware of the floodplain; aware of prior
flooding; known lead hazards; no lead reports. The required known-lead explanation
is visible on its continuation page, with no clipped text. The no-report details
box remains empty. Intentional test watermarks are not a production layout defect.
This is one ordinary single-Landlord/Associate specimen, not all transaction
branches or a buyer/custom-package signing specimen.

Git comparison against the pinned renderer tree confirms no changes to
lib/txr_1102.py, lib/lease_disclosures.py, lib/listing_packet.py or their local
render helpers lib/brokerage_defaults.py, lib/pdf_text.py,
lib/txr_addenda_layout.py, lib/txr1501_answers.py and lib/txr_1101.py.
The separate fixed operator recipe was added after that renderer commit; its
reviewed source/geometry pins remain the identifiers above.

## Focused checks and truthful release boundary

Existing pinned runtime: tests.test_lease_listing_signing_qa,
tests.test_listing_packet, tests.test_lease_disclosures and tests.test_txr_1102
report 57 tests, OK with 18 skipped private-source-dependent cases. These skipped
cases were not executed or substituted with the completed PDF as a blank source.
No full regression rerun was needed for a signing-evidence-only checkpoint.

Provider completion and ordinary-specimen signed-PDF placement are now verified.
The previous pending Associate signature is resolved. This does not release any
customer workflow or clear other listing/sale specimens, buyer/custom-package
field-payload QA, actual-source test cases, migration/schema coordination,
authorized agent point-of-use UX, full release-candidate regression, current
cost/project checks or release authority. No deployment or preview occurred;
automatic Git deployments remain disabled. Continue the roadmap with the
remaining specific dependencies rather than re-reporting this signature pending.


## Subsequent actual-source verification

Recovered and hash-verified the original private lease inputs. The selected
lease/shared-composer suites' 67 unique cases all passed across a main run and
one targeted TXR-1101 source follow-up, replacing the earlier private-source
skips for those cases. Current ordinary output reproduces the exact reviewed
layout pin. See lease-source-backed-readiness-2026-11-03.md. No provider request,
PDF geometry change, new packet or deployment occurred during that follow-up.
