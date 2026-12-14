"""Read-only native package review and exact signing-PDF transport.

No PDF rewriting, reservation, provider request, storage or document delivery.
"""
import base64
from copy import deepcopy
from io import BytesIO
import re

from pypdf import PdfReader
from lib import agent_document_package as shared
from lib import native_document_packages as packages
from lib import native_package_preparation as preparation
from lib import signwell_delivery
from lib.custom_document_package import DOCUMENTS


def request(data):
    if (not isinstance(data, dict) or set(data) != {'action', 'nativePackageReviewVersion', 'packageId', 'expectedVersion', 'agreementIds', 'disclosureIds'}
            or data.get('action') != 'review_native_document_package' or type(data.get('nativePackageReviewVersion')) is not int
            or data['nativePackageReviewVersion'] != 1):
        raise ValueError('Use the current package review and provide only the selected saved forms.')
    package_id = packages.identifier(data['packageId'])
    version = data['expectedVersion']
    if type(version) is not int or not 1 <= version <= 2147483647:
        raise ValueError('Refresh this saved package before reviewing it.')
    ids = preparation.source_ids(data['agreementIds'], maximum=8)
    disclosures = preparation.source_ids(data['disclosureIds'], maximum=1)
    if not 1 <= len(ids) + len(disclosures) <= 8:
        raise ValueError('Choose the saved forms for this package.')
    return package_id, version, ids, disclosures


def _recipients(rows):
    if not isinstance(rows, list) or not 1 <= len(rows) <= 128:
        raise RuntimeError('The package signers could not be confirmed.')
    result = []; ids = set(); emails = set()
    for row in rows:
        if (not isinstance(row, dict) or not isinstance(row.get('id'), str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,180}', row['id'])
                or not isinstance(row.get('name'), str) or not 1 <= len(row['name'].strip()) <= 1000
                or not isinstance(row.get('email'), str) or len(row['email']) > 254 or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', row['email'])
                or row['id'] in ids or row['email'].lower() in emails):
            raise RuntimeError('The package signers could not be confirmed.')
        ids.add(row['id']); emails.add(row['email'].lower())
        result.append({key: row[key] for key in ('id', 'name', 'email')})
    return result


def _documents(agreements, payload, package):
    metadata = payload.get('metadata')
    files = payload.get('files'); fields = payload.get('fields')
    if (not isinstance(metadata, dict) or not isinstance(files, list) or not 1 <= len(files) <= 8
            or not isinstance(fields, list) or len(fields) != len(files) or len(agreements) != len(files)
            or metadata.get('form_codes') != [row.get('form_code') for row in agreements]):
        raise RuntimeError('The package documents could not be confirmed.')
    included = [shared.prepared_document_codes(row) for row in agreements]
    info = metadata.get('information_document_codes', [])
    fingerprints = metadata.get('document_content_fingerprints')
    hashes = metadata.get('information_document_hashes')
    if (not isinstance(fingerprints, list) or len(fingerprints) != len(files)
            or any(not isinstance(value, str) or not re.fullmatch(r'[a-f0-9]{64}', value) for value in fingerprints)
            or not isinstance(hashes, dict) or any(code != 'IABS' or not isinstance(value, str)
                or not re.fullmatch(r'[a-f0-9]{64}', value) for code, value in hashes.items())):
        raise RuntimeError('The package content identity could not be confirmed.')
    if not isinstance(info, list) or any(code != 'IABS' for code in info) or len(set(info)) != len(info):
        raise RuntimeError('The information pages could not be confirmed.')
    if ('IABS' in package['documents']) != ('IABS' in info) or any(code not in info for code in hashes):
        raise RuntimeError('The information pages could not be confirmed.')
    if info and not any('IABS' in codes for codes in included) and 'IABS' not in hashes:
        raise RuntimeError('The information pages could not be confirmed.')
    # Shared preparation appends a separately selected IABS to its first file.
    # If a saved form already contains it, keep that actual file association.
    for code in info:
        if not any(code in codes for codes in included): included[0].append(code)
    shared.validate_package_completeness(package['documents'], [code for codes in included for code in codes])
    result = []
    for index, (row, file, group, codes) in enumerate(zip(agreements, files, fields, included)):
        try:
            source_id = packages.identifier(row['id']); stamp = packages._date(row['updated_at'])
            if (not isinstance(file, dict) or not isinstance(file.get('name'), str)
                    or file['name'] != 'HomeOfferFlow_' + row['form_code'].replace('-', '_') + '.pdf'
                    or not isinstance(group, list) or not group or not isinstance(file.get('file_base64'), str)):
                raise ValueError()
            content = base64.b64decode(file['file_base64'], validate=True)
            if not content.startswith(b'%PDF-'): raise ValueError()
            page_count = len(PdfReader(BytesIO(content)).pages)
            if page_count < 1: raise ValueError()
        except Exception:
            raise RuntimeError('The package PDF could not be confirmed.') from None
        names = {item['code']: item['name'] for item in DOCUMENTS}
        result.append({'index': index, 'formCode': row['form_code'], 'documentCodes': codes,
            'documentNames': [names.get(code, code) for code in codes],
            'informationOnly': [code for code in codes if code == 'IABS'], 'fileName': file['name'],
            'pageCount': page_count, 'byteLength': len(content), 'fieldCount': len(group),
            'sourceKind': 'seller_disclosure' if row.get('_hof_source_kind') == 'seller_disclosure' else 'agreement',
            'sourceId': source_id, 'sourceVersion': stamp})
    return result


