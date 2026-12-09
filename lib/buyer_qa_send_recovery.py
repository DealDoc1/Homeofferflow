"""One support-justified send of the retained fictional buyer draft.

No new document, reservation reset, background retry, credentials lookup, or
caller-selected identity. The adapter supplies atomic compare-and-set storage.
"""
from copy import deepcopy
from datetime import datetime, timezone
import hashlib
import json

from lib import buyer_representation_signing_qa as qa
from lib.signwell_controls import controls_match
from lib.signwell_qa_readback import required_flags_match
from lib.signwell_request import document_matches_signing_request, send_options
from lib.signwell_qa_transport import send_verified_qa_draft

RUN_ID = 'da451911-ec05-47bd-a6ea-7a574b5f1774'
DOCUMENT_ID = 'fdaf5aae-6ddd-48af-a76d-d1dc0e2d4136'
REVISION = 'ordinary-buyer-notice-iabs-omit-empty-groups-2026-11-27-v1'
NAME = 'QA ONLY - ordinary buyer package omit empty groups - 0e1e390bbd32'
SUPPORT_MESSAGE_ID = '1a22cf9ef2ea0c5e'
RECOVERY_REVISION = 'retained-buyer-send-support-2026-11-30-v1'
FIELDS_SHA256 = '0e651327b843808129a0900dde4f58ea92ba8e61021f35c340d7dd9d07c1a958'
CONTROLS_SHA256 = '18dfccc60f66acf6e73f186552ac5f6dda3a7fc450c81c6b722c44be54af1816'


def retained_receipt(run):
    if not isinstance(run, dict) or run.get('id') != RUN_ID or run.get('release_name') != REVISION:
        raise ValueError('The retained buyer QA run identity changed. Nothing was sent.')
    try:
        receipt = json.loads(run['notes'])
    except (KeyError, TypeError, ValueError):
        raise ValueError('The retained buyer QA receipt is unavailable. Nothing was sent.') from None
    expected = {'qa_revision': REVISION, 'phase': 'unconfirmed', 'test_mode': True,
        'reviewed_source_commit': qa.REVIEWED_SOURCE_COMMIT, 'render_revision': qa.RENDER_REVISION,
        'packet_sha256': qa.PACKET_SHA256, 'fields_sha256': FIELDS_SHA256,
        'cases': [{'case': 'ordinary-buyer-notice-iabs', 'source_pages': list(range(1, 10)),
                   'output_pages': list(range(1, 10)), 'field_count': 15}],
        'layout_sha256': qa.LAYOUT_SHA256, 'completion_controls_sha256': CONTROLS_SHA256,
        'document_id': DOCUMENT_ID, 'provider_status': 'created',
        'controls_verified': True, 'http_status': 422}
    original = {k: v for k, v in receipt.items() if k != 'send_recovery'} if isinstance(receipt, dict) else None
    # JSON comparison avoids Python's True == 1 equivalence at this boundary.
    if json.dumps(original, sort_keys=True) != json.dumps(expected, sort_keys=True):
        raise ValueError('The retained buyer QA receipt changed. Nothing was sent.')
    return receipt


def recovery_payload(packet, fields):
    payload = qa.build_payload(packet, fields, qa.REVIEWED_SOURCE_COMMIT)
    if hashlib.sha256(json.dumps(fields, sort_keys=True).encode()).hexdigest() != FIELDS_SHA256:
        raise ValueError('The retained buyer QA fields changed. Nothing was sent.')
    payload.pop('message', None)
    payload.pop('checkbox_groups', None)
    payload['name'] = NAME
    payload['metadata']['qa_revision'] = REVISION
    return payload


def canonical_provider_status(document):
    """Normalize spelling case only; unknown lifecycle states stay unknown."""
    value = document.get('status') if isinstance(document, dict) else None
    status = value.strip().lower() if isinstance(value, str) else None
    known = {'created', 'draft', 'sent', 'shared', 'viewed', 'pending', 'in_progress',
             'partially_signed', 'completed', 'canceled', 'cancelled', 'declined', 'expired', 'error'}
    return status if status in known else 'unknown'


def provider_state(document):
    """Allowlisted read-only state diagnosis; never a send-admission substitute."""
    document = document if isinstance(document, dict) else {}
    return {'status': canonical_provider_status(document),
            'draft': document.get('draft') if type(document.get('draft')) is bool else None}


def draft_checks(document, payload):
    """Fixed boolean diagnostics; no provider values, links or identities escape."""
    document = document if isinstance(document, dict) else {}
    return {
        'document_identity': document.get('id') == DOCUMENT_ID,
        'draft_status': canonical_provider_status(document) == 'draft',
        'test_mode': document.get('test_mode') is True,
        'document_name': document.get('name') == NAME,
        'parallel_invitations': document.get('apply_signing_order') is False,
        'metadata': isinstance(document.get('metadata'), dict) and all(
            document['metadata'].get(k) == v for k, v in payload['metadata'].items()),
        'geometry_and_recipients': document_matches_signing_request(
            document, payload['fields'], payload['recipients']),
        'required_fields': required_flags_match(document, payload['fields']),
        'completion_controls': controls_match(
            document, payload['fields'], [], payload.get('conditional_rules', [])),
    }


def verified_draft(document, payload):
    return all(draft_checks(document, payload).values())


