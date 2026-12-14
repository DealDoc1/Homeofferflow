"""Versioned, same-document disclosure recovery; contacts stay server-owned.

Review and preview are read-only. An explicit resume reuses the web coordinator,
which inspects the same tracked document again and claims its delivery by CAS.
There is no recovery path from an unknown/uncheckpointed provider identity.
"""
from datetime import datetime
from hashlib import sha256
import json
import math
import re
from lib import native_disclosure_drafts, native_disclosure_signing, signwell_delivery
from lib.standalone_draft_request import request_id

ACTIONS = {'review_native_disclosure_recovery', 'preview_native_disclosure_recovery', 'resume_native_disclosure_signing'}


def journal_for(draft):
    document = request_id(draft.get('signwell_document_id'))
    journal = (draft.get('response_data') or {}).get(signwell_delivery.JOURNAL_KEY)
    if (draft.get('status') != 'draft' or not isinstance(journal, dict)
            or type(journal.get('version')) is not int or journal['version'] != 1
            or journal.get('document_id') != document or journal.get('phase') not in {'prepared', 'sending'}
            or not isinstance(journal.get('fingerprint'), str) or not re.fullmatch('[0-9a-f]{64}', journal['fingerprint'])
            or type(journal.get('started_at')) not in (int, float) or not math.isfinite(journal['started_at']) or journal['started_at'] < 0
            or not isinstance(journal.get('recipients'), list) or not 1 <= len(journal['recipients']) <= 4):
        raise PermissionError('Check the existing signature request before recovery.')
    request_id(journal.get('attempt_id'))
    for item in journal['recipients']:
        if (not isinstance(item, dict) or set(item) != {'id', 'name', 'email'}
                or any(not isinstance(item[key], str) or not item[key].strip() for key in item)):
            raise ValueError('The original signing recipients could not be confirmed.')
    return journal


async def handle(user, data, *, read_rows, prepare, verify, deliver):
    action = data.get('action') if isinstance(data, dict) else None
    fields = {'action', 'nativeDisclosureRecoveryVersion', 'draftId', 'expectedVersion'}
    if action in {'preview_native_disclosure_recovery', 'resume_native_disclosure_signing'}:
        fields |= {'recoveryFingerprint'}
    if action == 'resume_native_disclosure_signing':
        fields |= {'confirmed', 'confirmedRecipients'}
    if (action not in ACTIONS or set(data) != fields
            or type(data.get('nativeDisclosureRecoveryVersion')) is not int or data['nativeDisclosureRecoveryVersion'] != 1
            or not isinstance(data.get('expectedVersion'), str) or not 1 <= len(data['expectedVersion']) <= 128):
        raise ValueError('Use the current saved-request review.')
    try:
        if datetime.fromisoformat(data['expectedVersion'].replace('Z', '+00:00')).tzinfo is None:
            raise ValueError
    except ValueError:
        raise ValueError('Reopen the current saved request.') from None
    if action != 'review_native_disclosure_recovery' and (not isinstance(data['recoveryFingerprint'], str)
            or not re.fullmatch('[0-9a-f]{64}', data['recoveryFingerprint'])):
        raise ValueError('Review the existing request again.')
    if action == 'resume_native_disclosure_signing' and data['confirmed'] is not True:
        raise ValueError('Confirm the original PDF and recipients before continuing.')
    reference = request_id(data['draftId']); request_id(user['id'])
    row = await native_disclosure_drafts.owned_row(user, reference, read_rows)
    if not row or row['updated_at'] != data['expectedVersion']:
        raise PermissionError('Reopen the latest saved request.')
    journal = journal_for(row)
    emails = [item['email'] for item in journal['recipients']]
    plan = await prepare(user, reference, emails)
    # Re-reading through preparation must retain the exact identity and journal.
    if (plan['draft'].get('signwell_document_id') != row['signwell_document_id']
            or journal_for(plan['draft']) != journal or plan['recipients'] != journal['recipients']):
        raise PermissionError('The saved signing request changed.')
    reviewed = native_disclosure_signing.review(user, plan, reference, data['expectedVersion'], _tracked=True)
    proof = {'packet': reviewed['packetFingerprint'], 'document': row['signwell_document_id'], 'journal': journal}
    fingerprint = sha256(json.dumps(proof, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()).hexdigest()
    if action != 'review_native_disclosure_recovery' and data['recoveryFingerprint'] != fingerprint:
        raise PermissionError('The existing packet or delivery attempt changed. Review it again.')
    if action == 'resume_native_disclosure_signing' and data['confirmedRecipients'] != plan['recipients']:
        raise PermissionError('Confirm the original signing recipients.')
    # The adapter checks exact provider identity/fingerprint, fields, contacts,
    # controls, draft status and cooldown, then rereads the owned local snapshot.
    await verify(user, plan)
    if action == 'review_native_disclosure_recovery':
        return {'nativeDisclosureRecoveryVersion': 1, 'draftId': reference, 'userId': user['id'],
            'expectedVersion': data['expectedVersion'], 'documentId': row['signwell_document_id'],
            'recoveryFingerprint': fingerprint, 'recipients': reviewed['recipients'], 'packet': reviewed['packet']}
    if action == 'preview_native_disclosure_recovery':
        return plan['pdf_bytes'], {'X-HomeOfferFlow-Disclosure-Id': reference,
            'X-HomeOfferFlow-Disclosure-Version': data['expectedVersion'],
            'X-HomeOfferFlow-Document-Id': row['signwell_document_id'],
            'X-HomeOfferFlow-Packet-Fingerprint': fingerprint}
    receipt = await deliver(user, {'draftId': reference, 'signerEmails': emails}, _prepared_plan=plan, _recovery=True)
    if (not isinstance(receipt, dict) or receipt.get('ok') is not True
            or receipt.get('documentId') != row['signwell_document_id']
            or type(receipt.get('recipientCount')) is not int or receipt['recipientCount'] != len(emails)
            or type(receipt.get('testMode')) is not bool
            or str(receipt.get('status') or '').lower() not in {'sent', 'shared', 'viewed', 'in_progress', 'signed', 'completed', 'complete'}):
        raise RuntimeError('Delivery is unconfirmed. Check the same saved request.')
    return {'nativeDisclosureRecoveryVersion': 1, 'draftId': reference, 'userId': user['id'],
        'reviewedVersion': data['expectedVersion'], 'documentId': row['signwell_document_id'],
        'recoveryFingerprint': fingerprint, 'deliveryConfirmed': True,
        'recipientCount': len(emails), 'testMode': receipt['testMode']}
