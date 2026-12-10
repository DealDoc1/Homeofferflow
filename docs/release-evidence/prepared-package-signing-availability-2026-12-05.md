# Prepared form signing availability — December 5, 2026

## Local outcome

On top of 4bb67a0a, the package picker identifies saved forms already used by a
different signing request before they can be selected. Its own reserved forms
remain usable when reopening that same package. This complements the atomic
send guard; a discovery result is not a lock and cannot authorize sending.

The prepared-form API accepts an optional packageId and adds signingAvailability:
available, this_package or other_request. Legacy context-free requests still work,
but reserved forms are never marked reusable without matching package context.
No other package ID, provider ID, contact email or reservation journal is returned.

The reservation lookup is one extra bounded batch read, filtered by authenticated
owner and the at-most-100 source UUIDs already selected by the owner-scoped draft
query. No per-row network lookups. Empty lists skip it. Missing/malformed/duplicate/
unexpected reservation results fail the lookup rather than imply availability.
The UI keeps the saved package and its existing retry flow on lookup failure.
Unknown explicit availability states are disabled; absent legacy metadata remains
compatible with earlier API clients. The database send guard remains authoritative.

Checkboxes for other requests are disabled with “Prepare a new copy” guidance.
Current-package forms stay selectable and show a recovery label. Existing client
identity, selected-document coverage and duplicate-form checks remain. Worker
v252 and the matching versioned asset cover the changed picker.

## Verification

44 focused Python tests pass:
tests.test_custom_package_reserved_discovery, test_custom_package_preparation,
test_custom_package_bundled_forms and test_custom_document_package_ui.

51 package Node runtime checks pass, including request context, same-package
availability, refusal of explicit unknown states and other-request guidance.
Tests verify source and reservation queries both stay owner filtered/bounded,
private identifiers and emails never appear in results, invalid contexts refuse
before reads, and failed reservation reads return no apparently usable forms.

Offline browser journeys pass at 1366x1000 and 390x844 using the actual package
script and production customer-error sanitizer. A disabled other-request row is
inspected directly; a same-package row remains enabled, can be selected again
after reopening, and preserves the existing buyer recovery/send/download flow.
Seller/lease package review and conflict guidance remain covered. Every request
is intercepted: externalRequests=0, providerRequests=0; no invitations sent.
Both phone/desktop prepared-form screenshots were visually reviewed.

Private screenshots and receipt:
sibling prepared-availability-ui-review-2026-12-05 outside Git.
No PDF changes or new migration. No full suite repeated for this bounded slice;
the prior 3,500-test result belongs to the preceding checkpoint and is not
claimed as an exact-head result here. Run final-candidate regression/CI before
the coordinated release.

## Remaining work and release boundary

Locally implemented, focused-tested and visually reviewed, not deployed.
Continue the disclosure owner-record adapter with equivalent reservation coverage,
then required provider composition/signing/final-PDF evidence and assembled
release verification. Package/reservation schema dependencies and exact readiness,
fresh Vercel costs/headroom and canonical checks remain. No hosted write, provider
request, push, preview, deployment, installation, new charge, message or automation.
