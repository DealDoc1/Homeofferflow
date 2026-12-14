"""Read the original completed package PDF; never render, write, send or reset."""
from copy import deepcopy
from io import BytesIO
from pypdf import PdfReader

from lib import native_document_packages as packages
from lib import native_package_delivery as delivery
from lib import signwell_delivery


def request(data):
    if (not isinstance(data, dict) or set(data) != {'action', 'nativePackageDocumentVersion', 'packageId',
            'expectedVersion', 'expectedUpdatedAt', 'expectedDocumentId', 'confirmedPackageFingerprint'}
            or data['action'] != 'download_native_document_package_pdf'
            or type(data['nativePackageDocumentVersion']) is not int or data['nativePackageDocumentVersion'] != 1):
        raise ValueError('Open the current signed package before downloading.')
    identifier = packages.identifier(data['packageId'])
    if type(data['expectedVersion']) is not int or not 1 <= data['expectedVersion'] <= 2147483647:
        raise ValueError('Refresh the saved package.')
    try:
        packages._date(data['expectedUpdatedAt']); delivery._document_id(data['expectedDocumentId'])
    except RuntimeError:
        raise ValueError('Refresh the saved package.') from None
    return identifier, delivery._fingerprint(data['confirmedPackageFingerprint'])


async def completed(user, data, *, read_rows, inspect, download):
    packages.owner(user); data = deepcopy(data)
    package_id, fingerprint = request(data)
    raw, saved = await delivery.owned(user, package_id, read_rows)
    try:
        document_id = delivery.tracked(raw, fingerprint)
    except signwell_delivery.DeliveryMismatch:
        raise PermissionError('The saved signing request changed. Check its current status.') from None
    if (saved['status'] != 'signed' or not saved['sent'] or not document_id
            or saved['version'] != data['expectedVersion'] or saved['updatedAt'] != data['expectedUpdatedAt']
            or document_id != data['expectedDocumentId']):
        raise PermissionError('Check this same package’s current signing status before downloading.')
    document = await inspect(document_id)
    if not isinstance(document, dict) or (document.get('id') or document.get('document_id')) != document_id:
        raise RuntimeError('The provider did not confirm this exact saved document.')
    try:
        signwell_delivery.verify_document_identity(document, document_id, fingerprint)
    except signwell_delivery.DeliveryMismatch:
        raise PermissionError('The provider document differs from the saved request.') from None
    if signwell_delivery.document_state(document) != 'signed':
        raise PermissionError('The original package has not been confirmed fully signed.')
    content = await download(document_id)
    try:
        if not isinstance(content, bytes) or not content.startswith(b'%PDF-'):
            raise ValueError()
        page_count = len(PdfReader(BytesIO(content)).pages)
        if page_count < 1: raise ValueError()
    except Exception:
        raise RuntimeError('The signed package PDF is not ready. Check status and try again.') from None
    # Full owned reread closes replacement/status/journal/client races while the
    # artifact was downloading. No source regeneration or completion write.
    latest, _ = await delivery.owned(user, package_id, read_rows)
    if latest != raw or delivery.tracked(latest, fingerprint) != document_id:
        raise PermissionError('This saved package changed during download. Refresh its status.')
    return content, 'HomeOfferFlow_Completed_Package.pdf', {
        'X-HomeOfferFlow-Native-Package-Document-Version': '1',
        'X-HomeOfferFlow-Package-Id': package_id, 'X-HomeOfferFlow-Package-Version': str(saved['version']),
        'X-HomeOfferFlow-Package-Updated-At': saved['updatedAt'], 'X-HomeOfferFlow-Document-Id': document_id,
        'X-HomeOfferFlow-Packet-Fingerprint': fingerprint, 'X-HomeOfferFlow-Document-Kind': 'completed',
        'X-HomeOfferFlow-Page-Count': str(page_count)}
