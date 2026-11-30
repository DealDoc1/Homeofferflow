# Isolated consumer-notice QA-enablement candidate

Outcome: enable one reserved fictional test of only the missing TXR-1506
broker/Unicode cases, reusing the covered ordinary associate result. This is
operator QA enablement, not completed-provider approval or a customer-map change.

Base: current production `f24a0f6a3a612c153a425d187a4f02d5302bc850`, tree
`52bc7486c81e1027a6e5186589ebf8955b3cc8fb`, freshly checked against GitHub.
The local equivalent tree is checkpoint
`314591066a71494599e24be1d516670f87b5caef`. No fetch was used. Only original
offline preparation and protected checkpoint `4abc00cb` were ported into
`/private/tmp/hof-consumer-notice-qa-release-2026-11-30`.

The historical root control-test patch correctly refused to apply over
production's newer BuyerEmptyGroups checks. Its bounded consumer-control
additions were ported manually while preserving those production tests. All
85 focused checks pass, including actual private source, reserve-once handlers,
old/new control independence and PWA update/registration behavior. Log:
`/private/tmp/hof-consumer-isolated-focused-2026-11-30.log`.

Actual isolated preparation exactly matches reviewed PDF SHA-256
`645393f6fffe82913356b9db81ff6dc5f53d707f61736d1f0943c526a6dca791` and
47-field QA hash
`221e88645aedec5d67ce3d0cd5e544c38761bb740fcf0417157c4043ad281a4d`.
Existing original-role visual and layout review is preserved. No customer PDF
renderer or customer signer map changed. The new collapsed Admin control starts
Send disabled, requires a not_started Check and uses the existing scoped status
and ambiguous-response recovery. UX source/states are reviewed by runtime tests;
live control verification remains post-release work.

The isolated service-worker cache advances from production v245 to v246 so
installed clients can receive the new Admin control. No historical root shell
version, unrelated customer UI, schema, dependency, environment file or native
source is included. Automatic Git deployments remain disabled.

Full regression passes: 3,352 tests ran in 139.119 seconds, with 3,324
passing and 28 environment-dependent skips. Log:
`/private/tmp/hof-consumer-isolated-full-2026-11-30.log`. Whitespace and
exact-source preparation pass. No application code changed after that result. Exact-head CI, fresh capacity/credit checks
and the one intentional prebuilt release remain required. Before any provider
invitation, confirm the current included test allowance and absence of an
existing attempt, then use only the fixed protected control. No new charge,
provider call, invitation, database write or deployment occurred in this slice.
