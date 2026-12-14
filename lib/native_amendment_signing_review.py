"""Read-only amendment recipients and exact signing PDF; never dispatch a send."""
from copy import deepcopy
import json
import re
import secrets
from urllib.parse import quote

from lib import native_standalone_forms as drafts
from lib import standalone_draft_request as identity

CODE = 'TREC-39-11'
ACTIONS = {'review_native_amendment_signing', 'preview_native_amendment_signing'}


async def review(user, data, *, read_rows, parse, render, resolve_recipients, labels, fingerprint):
    required = {'action', 'nativeAmendmentSigningReviewVersion', 'agreementId', 'expectedAgreementVersion'}
    preview = data.get('action') == 'preview_native_amendment_signing'
    allowed = required | {'clientEmails'} | ({'confirmedPacketFingerprint'} if preview else set())
    if (data.get('action') not in ACTIONS or not required <= set(data) or set(data) - allowed
            or type(data.get('nativeAmendmentSigningReviewVersion')) is not int
            or data['nativeAmendmentSigningReviewVersion'] != 1):
        raise ValueError('Refresh this amendment before reviewing its signers.')
    agreement_id = identity.request_id(data['agreementId'])
    owner = identity.request_id(user['id'])
    query = ('hof_standalone_agreements?id=eq.' + agreement_id + '&agent_user_id=eq.' + owner
             + '&form_code=eq.' + quote(CODE) + '&status=in.(draft,failed)'
             + '&select=id,agent_user_id,form_code,form_source_id,source_revision,client_names,'
               'agreement_data,status,signwell_status,signwell_document_id,updated_at&limit=2')
    rows = await read_rows(query)
    if not isinstance(rows, list) or len(rows) != 1:
        raise PermissionError('This amendment is unavailable for signing review.')
    agreement = deepcopy(rows[0])
    saved = drafts.project(user, agreement, agreement_id, {CODE: parse})
    if (saved['formCode'] != CODE or saved['status'] not in {'draft', 'failed'}
            or saved['version'] != data['expectedAgreementVersion']):
        raise ValueError('This amendment changed. Refresh it before reviewing its signers.')
    if saved['documentId'] or saved['deliveryReserved']:
        raise PermissionError('A signing request is already recorded. Check its status before continuing.')
    ready = 'clientEmails' in data
    if preview and not ready:
        raise ValueError('Confirm every Buyer and Seller email before opening the signing PDF.')
    emails = data.get('clientEmails', [''] * len(saved['clientNames']))
    if (not isinstance(emails, list) or len(emails) != len(saved['clientNames'])
            or any(not isinstance(e, str) or len(e.strip()) > 254
                   or ready and not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', e.strip()) for e in emails)):
        raise ValueError('Provide one valid signing email for each Buyer and Seller.')
    emails = [e.strip() for e in emails]
    if ready and len(set(e.casefold() for e in emails)) != len(emails):
        raise ValueError('Each Buyer and Seller needs a different signing email.')
    recipients = await resolve_recipients(user, agreement, emails)
    expected = [{'id': str(i + 1), 'name': name, 'email': emails[i]}
                for i, name in enumerate(saved['clientNames'])]
    if recipients != expected:
        raise RuntimeError('The amendment signing contacts could not be confirmed.')
    signer_labels = labels(agreement)
    if len(signer_labels) != len(recipients):
        raise RuntimeError('The amendment signing contacts could not be confirmed.')
    context = {}
    pdf = await render(user, agreement, for_signing=True, fingerprint_context=context)
    from io import BytesIO
    from pypdf import PdfReader
    page_count = len(PdfReader(BytesIO(pdf)).pages)
    if not 1 <= page_count <= 1000:
        raise RuntimeError('The amendment signing PDF could not be confirmed.')
    proof = fingerprint(user, agreement, context, pdf, recipients)
    # Keep source/renderer/contact identity and PDF bytes bound to the saved version.
    current = await read_rows(query)
    if json.dumps(current, sort_keys=True, allow_nan=False) != json.dumps([agreement], sort_keys=True, allow_nan=False):
        raise ValueError('This amendment changed. Refresh it before reviewing its signers.')
    result = {'nativeAmendmentSigningReviewVersion': 1, 'agreementId': agreement_id,
              'agreementVersion': saved['version'], 'formCode': CODE, 'applySigningOrder': False,
              'readyForDelivery': ready, 'packetFingerprint': proof,
              'recipients': [{**r, 'label': signer_labels[i], 'emailEditable': True, 'nameEditable': False}
                             for i, r in enumerate(recipients)],
              'packet': {'pageCount': page_count, 'included': [CODE], 'informationOnly': [],
                         'pending': [], 'otherDocuments': []}}
    if not preview:
        return result
    expected_proof = data.get('confirmedPacketFingerprint')
    if not ready or not isinstance(expected_proof, str) or not re.fullmatch(r'[0-9a-f]{64}', expected_proof) or not secrets.compare_digest(proof, expected_proof):
        raise ValueError('The amendment or signing contacts changed. Review them again before continuing.')
    return pdf, {'X-HomeOfferFlow-Agreement-Id': agreement_id,
                 'X-HomeOfferFlow-Agreement-Version': saved['version'],
                 'X-HomeOfferFlow-Packet-Fingerprint': proof}
