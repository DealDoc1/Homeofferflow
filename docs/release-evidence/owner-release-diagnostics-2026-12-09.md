# Owner release diagnostics — December 9, 2026

Outcome: resolve the two remaining account/provider evidence gaps for packages
and uploaded-contract review without enabling customer AI review or resending a
retained buyer packet.

Production baseline: a8e28221afed5fdceee89a2d2e2488a0f03e6dc8, tree
84b6da9846dc4d3e5c6b459d762788718e890b0d. This isolated checkout starts from
c0fa70d0959b7ca54da8019b5497abfef19c9229 with that exact baseline tree.
Public packages/AI candidate aa5edad22 (PR1497 e98e7337) is preserved separately.

## Scope and boundaries

- Existing owner/admin API can inspect only the production Gemini key's SHA256
  fingerprint and one fixed QA receipt. It never returns the credential.
- One fixed twelve-page fictional resale PDF is rendered by the existing
  production renderer. No caller PDF, prompt, model or billing settings accepted.
- Exact release review helper/request: gemini-3.1-flash-lite, minimal thinking,
  1,600 output tokens, no tools/search. Count the complete generation request
  before admitting at most 20,000 input tokens. Standard published rates are
  $0.25/million input and $1.50/million output including thinking; the estimate
  at those caps is $0.0074, within the owner's $0.05 existing-credit approval.
  Token-count estimates are not a provider billing receipt.
- A fixed primary-key QA row must be confirmed before generation. Concurrent,
  conflicting, failed or ambiguous reservations cannot generate. Model failures
  and receipt-write failures retain the claim; retries never regenerate.
- Both owner identity and platform-admin status are required. Production table
  catalog confirms RLS enabled and no anon/authenticated INSERT/UPDATE/DELETE
  privilege on hof_qa_runs/hof_qa_scenarios. Existing service-owned tables reused;
  no migrations, permission changes, new providers or new credentials.
- Owner must compare the fingerprint with the key in the verified funded
  Home offer flow Google project before running. Fresh configuration checks
  clear that confirmation. Normal customer review remains unavailable.
- Retained buyer Check now reports allowlisted API status and boolean draft
  flag. All existing strict draft/identity/field checks and send reservations
  remain intact; this change cannot send or relax provider-state admission.
- Admin function bundles its existing TREC source/fonts and has a 120-second
  ceiling. No new function, memory increase or request-size beta. Automatic
  Git deployment remains false. Customer shell/cache version stays unchanged
  because this adds owner diagnostics only; no public interview changes.

## Verification

Focused: tests.test_contract_review_release_qa plus
 tests.test_buyer_qa_send_recovery — 30 tests, 9 private-form skips, passed.
Includes exact count/generation body parity, real twelve-page fictional render,
owner/admin guards, budget refusal, conflicting/lost claims, receipt compare-
and-swap, no replay after uncertain completion, and redaction.

Offline actual markup/controller reviewed at 390 and 1280 pixels: no automatic
request, explicit confirmation, single-flight, saved receipt disables repeats,
fresh check clears confirmation, sanitized failure, no horizontal overflow.
Zero network requests. Screenshots in /private/tmp/hof-release-diagnostics-ui.
Full regression: 3,376 tests, 45 private-source skips, passed in 61.577s.
The first run exposed a stale bundle equality assertion; updated it to require
the fixed QA contract as well as the original lead source/fonts, then reran
the complete suite successfully. Fictional pages 6 and 10 were rendered and
visually reviewed; existing renderer/source/signing geometry is unchanged.

Fresh hosting usage: $0.23 / $20 included credit, November22–December22; UI
notes up to one hour reporting lag. Connector deployment-window read found
zero project deployments in the preceding 24 hours. The protected release
workflow will independently recheck both immediately before building.

## External actions and release state

Owner approved both the support follow-up and at most $0.05 existing-credit QA.
Support follow-up SENT: Gmail message 1a25bde775bb65ca, thread 1a21ee4a66323da6.
Requested inspection of existing fictional document fdaf5aae-6ddd-48af-a76d-
d1dc0e2d4136 only; explicitly no send/sign/reset/change. Sent status reverified.
No new support reply as of this checkpoint's thread read.

No paid generation, key extraction/change, QA reservation, schema change,
feature activation, preview or production deployment has occurred for this
slice yet. Hosted CI, current Vercel spend/headroom, intentional prebuilt
release, canonical verification, funded-key match and the one live test remain.

Sources: https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite
and https://ai.google.dev/api/tokens .


## Opaque credential format compatibility

Configuration fingerprinting accepts opaque keys containing a dot as well as
letters/digits/underscore/hyphen, while rejecting spaces and URLs. Focused tests
cover this format without a real credential. The previous full-suite result
precedes this narrow format correction; hosted CI must cover the updated exact
tree. Funded-key matching and the approved paid test remain outstanding; no
generation has occurred.