def _same_clients(raw, before):
    try:
        # Reuse the owned projection to compare all public client details and
        # the selected IABS proof, without trusting omitted legacy columns.
        row = {**raw, 'agent_user_id': before['ownerUserId'], 'client_request_id': before['requestId'],
               'created_at': before['createdAt'], 'updated_at': before['updatedAt']}
        projected = packages.project(row, before['ownerUserId'], package_id=before['id'])
        return projected['clientInfo'] == before['clientInfo'] and projected['status'] == before['status']
    except (KeyError, TypeError, ValueError, RuntimeError, PermissionError):
        return False


async def review(user, data, *, read_rows, prepare, signing_context, signing_available, _pdf_index=None, _tracked=False, _details=False):
    packages.owner(user); data = deepcopy(data)
    package_id, version, ids, disclosures = request(data)
    before = await preparation.owned(user, package_id, version, read_rows)
    allowed = (before['status'] in {'draft', 'ready_for_review', 'failed'} and before['deliveryTracked']
               and before['deliveryReserved'] and not before['sent']) if _tracked else preparation.preparable(before)
    if not allowed:
        raise PermissionError('This package already has a signing record. Refresh its progress.')
    prepared_id, raw, agreements, payload = await prepare(user, package_id, ids, disclosure_ids=disclosures)
    if (prepared_id != package_id or not isinstance(raw, dict) or raw.get('id') != package_id or raw.get('version') != version
            or raw.get('document_codes') != before['documents'] or raw.get('transaction_type') != before['transaction']
            or not isinstance(agreements, list) or not isinstance(payload, dict) or payload.get('apply_signing_order') is not False
            or not _same_clients(raw, before) or any(not isinstance(row, dict) for row in agreements)
            or raw.get('sent_at') or not _tracked and (raw.get('signwell_document_id') or raw.get('signwell_delivery_journal') is not None)):
        raise PermissionError('The package changed. Refresh before reviewing its documents.')
    references = [('seller_disclosure' if row.get('_hof_source_kind') == 'seller_disclosure' else 'agreement', row.get('id')) for row in agreements]
    if references != [('agreement', value) for value in ids] + [('seller_disclosure', value) for value in disclosures]:
        raise RuntimeError('The selected package forms could not be confirmed.')
    documents = _documents(agreements, payload, before)
    recipients = _recipients(payload.get('recipients'))
    fingerprint = signwell_delivery.request_fingerprint(payload, signing_context(user, package_id, raw, agreements, payload))
    if _tracked:
        signwell_delivery.verify_tracked_request(raw.get('signwell_document_id'), raw.get('signwell_delivery_journal'), fingerprint)
    # A client, package or delivery change while rendering invalidates the
    # review. Sources are pinned to their rendered version; later PDF/delivery
    # must revalidate that identity. Byte timestamps are not review identities;
    # use the exact same semantic fingerprint as web review and later delivery.
    await preparation.unchanged(user, before, read_rows)
    result = {'nativePackageReviewVersion': 1, 'packageId': package_id, 'expectedVersion': version,
            'agreementIds': ids, 'disclosureIds': disclosures, 'package': before, 'packageFingerprint': fingerprint,
            'documents': documents, 'recipients': recipients, 'applySigningOrder': False,
            'combinedSigningAvailable': bool(signing_available), 'sent': False, 'providerRequestCreated': False}
    if _details:
        return result, payload
    if _pdf_index is not None:
        if _pdf_index >= len(documents):
            raise ValueError('Choose a document in the current package review.')
        return result, base64.b64decode(payload['files'][_pdf_index]['file_base64'], validate=True)
    return result


