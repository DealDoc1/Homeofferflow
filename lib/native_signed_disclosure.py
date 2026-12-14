"""Reuse the existing owner-authenticated signed-artifact API, never client PDFs."""
import base64
import hashlib
import re
import uuid
import httpx
from lib.owned_packet_input import OwnedPacketConflict


def load_signed_disclosure(selection, offer, authorization, *, client=None):
    client = client or httpx
    try:
        identity = str(uuid.UUID(str(selection.get('id'))))
    except (ValueError, TypeError, AttributeError):
        raise ValueError('Choose a saved signed disclosure.') from None
    if (set(selection) != {'id', 'sha256'} or not re.fullmatch('[0-9a-f]{64}', str(selection.get('sha256', '')))
            or not isinstance(authorization, str) or not authorization.lower().startswith('bearer ')):
        raise ValueError('Refresh the signed disclosure before including it.')
    # Fixed application origin; no caller URL, service-role credential or redirect.
    # That existing action verifies ownership, live completion/source metadata,
    # seller-only signing, matching property and the original complete PDF.
    response = client.post('https://www.homeofferflow.com/api/signwell-status',
        headers={'Authorization': authorization, 'Content-Type': 'application/json'},
        json={'action': 'prepare_purchase_disclosure', 'sellerDisclosureId': identity,
              'property': {key: offer.get(key) for key in ('address', 'city', 'state', 'zip')}},
        timeout=25, follow_redirects=False)
    if response.status_code != 200 or len(response.content) > 4 * 1024 * 1024:
        raise OwnedPacketConflict('The signed disclosure could not be verified. Choose it again before preparing.')
    result = response.json(); doc = result.get('attachment') or {}; receipt = doc.get('homeOfferFlowDisclosureReceipt') or {}
    try:
        raw = base64.b64decode(doc.get('base64', ''), validate=True)
    except (ValueError, TypeError):
        raise OwnedPacketConflict('The signed disclosure could not be read.') from None
    if (result.get('ok') is not True or receipt.get('sourceDisclosureId') != identity
            or receipt.get('sha256') != selection['sha256'] or hashlib.sha256(raw).hexdigest() != selection['sha256']
            or doc.get('type') != 'seller_disclosure' or doc.get('mimeType') != 'application/pdf'
            or doc.get('name') != 'Seller-disclosure-' + identity + '.pdf'
            or type(doc.get('size')) is not int or doc['size'] != len(raw)
            or not raw.startswith(b'%PDF-') or len(raw) > 2 * 1024 * 1024):
        raise OwnedPacketConflict('The signed disclosure changed. Review the current copy before preparing.')
    return {key: doc[key] for key in ('name', 'type', 'size', 'mimeType', 'base64', 'homeOfferFlowDisclosureReceipt')}
