# Lease packet review and tracked dispatch — November 28, 2026

Implemented, focused-tested and locally browser-reviewed; not deployed.
Production baseline remains `d3b863fb4fd2f5ca96fbd86ca846bc4b6e6b5217`.
This slice follows interview checkpoint `c1cfc8d2`.

## Behavior

Owned saved leases can return a private recipient/packet review, independently
of the dispatch activation gate. Landlord labels and saved contact emails are
used; the associate remains the authenticated account signer. A separate broker
requires the existing explicit broker-contact workflow when no contact is
available. No brokerage seat or form-source ownership gate is added.

The lease dispatch adapter now shares listing packet confirmation and the
existing tracked delivery coordinator. It validates exact reviewed recipients,
distinct signing emails, the current signing map, and the freshly assembled
packet fingerprint before creating anything. Packets preserve simultaneous
invitations and disclosure checkbox/conditional controls. A reserved provider
draft resumes through the existing journal; changed content cannot replace it
or create another request.

**Activation remains off:** TXR-1102 is still absent from the customer signing
allowlist. Tests patch that allowlist only inside isolated mocked transport.
No real provider packet was created or sent by this workstream.

The actual send dialog now includes the lease packet summary and submits its
confirmed fingerprint. Included documents, pending documents and remaining
actions are separate. Rental tenant execution/receipt and lead pamphlet/report
delivery stay explicitly outstanding. Remaining-action sections open by
default. Strings are escaped and existing sale summaries retain their behavior.

## Focused verification

With exact private-source opt-ins and the pinned runtime:

```text
python -m unittest tests.test_txr1102_signing_api tests.test_txr1101_api tests.test_standalone_recipient_preview tests.test_signwell_delivery_adapter tests.test_signwell_request_verification tests.test_signwell_controls tests.test_signwell_delivery_coordinator tests.test_txr1101_interview_runtime tests.test_ondemand_script_syntax -q
```

121 tests ran: 120 passed, one other private-source opt-in skipped. Log:
`/private/tmp/hof-lease-signing-tests-2026-11-28.log`.
Coverage includes owner denial, lease activation remaining off, parallel mock
delivery, explicit broker contact, stale maps, duplicate/changed contacts,
missing confirmation, altered terms/IABS presence, same-document recovery and
rejection of changed content after a reserved attempt.

Real lease/rental source bytes pass through the actual renderers, API adapter
and mocked provider roundtrip: 14 pages, 44 fields, four checkbox groups and
two conditional rules. A separate test drops persisted controls and proves
the provider draft is not sent. No source geometry or renderer changed; prior
ordinary layout evidence remains applicable. This is not fresh live
completed-provider signing evidence.

The embedded Node checks execute the actual dialog loader and submit callback,
verifying summary placement and lease fingerprint/recipient submission. Five
summary runtime cases cover sale compatibility, pending items, open lease
remaining actions and escaped strings. `git diff --check` passed.

## Local browser review

`scripts/qa/txr1102_recipient_fixture.cjs` loads the actual Prepared documents
and send-dialog code with fictional metadata and mocked transport; CSP blocks
external connections. Reviewed at 1280×900 and 390×844. The first inspection
found a sale-only summary display condition; it was fixed and regression-tested
before the final review.

Final checks verified the lease title, packet page count, included/pending
documents, open remaining-action notes, readable inputs, editable landlord
email and read-only associate email. Sharing the associate's email shows the
distinct-email error before any mocked submission. Corrected submission
includes the reviewed 64-character fingerprint and exact contacts; the fixture
reports that it cannot send invitations. Viewport was reset afterward.

## Remaining release work

Coordinate the TXR-1102 constraint migration, launch capability/start entry,
signing activation and cache version in an isolated current-production release
candidate. Audit required completed-provider evidence against this adapter,
then run full candidate regression, release checks, fresh Vercel cost/headroom
verification, one prebuilt deployment and canonical production checks. Do not
deploy the historical roadmap branch wholesale. No migration, deployment,
external message, remote build or paid call occurred in this slice.