async def preview(user, data, **adapters):
    packages.owner(user)
    if (not isinstance(data, dict) or set(data) != {'action', 'nativePackageReviewVersion', 'packageId', 'expectedVersion',
            'agreementIds', 'disclosureIds', 'confirmedPackageFingerprint', 'documentIndex', 'expectedSourceVersion'}
            or data.get('action') != 'preview_native_document_package'
            or type(data.get('documentIndex')) is not int or not 0 <= data['documentIndex'] < 8
            or not isinstance(data.get('confirmedPackageFingerprint'), str)
            or not re.fullmatch(r'[a-f0-9]{64}', data['confirmedPackageFingerprint'])
            or not isinstance(data.get('expectedSourceVersion'), str)):
        raise ValueError('Open a document from the current package review.')
    index = data['documentIndex']
    context = {key: value for key, value in data.items() if key not in {'confirmedPackageFingerprint', 'documentIndex', 'expectedSourceVersion'}}
    context['action'] = 'review_native_document_package'
    result, content = await review(user, context, _pdf_index=index, **adapters)
    document = result['documents'][index]
    if (result['packageFingerprint'] != data['confirmedPackageFingerprint']
            or document['sourceVersion'] != data['expectedSourceVersion']):
        raise PermissionError('The package documents changed. Reload the review before opening them.')
    return content, document['fileName'], {
        'X-HomeOfferFlow-Package-Id': result['packageId'],
        'X-HomeOfferFlow-Package-Version': str(result['expectedVersion']),
        'X-HomeOfferFlow-Packet-Fingerprint': result['packageFingerprint'],
        'X-HomeOfferFlow-Document-Index': str(index),
        'X-HomeOfferFlow-Source-Id': document['sourceId'],
        'X-HomeOfferFlow-Source-Version': document['sourceVersion'],
        'X-HomeOfferFlow-Page-Count': str(document['pageCount']),
    }


def stream_pdf(handler, content, filename, headers):
    """Stream original bytes once; the platform handles transport framing.

    Python streaming is enabled by default on Vercel. Do not manually frame
    chunked HTTP or alter existing PDF responses. Hosted acceptance is separate
    from the local HTTP streaming/integrity tests.
    """
    handler.send_response(200)
    for key, value in {'Content-Type': 'application/pdf', 'Content-Disposition': f'inline; filename="{filename}"',
            'Content-Length': str(len(content)), 'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff', **headers}.items():
        handler.send_header(key, value)
    handler.end_headers()
    try:
        for offset in range(0, len(content), 64 * 1024):
            handler.wfile.write(content[offset:offset + 64 * 1024])
            handler.wfile.flush()
    except OSError:
        # A cancelled download cannot turn into a JSON success/error appended
        # to a partially written PDF, nor trigger another generation/send.
        handler.close_connection = True
