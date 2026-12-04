# Custom package catalog and prepared-form matching — December 4, 2026

## Outcome

Advance original launch 2 on the current-production-base candidate, after
4fde4cf970e55770ccd7316796772b1b5205cc88. Agents can retrieve the full document
library and a bounded private saved-form list, then verify that saved forms
cover exactly the package they selected for these clients. Implemented and
locally tested; not deployed or customer activated.

## Scope and behavior

- Three authenticated actions: get_agent_document_package_catalog,
  list_agent_document_package_prepared_drafts, and
  validate_agent_document_package_agreements. No brokerage-seat/admin gate.
- Catalog independently reports IABS available / needs_setup / unavailable;
  profile errors do not prevent other catalog documents loading.
- Saved-form list is owner-filtered, unsent, bounded at 100 and projects only
  ID, code, names, status and update time; no emails or private agreement data.
- Owner-filtered package and form loading verifies distinct IDs, compatible
  agent/brokerage/client roles, unsent state, complete document selection and
  exact saved client names before any rendering/provider work.
- Read-only preflight returns a safe summary. Combined signing remains false
  in this intermediate candidate even when provider flags are enabled, because
  preview/dispatch integration is not present yet. Restore the server-owned
  readiness calculation only with that integration and its release evidence.
- No existing API helper changed (AST comparison); no renderer, coordinates,
  signing adapter, schema or UI behavior changed in this checkpoint.

## Verification

- Project Python `-m unittest discover -s tests -p 'test_custom*' -q`:
  61 tests pass in this candidate, including 16 catalog/preparation API tests.
- Project Python `-m unittest discover -s tests -p
  'test_agent_document_package_rules.py' -q`: 15 tests pass.
- Handler runtime review covers all four transaction types, missing IABS,
  malformed IABS, unavailable package ownership, omitted selected forms,
  different clients, existing provider request, and browser-supplied owner/
  document fields. No contacts, source PDF renders or signing requests made.
- `git diff --check`: pass.
- Full suite intentionally deferred to the assembled release candidate.
  No visual browser review claimed: this checkpoint changes API behavior only.

## Handoff

Dashboard activation requires package preview/composition, durable dispatch,
status/download/webhook adapters, client-prefill hooks and the existing reviewed
UI. Selectively integrate against current production; do not copy the historical
API/index wholesale. Preserve current retained-buyer guards and existing
production fixes. Package database remains absent per the prior December 4
read-only catalog check; release the existing schema with the feature and
verify its snapshot. No hosted mutation, send, deployment, preview or charge.
