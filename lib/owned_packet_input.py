"""Bind native preparation to owned saved terms and its reviewed draft version."""
import base64
import copy
import uuid
from lib.production_adapter import _uploaded_docs


class OwnedPacketConflict(ValueError):
    pass


def _uuid(value):
    try:
        return str(uuid.UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ValueError('Choose a saved offer.') from None


def owned_packet_input(payload, user_id, *, load, load_iabs=None, load_signed=None):
    allowed = {'action', 'offerId', 'expectedLastUpdated', 'uploadedDisclosureDocs', 'includeIabs', 'expectedIabs', 'expectedSignedDisclosure'}
    if not isinstance(payload, dict) or set(payload) - allowed or 'expectedLastUpdated' not in payload:
        raise ValueError('Reopen the saved draft before preparing its packet.')
    identity, owner = _uuid(payload.get('offerId')), _uuid(user_id)
    version = payload['expectedLastUpdated']
    if version is not None and (not isinstance(version, str) or not version or len(version) > 128):
        raise ValueError('The saved draft version is required.')
    record = load(identity, owner)
    if not isinstance(record, dict) or record.get('id') != identity or record.get('user_id') != owner or record.get('deleted_at'):
        raise PermissionError('That offer is unavailable.')
    if record.get('last_updated') != version:
        raise OwnedPacketConflict('This draft changed. Reopen its latest version before preparing the packet.')
    original = record.get('offer_data')
    if not isinstance(original, dict) or not original:
        raise ValueError('Complete the saved offer before preparing its packet.')
    if (record.get('signwell_document_id')
            or str(record.get('status') or '').lower() not in {'draft', 'generation failed'}
            or record.get('generated_at') or '_hof_signature_delivery' in original
            or any(original.get(key) for key in ('signwellDocumentId', 'signwell_document_id', 'generatedAt', 'generated_at'))):
        raise OwnedPacketConflict('This offer already has a prepared packet. Open its saved documents.')
    uploads = payload.get('uploadedDisclosureDocs', [])
    if not isinstance(uploads, list):
        raise ValueError('Attach the selected PDFs before preparing.')
    names = original.get('uploadedDocNames', [])
    fields = {'name', 'type', 'size', 'mimeType', 'base64', 'needsBuyerSignature', 'needsBuyerInitials'}
    types = {'seller_disclosure', 'survey', 'hoa_documents', 'pid_mud_notice', 'lead_based_paint', 'other'}
    for doc in uploads:
        if (not isinstance(doc, dict) or set(doc) - fields or doc.get('type') not in types
                or not isinstance(doc.get('name'), str) or not doc['name'] or len(doc['name']) > 180
                or doc.get('mimeType') != 'application/pdf' or type(doc.get('size')) is not int
                or doc.get('needsBuyerSignature') is not False or doc.get('needsBuyerInitials') is not False):
            raise ValueError('Review the attached PDF labels before preparing.')
    if not isinstance(names, list) or any(not isinstance(name, str) for name in names) or sorted(names) != sorted(doc['name'] for doc in uploads):
        raise OwnedPacketConflict('Selected files changed. Save and review them before preparing.')
    docs = _uploaded_docs({'uploadedDisclosureDocs': uploads})
    if any(doc['size'] != len(doc['raw']) for doc in docs):
        raise ValueError('An attachment changed. Choose the original PDF again.')
    working = {key: copy.deepcopy(value) for key, value in original.items() if not key.startswith('_')
               and key not in {'signwell', 'backend_saved', 'uploadedDisclosureDocs', 'uploadedDocs', 'purchaseDisclosurePacket'}}
    working['_hofOfferId'] = identity
    if uploads or 'uploadedDisclosureDocs' in original:
        working['uploadedDisclosureDocs'] = copy.deepcopy(uploads)
    signed_id = original.get('purchaseSignedDisclosureId')
    expected_signed = payload.get('expectedSignedDisclosure')
    if signed_id or expected_signed is not None:
        if (not signed_id or not isinstance(expected_signed, dict) or set(expected_signed) != {'id', 'sha256'}
                or expected_signed.get('id') != signed_id
                or expected_signed.get('sha256') != original.get('purchaseSignedDisclosureSha256')
                or not callable(load_signed) or original.get('purchaseSellerDisclosureId')
                or any(doc.get('type') == 'seller_disclosure' for doc in uploads)):
            raise OwnedPacketConflict('Review the saved disclosure selection before preparing.')
        _uuid(signed_id)
        signed = load_signed(expected_signed, working)
        if not isinstance(signed, dict) or (signed.get('homeOfferFlowDisclosureReceipt') or {}).get('sourceDisclosureId') != signed_id:
            raise OwnedPacketConflict('The signed disclosure could not be verified.')
        working.setdefault('uploadedDisclosureDocs', []).append(copy.deepcopy(signed))
        _uploaded_docs(working)
    include = payload.get('includeIabs', False)
    if type(include) is not bool or not include and payload.get('expectedIabs') is not None:
        raise ValueError('Choose whether to include your saved IABS.')
    if include or 'includeAgentIabs' in original:
        working['includeAgentIabs'] = include
    if include:
        expected = payload.get('expectedIabs')
        if (not isinstance(expected, dict) or set(expected) != {'id', 'updated_at'}
                or not isinstance(expected.get('updated_at'), str) or not expected['updated_at']
                or len(expected['updated_at']) > 128 or not callable(load_iabs)):
            raise ValueError('Refresh your saved IABS before including it.')
        _uuid(expected.get('id'))
        raw, meta = load_iabs(owner, expected)
        if (meta.get('user_id') != owner or meta.get('id') != expected['id']
                or meta.get('updated_at') != expected['updated_at'] or meta.get('byte_size') != len(raw)):
            raise OwnedPacketConflict('Your saved IABS changed. Refresh it before including it.')
        working.setdefault('uploadedDisclosureDocs', []).append({'name': meta.get('original_filename') or 'My IABS.pdf',
            'type': 'agent_iabs', 'size': len(raw), 'mimeType': 'application/pdf',
            'needsBuyerSignature': False, 'needsBuyerInitials': False, 'base64': base64.b64encode(raw).decode()})
        _uploaded_docs(working)
    return working, version
