"""Fresh source-bound PDF review and explicit same-ID unsent-package recovery."""
import base64
from copy import deepcopy
import hashlib
import json
import math

from lib import native_package_delivery as delivery
from lib import native_package_review as review
from lib import native_document_packages as packages
from lib import signwell_delivery


def context(data, action, extra=()):
    fields = {'action', 'nativePackageRecoveryVersion', 'packageId', 'expectedVersion', 'agreementIds', 'disclosureIds',
              'expectedDocumentId', 'expectedRequestFingerprint', *extra}
    if (not isinstance(data, dict) or set(data) != fields or data.get('action') != action
            or type(data.get('nativePackageRecoveryVersion')) is not int or data['nativePackageRecoveryVersion'] != 1):
        raise ValueError('Review the existing saved request before recovering it.')
    request = {'action': 'review_native_document_package', 'nativePackageReviewVersion': 1,
               **{key: data[key] for key in ('packageId', 'expectedVersion', 'agreementIds', 'disclosureIds')}}
    package_id, version, ids, disclosures = review.request(request)
    request.update(packageId=package_id, agreementIds=ids, disclosureIds=disclosures)
    return request, delivery._document_id(data['expectedDocumentId']), delivery._fingerprint(data['expectedRequestFingerprint'])


async def plan(user, data, action, *, read_rows, prepare, signing_context, signing_available, inspect, matches, extra=()):
    packages.owner(user); data = deepcopy(data)
    request, document_id, fingerprint = context(data, action, extra)
    raw, saved = await delivery.owned(user, request['packageId'], read_rows)
    if (saved['version'] != request['expectedVersion'] or saved['sent'] or saved['status'] not in {'draft', 'ready_for_review', 'failed'}
            or delivery.tracked(raw, fingerprint) != document_id):
        raise PermissionError('The existing request changed. Check its saved status before recovery.')
    journal = raw['signwell_delivery_journal']
    if (type(journal.get('version')) is not int or journal['version'] != 1 or journal.get('phase') not in {'prepared', 'sending'}
            or type(journal.get('started_at')) not in {int, float} or not math.isfinite(journal['started_at']) or journal['started_at'] < 0):
        raise PermissionError('This saved attempt needs a status check before recovery.')
    packages.identifier(journal.get('attempt_id'))
    selected = delivery.source_selection(raw)
    if selected is not None and selected != {'agreementIds': request['agreementIds'], 'disclosureIds': request['disclosureIds']}:
        raise PermissionError('Choose the exact saved forms from this signing request.')
    proof = {'packageId': saved['id'], 'version': saved['version'], 'updatedAt': saved['updatedAt'], 'documentId': document_id,
             'requestFingerprint': fingerprint, 'attemptId': journal['attempt_id'], 'phase': journal['phase'], 'startedAt': journal['started_at']}
    recovery_fingerprint = hashlib.sha256(json.dumps(proof, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()).hexdigest()
    if 'confirmedRecoveryFingerprint' in data and data['confirmedRecoveryFingerprint'] != recovery_fingerprint:
        raise PermissionError('The saved attempt changed. Review its current PDFs again.')
    metadata, payload = await review.review(user, request, read_rows=read_rows, prepare=prepare,
        signing_context=signing_context, signing_available=signing_available, _tracked=True, _details=True)
    if metadata['packageFingerprint'] != fingerprint or metadata['recipients'] != review._recipients(journal.get('recipients')):
        raise PermissionError('The saved documents or signers changed. No new invitation was requested.')
    document = await inspect(document_id)
    if not isinstance(document, dict) or (document.get('id') or document.get('document_id')) != document_id:
        raise RuntimeError('The exact saved provider document could not be confirmed.')
    signwell_delivery.verify_document_identity(document, document_id, fingerprint)
    if signwell_delivery.document_state(document) != 'draft':
        raise PermissionError('This provider request is no longer an unsent draft. Check its status.')
    if matches(document, payload) is not True:
        raise PermissionError('The existing signing fields or recipients differ from the reviewed request.')
    latest, _ = await delivery.owned(user, request['packageId'], read_rows)
    if latest != raw:
        raise PermissionError('The saved attempt changed while its documents were being reviewed.')
    return {**metadata, 'nativePackageRecoveryVersion': 1, 'documentId': document_id, 'requestFingerprint': fingerprint,
            'recoveryFingerprint': recovery_fingerprint}, payload


async def describe(user, data, **adapters):
    metadata, _ = await plan(user, data, 'review_native_document_package_recovery', **adapters)
    return metadata


async def preview(user, data, **adapters):
    extra = {'confirmedRecoveryFingerprint', 'documentIndex', 'expectedSourceVersion'}
    if (not isinstance(data, dict) or type(data.get('documentIndex')) is not int or not 0 <= data['documentIndex'] < 8
            or not isinstance(data.get('expectedSourceVersion'), str)):
        raise ValueError('Open a PDF from the current saved-request review.')
    delivery._fingerprint(data.get('confirmedRecoveryFingerprint'))
    metadata, payload = await plan(user, data, 'preview_native_document_package_recovery', extra=extra, **adapters)
    index = data['documentIndex']
    if index >= len(metadata['documents']): raise ValueError('Choose a document from the saved request.')
    document = metadata['documents'][index]
    if data['confirmedRecoveryFingerprint'] != metadata['recoveryFingerprint'] or data['expectedSourceVersion'] != document['sourceVersion']:
        raise PermissionError('The saved-request review changed. Review it again before continuing.')
    content = base64.b64decode(payload['files'][index]['file_base64'], validate=True)
    return content, document['fileName'], {
        'X-HomeOfferFlow-Package-Id': metadata['packageId'], 'X-HomeOfferFlow-Package-Version': str(metadata['expectedVersion']),
        'X-HomeOfferFlow-Packet-Fingerprint': metadata['packageFingerprint'], 'X-HomeOfferFlow-Document-Index': str(index),
        'X-HomeOfferFlow-Source-Id': document['sourceId'], 'X-HomeOfferFlow-Source-Version': document['sourceVersion'],
        'X-HomeOfferFlow-Page-Count': str(document['pageCount']), 'X-HomeOfferFlow-Document-Id': metadata['documentId'],
        'X-HomeOfferFlow-Recovery-Fingerprint': metadata['recoveryFingerprint']}


async def send(user, data, *, send_package, **adapters):
    extra = {'confirmedRecoveryFingerprint', 'confirmedRecipients', 'viewedDocuments', 'confirmed'}
    if not isinstance(data, dict) or data.get('confirmed') is not True:
        raise ValueError('Confirm all saved-request PDFs and signers before sending.')
    delivery._fingerprint(data.get('confirmedRecoveryFingerprint'))
    metadata, _ = await plan(user, data, 'recover_native_document_package', extra=extra, **adapters)
    viewed = data['viewedDocuments']; recipients = data['confirmedRecipients']
    if (not isinstance(viewed, list) or any(type(index) is not int for index in viewed)
            or sorted(viewed) != list(range(len(metadata['documents'])))):
        raise ValueError('Open every saved-request PDF before sending.')
    if (data['confirmedRecoveryFingerprint'] != metadata['recoveryFingerprint'] or recipients != metadata['recipients']
            or not isinstance(recipients, list) or any(not isinstance(row, dict) or set(row) != {'id', 'name', 'email'} for row in recipients)
            or not metadata['combinedSigningAvailable']):
        raise PermissionError('Review the current saved request and signer details before sending.')
    result = await send_package(user, metadata['packageId'], metadata['agreementIds'], metadata['packageFingerprint'],
        disclosure_ids=metadata['disclosureIds'], _expected_version=metadata['expectedVersion'], _expected_document_id=metadata['documentId'])
    return await delivery.confirm(user, metadata, result, read_rows=adapters['read_rows'], expected_document_id=metadata['documentId'])