async def recover(run, *, build, client, api_key, checkpoint, send=False):
    """checkpoint(old_notes, new_notes) must atomically match the exact old text.

    A failed/ambiguous claim or send is never replayed. Historical receipt keys
    are retained unchanged; new evidence lives only under send_recovery.
    """
    receipt = retained_receipt(run)
    reserved = 'send_recovery' in receipt
    reserved_result = {'phase': 'reserved', 'document_id': DOCUMENT_ID,
                      'message': 'A recovery attempt is recorded. It will not be sent again.'}
    if reserved:
        attempt = receipt['send_recovery']
        # A repeated send remains an unconditional no-op. Only the explicit
        # read-only check may inspect the already-reserved document.
        if (send or not isinstance(attempt, dict)
                or attempt.get('revision') != RECOVERY_REVISION
                or attempt.get('support_message_id') != SUPPORT_MESSAGE_ID):
            return reserved_result
    packet, fields, _ = await build()
    payload = recovery_payload(packet, fields)
    async def read():
        try:
            reply = await client.get('https://www.signwell.com/api/v1/documents/' + DOCUMENT_ID,
                                     headers={'X-Api-Key': api_key}, follow_redirects=False)
            return reply.json() if reply.status_code == 200 else None
        except Exception:
            raise ValueError('The existing buyer draft could not be verified. Nothing new was created.') from None
    if reserved:
        try:
            document = await read()
        except ValueError:
            return reserved_result
        checks = draft_checks(document, payload)
        del checks['draft_status']
        checks['delivery_status'] = canonical_provider_status(document) in {
            'sent', 'viewed', 'pending', 'in_progress', 'completed'}
        # Never infer delivery from HTTP 201, a stored claim, or a bare status.
        # All existing identity/source/recipient/field/control pins still apply.
        if all(checks.values()):
            return {'phase': 'sent', 'document_id': DOCUMENT_ID, 'test_mode': True,
                    'verification': checks, 'providerState': provider_state(document),
                    'message': 'SignWell confirms the existing nonbinding buyer test was sent. '
                               'The original receipt is preserved; nothing was sent again.'}
        return {**reserved_result, 'verification': checks, 'providerState': provider_state(document),
                'message': 'The recorded attempt remains reserved. Delivery could not be verified '
                           'from the existing document. Nothing was sent again.'}
    document = await read()
    checks = draft_checks(document, payload)
    if not all(checks.values()):
        if not send:
            labels = {'document_identity': 'document identity', 'draft_status': 'draft status',
                'test_mode': 'test mode', 'document_name': 'document name',
                'parallel_invitations': 'parallel invitations', 'metadata': 'reviewed metadata',
                'geometry_and_recipients': 'fields and recipients',
                'required_fields': 'required fields', 'completion_controls': 'completion controls'}
            failed = ', '.join(labels[key] for key, passed in checks.items() if not passed)
            return {'phase': 'unconfirmed', 'document_id': DOCUMENT_ID, 'verification': checks,
                'providerState': provider_state(document),
                'message': 'The retained buyer test failed verification: ' + failed
                    + '. Send remains disabled. Nothing was sent.'}
        raise ValueError('The retained test is not an exact verified draft. Nothing was sent.')
    if not send:
        return {'phase': 'ready', 'document_id': DOCUMENT_ID, 'test_mode': True,
                'message': 'The existing fictional buyer draft is verified. One support-directed send is available.'}
    updated = deepcopy(receipt)
    updated['send_recovery'] = {'revision': RECOVERY_REVISION, 'support_message_id': SUPPORT_MESSAGE_ID,
        'phase': 'send_started', 'started_at': datetime.now(timezone.utc).isoformat()}
    claimed = json.dumps(updated)
    await checkpoint(run['notes'], claimed)
    # Narrow state changes between preflight and the durable claim. No retry.
    result = {'phase': 'unconfirmed', 'document_id': DOCUMENT_ID,
              'message': 'The single recovery attempt is reserved. Check the existing document before any further action.'}
    try:
        if not verified_draft(await read(), payload):
            updated['send_recovery']['phase'] = 'draft_changed'
        else:
            reply = await send_verified_qa_draft(client, DOCUMENT_ID, api_key=api_key, payload=send_options(payload))
            updated['send_recovery']['http_status'] = reply.status_code
            sent = reply.json() if reply.status_code in {200, 201} else None
            if (isinstance(sent, dict) and sent.get('id') == DOCUMENT_ID and sent.get('test_mode') is True
                    and canonical_provider_status(sent) in {'sent', 'viewed', 'pending', 'in_progress', 'completed'}):
                updated['send_recovery']['phase'] = 'sent'
                result.update(phase='sent', test_mode=True,
                              message='The existing nonbinding buyer test was sent to both approved inboxes. No replacement was created.')
            else:
                updated['send_recovery']['phase'] = 'unconfirmed'
    except Exception as error:
        updated['send_recovery'].update(phase='unconfirmed', error_type=type(error).__name__)
    try:
        await checkpoint(claimed, json.dumps(updated))
    except Exception:
        return {'phase': 'unconfirmed', 'document_id': DOCUMENT_ID,
                'message': 'The recovery receipt could not be confirmed. Inspect the existing document; do not send again.'}
    return result
