# Retained buyer delivery read-back — December 9, 2026

Outcome: correctly report delivery of the existing fictional buyer packet after
an ambiguous send response, while making a duplicate send impossible.
Scope: lib/buyer_qa_send_recovery.py and tests only. Existing admin UI unchanged.
Base: eb61dac7, exact tree of production 405af72a, deployed as
dpl_ChoJTmf3Pqv2NhPeFLATFYc5px1a at last verification.
Constraint: no provider write/send, reservation reset, historical receipt edit,
deployment, model request or charge in this slice.
Required evidence: strict identity/signing checks, zero resend/CAS writes on
read-back, original notes unchanged, operator button behavior, full regression.

The retained document fdaf5aae-6ddd-48af-a76d-d1dc0e2d4136 returned HTTP201 on
its one authorized send. Direct SignWell UI and the new invitation established
Sent, but the response-only guard left send_recovery unconfirmed. The exact
missing response property is unknown; this change does not guess it. Previously
all later Check requests returned reserved before inspecting provider state.

A reserved send=True remains an unconditional no-op before source/provider
access. A read-only Check of the fixed recovery revision/support identity may
now read the SAME fixed document once. Sent/viewed/pending/in-progress/completed
must coincide with every existing name, ID, test-mode, source metadata, parallel
invitation, recipient, field geometry, required flag and completion-control pin.
HTTP201, a stored claim, or a bare Sent value cannot confirm delivery. A passing
read-back returns phase sent with explicit no-resend wording; it does not mark
signatures complete, change the original receipt or release a reservation.
Failures stay reserved, never ready. Only fixed boolean checks and allowlisted
status escape; raw provider data, private values and exceptions do not.

28 focused Python tests pass (9 private-source opt-in skips). The new synthetic
field matrix exercises real geometry/recipient/required/control validators;
only the private pinned source builder is substituted. This is not fresh
approved-source or live provider proof. Existing operator controller runtime:
29 tests pass, including sent/reserved keep Send disabled and Check available.
No UI markup or PDF changed. Full regression: 3,390 tests passed, 45 skipped,
57.339s (/private/tmp/hof-buyer-readback-full.log). git diff --check passed.

Local implementation only. Not deployed or production verified. The existing
buyer QA signature remains subject to its pending specific approval; this
read-only status correction does not apply initials, accept terms or resend.
