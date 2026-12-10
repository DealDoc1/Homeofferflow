# Uploaded review Google REST schema compatibility

## Bounded finding and change

Inspected the exact request in lib/contract_ai_review.py against Google's public
v1beta discovery document. The candidate uses generationConfig.responseSchema,
whose Schema.type property declares uppercase enum values. It supplied lowercase
JSON Schema names. Canonicalize only those type values in the upload review's
schema; keep all six findings, field names, form/status values, required lists,
limits, model, thinking setting, transport and output validation unchanged.

This aligns the pending request with the published contract. It does not prove
the current server rejects lowercase aliases, establish a past live failure,
or replace an authorized end-to-end provider test. The existing structured
offer-review request is unchanged. No customer or UI behavior is activated.

Google's model page confirms the pinned gemini-3.1-flash-lite supports PDF
input and structured output; its thinking guide lists minimal as supported.
The generateContent API remains documented. The public discovery document
also still includes responseSchema, although it marks that option deprecated
in favor of responseFormat. This slice preserves the existing request contract;
it does not perform an unrelated transport/API migration.

## Evidence and checks

Public schema downloaded without credentials or generation calls:

- URL: https://generativelanguage.googleapis.com/$discovery/rest?version=v1beta
- Revision: 20261126
- SHA-256: 7fd63bcb0a1817e6bfc40b4894d8d00e00c72a74faa443814ad6e6e2f75bdaf4
- Local public copy: /private/tmp/hof-gemini-public-discovery-2026-11-28.json
- Model: https://aistudio.google.com/docs/models/gemini-3.1-flash-lite
- Thinking: https://aistudio.google.com/docs/thinking#thinking-levels
- REST API: https://aistudio.google.com/api-reference/generate-content

The new independent contract test reproduced the lowercase type mismatch before
the fix. After the fix, all 30 focused upload-review, existing offer-review,
cost-control and source-accuracy tests passed, zero skips. The transport test
confirms the outgoing body uses the reviewed canonical schema. No provider
request was made; those tests use fictional credentials and mocked responses.

```sh
python -m unittest tests.test_uploaded_contract_ai_review \
  tests.test_ai_review_server_endpoint tests.test_ai_review_cost_control \
  tests.test_ai_review_source_accuracy -q
```

No UI, PDF bytes or signature geometry changed, so no changed pages or layout
need fresh visual review for this slice. The Expo browser handoff remains with
the owner; no browser calls were made. git diff --check passed. No dependencies,
billing, keys, hosted state or activation flags changed, and no deployment or
billable inference occurred. Full final-candidate verification and the existing
account/project/budget/provider checks remain outstanding for item #3.
