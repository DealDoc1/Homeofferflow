"""One owner-authorized fictional paid review, with a durable no-replay claim.

No caller-selected PDFs, prompts, model, token limit or recipient. Configuration
inspection returns only a one-way key fingerprint, never the credential.
"""
from datetime import datetime, timezone
import hashlib
import json
import re
from lib import contract_ai_review as review

OWNER_EMAIL = 'andrewchri@gmail.com'
REVISION = 'contract-review-fictional-paid-2026-12-09-v1'
RUN_ID = 'b0ab899f-6a87-5e60-9625-ef4ba6a6963a'
GROUNDING_REVISION = 'contract-review-fictional-grounding-2026-12-09-v2'
GROUNDING_RUN_ID = 'f3e6a9db-a60b-4655-bad3-f3b4bc1de2c8'
MAX_INPUT_TOKENS = 20000
MAX_OUTPUT_TOKENS = 1600
AUTHORIZED_CAP_USD = 0.05
# Verified current Standard rates per million tokens for the pinned model.
MAX_ESTIMATED_COST_USD = MAX_INPUT_TOKENS * 0.25 / 1000000 + MAX_OUTPUT_TOKENS * 1.50 / 1000000


def identity(grounding=False):
    """Only two code-pinned identities; never accept caller-selected IDs."""
    return (GROUNDING_RUN_ID, GROUNDING_REVISION) if grounding is True else (RUN_ID, REVISION)


def key_configuration(key, *, grounding=False):
    run_id, revision = identity(grounding)
    valid = isinstance(key, str) and bool(re.fullmatch(r'[A-Za-z0-9_.-]{20,200}', key))
    return {'configured': valid, 'keyFingerprint': hashlib.sha256(key.encode()).hexdigest() if valid else None,
            'model': review.REVIEW_MODEL, 'revision': revision, 'runId': run_id,
            'maxInputTokens': MAX_INPUT_TOKENS, 'maxOutputTokens': MAX_OUTPUT_TOKENS,
            'authorizedCapUsd': AUTHORIZED_CAP_USD, 'maximumEstimatedCostUsd': MAX_ESTIMATED_COST_USD}


def count_request(packet):
    """Count the same content/schema as the release helper before paid generation."""
    return {'generateContentRequest': {
        'model': 'models/' + review.REVIEW_MODEL, **review.review_request(packet)}}


def inspect_receipt(row, owner_id, *, grounding=False):
    run_id, revision = identity(grounding)
    if row is None:
        return {'phase': 'not_started', 'message': 'The approved fictional model test has not run.'}
    if (not isinstance(row, dict) or row.get('id') != run_id or row.get('release_name') != revision
            or row.get('executed_by') != owner_id):
        raise ValueError('The fixed test receipt could not be verified. No new request will be made.')
    try:
        receipt = json.loads(row['notes'])
    except (KeyError, TypeError, ValueError):
        raise ValueError('The fixed test receipt could not be read. No new request will be made.') from None
    if not isinstance(receipt, dict) or receipt.get('revision') != revision:
        raise ValueError('The fixed test revision could not be verified. No new request will be made.')
    # Only this fixed fictional test is ever stored here; no provider raw body/key.
    allowed = {'revision', 'phase', 'model', 'packetSha256', 'pageCount', 'inputTokens',
               'outputTokenCap', 'maximumEstimatedCostUsd', 'startedAt', 'review', 'manualReviewRequired'}
    return {k: v for k, v in receipt.items() if k in allowed}


async def run_once(user, key, payload, *, read_run, render, count_tokens, claim, generate, finish, grounding=False):
    _, revision = identity(grounding)
    if not user or user.get('email') != OWNER_EMAIL:
        raise PermissionError('This test is available only to the approved owner account.')
    config = key_configuration(key, grounding=grounding)
    if (set(payload) != {'expectedKeyFingerprint', 'confirmFictionalPaidTest'}
            or payload.get('confirmFictionalPaidTest') is not True
            or not config['configured']
            or payload.get('expectedKeyFingerprint') != config['keyFingerprint']):
        raise ValueError('Verify the existing funded project and current key fingerprint before running this test.')
    existing = await read_run()
    if existing is not None:
        return inspect_receipt(existing, user['id'], grounding=grounding)
    packet = render()
    pages = review.pdf_page_count(packet)
    if pages != 12:
        raise ValueError('The fixed fictional packet changed. No model request was made.')
    tokens = await count_tokens(count_request(packet))
    if type(tokens) is not int or not 1 <= tokens <= MAX_INPUT_TOKENS:
        raise ValueError('The fixed test exceeds its input budget or the count is unavailable. No generation was started.')
    receipt = {'revision': revision, 'phase': 'started', 'model': review.REVIEW_MODEL,
               'packetSha256': hashlib.sha256(packet).hexdigest(), 'pageCount': pages,
               'inputTokens': tokens, 'outputTokenCap': MAX_OUTPUT_TOKENS,
               'maximumEstimatedCostUsd': MAX_ESTIMATED_COST_USD,
               'startedAt': datetime.now(timezone.utc).isoformat()}
    # A primary-key claim must be confirmed before the single generation call.
    # Ambiguous claims and all later retries remain reserved, never re-created.
    if not await claim(receipt):
        return {'phase': 'reserved', 'message': 'The fixed attempt is reserved or unconfirmed. Check its receipt; it will not be repeated.'}
    try:
        result = await generate(packet, pages)
        if (not isinstance(result, dict) or result.get('form') != 'texas_resale'
                or result.get('pageCount') != pages or not isinstance(result.get('checks'), list)
                or len(result['checks']) != 6
                or set(c.get('key') for c in result['checks']) != set(review.CHECK_LABELS)):
            raise ValueError('The fictional result did not satisfy the review contract.')
        receipt.update(phase='review_ready', review=result, manualReviewRequired=True)
    except Exception:
        receipt['phase'] = 'unconfirmed'
    try:
        await finish(receipt)
    except Exception:
        return {'phase': 'unconfirmed', 'message': 'The model attempt may have completed. Receipt storage was not confirmed; do not run another test.'}
    return receipt
