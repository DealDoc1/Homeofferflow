# Lease-listing draft API — November 28, 2026

Implemented locally; not deployed or available in the customer interview.

## Bounded outcome

Provide authenticated TXR-1102 create, reopen and versioned update contracts,
sharing the reviewed lease renderer's answer validation. Production remains
deployment `dpl_2GWNjMaAqTLeUXVPuhN78oFBhbH9` (READY on the read-only check),
revision `d3b863fb4fd2f5ca96fbd86ca846bc4b6e6b5217`.

POST actions `create_txr_1102_draft` and `update_txr_1102_draft` return the saved
agreement; GET scope `txr1102_draft` reopens an owned, unsent agreement. The
existing approved, authorization-attested global form library supplies the
source. Source brokerage identity is an audit attribute, not a membership gate.
The authenticated agent owns the draft. Server delivery fields cannot be
supplied as interview answers. The existing bounded listing request allowance
also covers long Unicode lease answers.

The sale and lease APIs share confirmed-save and versioned-update behavior.
Updates reject sent/tracked records and records with a retained delivery
journal, including failed attempts without a provider ID. The delivery
checkpoint explicitly changes `updated_at`; the existing conditional PATCH
also rejects an intervening checkpoint rather than overwriting its journal.

## Verification

Pinned runtime command:

```text
python -m unittest tests.test_txr1102_draft_api tests.test_txr1101_api tests.test_txr_1102 tests.test_standalone_form_schema_contract -q
```

74 tests ran: 71 passed, three private-source opt-in checks skipped. Log:
`/private/tmp/hof-lease-draft-api-tests-2026-11-28.log`.
HTTP-handler tests cover ownership, source authorization, lease validation,
server-field rejection, saved version races, ambiguous saves, delivery evidence
retention, and bounded Unicode requests. All HTTP traffic is mocked; the new
lease tests assert no provider creation or send traffic. `git diff --check`
passed.

Review covered the API's save/reopen/error contracts. There is no new browser
surface in this slice, and no browser visual review is claimed. PDF sources,
geometry and signing recipes are unchanged; the existing November 3 ordinary
lease completed-provider/PDF review remains applicable to that specimen.
No customer packets, messages, external mutations, builds, deployment slots
or paid calls were used for this API slice.

## Coordinated work still required

The live standalone-agreement form constraint does not yet allow TXR-1102.
Do not release these endpoints independently: coordinate the reviewed schema
change with the completed workflow. Guided interview and draft entry/reopen,
customer preview/composer integration, disclosures/IABS, recipient review,
dispatch controls, applicable signing checks, browser review and final release
verification remain necessary. TXR-1102 remains outside the customer signing
allowlist. This checkpoint is a draft foundation, not lease-workflow activation.
