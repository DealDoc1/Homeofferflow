# Retained buyer QA send recovery

## New provider evidence

SignWell support's November 30 15:01:32 UTC reply, Gmail message
`1a22cf9ef2ea0c5e` in the existing support thread, supplies the missing 422
reason: `The document you're trying to send isn't draft.` The recorded create
was 21:46:16.727 UTC November 27; send was 21:46:20.616 UTC. Support confirms
the same document remains draft, test mode and simultaneous invitations are
intact, and no payload correction is needed. They recommend one send of that
same draft after draft-status verification. A create/send race is their stated
inference, not a proven internal mechanism. No new reply was sent.

Independent database readback still matches the original receipt and full-row
MD5 `b960d6c6faf090e908bc64bfeee98190` for run
`da451911-ec05-47bd-a6ea-7a574b5f1774`, document
`fdaf5aae-6ddd-48af-a76d-d1dc0e2d4136`. It remains unconfirmed with HTTP 422,
controls_verified=true, and the reviewed source/PDF/15-field/layout pins.
This readback is ledger evidence, not a current provider-state check.

## Implemented locally

`lib/buyer_qa_send_recovery.py` permits one support-directed recovery of only
that exact fictional run/document. Every historical receipt property is
required unchanged, including booleans' JSON types. It reconstructs the
reviewed packet through the existing private-source/IABS adapter and validates
its pins, then requires current provider status exactly `draft`, the exact
name, test mode, recipients, geometry, required flags, metadata and completion
controls. Read-only Check performs no reservation or send.

Send atomically compares the exact original notes text before appending a
`send_recovery` reservation. A second provider read verifies the draft again
after the claim. A CAS loser, state mismatch, timeout, rejected response, or
ambiguous receipt never resets or retries the reservation. Historical receipt
keys remain unchanged. Only one POST to the existing document's `/send` can
occur; no create endpoint, source upload, recipient update or signing action
is introduced. Both `test_mode=true` and `X-TestMode-Enabled: true` remain
explicit; parallel invitations and reminders=false are retained. This follows
the current official contract:
https://developers.signwell.com/reference/senddocument

The protected actions accept only an action name and require the existing
platform-admin gate plus approved owner email before any run/source read.
The collapsed Admin recovery control starts disabled. Only a successful
`ready` check enables Send; a recorded attempt or ambiguous result leaves it
disabled. The normal buyer test creation controls remain separate.

## Verification and boundaries

38 focused tests pass with approved actual blank-source opt-in and zero skips:
buyer recovery, buyer recipe/source adapter, operator UI runtime, completion
controls, readback and QA transport. Tests cover exact historical identity,
type/pin drift, owner/admin access, notes CAS encoding, read-only behavior,
same-draft transport, no replay, changed fields/recipients/state, CAS loss,
timeout sanitization, final checkpoint failure and UI readiness/error states.
`git diff --check` passes.

Offline Chrome-independent in-app-browser UX at localhost reviewed the actual
new control with the actual action handler and a network-disabled fixture:
Send initially disabled, Check enabled it, simulated send failure disabled it
and left Check usable. Labels, status contrast and wrapping are legible.
The fixture had no provider connection or real credential; the temporary tab
and localhost server were closed. No PDF layout changed.

This checkpoint is implemented locally, focused-tested and UX-reviewed. It is
not deployed. No live provider read/send, database mutation, new invitation,
charge, support reply or customer packet change occurred. Before live use:
port only this bounded change onto verified production, verify the full
candidate and release/cost gates, deploy intentionally, then use Check and
one Send on this exact retained test. Signing and completed-PDF review remain
required before the buyer/custom package launch can be counted complete.
