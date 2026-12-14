"""Native confirmation/status boundary around shared custom-package delivery.

No provider write on Check, no automatic retry, no creation-claim reset.
"""
from copy import deepcopy
import re
from urllib.parse import quote

from lib import native_document_packages as packages
from lib import native_package_review as review
from lib import signwell_delivery as delivery
from lib.native_package_preparation import source_ids

VERSION = 1


def _fingerprint(value):
    if not isinstance(value, str) or not re.fullmatch(r'[a-f0-9]{64}', value):
        raise ValueError('Review the saved package before confirming its delivery.')
    return value


def _document_id(value):
    if not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,180}', value):
        raise RuntimeError('The saved signing request could not be confirmed.')
    return value


async def owned(user, package_id, read_rows):
    owner = packages.owner(user)
    rows = await read_rows('hof_custom_document_packages?'
        f'id=eq.{quote(package_id, safe="")}&agent_user_id=eq.{quote(owner, safe="")}'
        f'&select={packages.SELECT},content_fingerprint&limit=1')
    if rows == []:
        raise PermissionError('That saved package is unavailable.')
    if not isinstance(rows, list) or len(rows) != 1:
        raise RuntimeError('The saved package could not be confirmed.')
    projected = packages.project(rows[0], owner, package_id=package_id)
    return deepcopy(rows[0]), projected


def context(data, action, extra):
    fields = {'action', 'nativePackageDeliveryVersion', 'packageId', 'confirmedPackageFingerprint', *extra}
    if (not isinstance(data, dict) or set(data) != fields or data.get('action') != action
            or type(data.get('nativePackageDeliveryVersion')) is not int or data['nativePackageDeliveryVersion'] != VERSION):
        raise ValueError('Use the current package signing confirmation.')
    return packages.identifier(data['packageId']), _fingerprint(data['confirmedPackageFingerprint'])


def tracked(raw, fingerprint):
    journal = raw.get('signwell_delivery_journal')
    if not isinstance(journal, dict) or journal.get('fingerprint') != fingerprint or raw.get('content_fingerprint') != fingerprint:
        raise PermissionError('The saved signing attempt differs from this review. Reopen its current status.')
    doc_id = raw.get('signwell_document_id')
    if not doc_id:
        if journal.get('phase') != 'creating' or journal.get('document_id') not in (None, ''):
            raise RuntimeError('The saved signing attempt could not be confirmed.')
        return None
    doc_id = _document_id(doc_id)
    delivery.verify_tracked_request(doc_id, journal, fingerprint)
    return doc_id


def source_selection(raw):
    value = (raw.get('signwell_delivery_journal') or {}).get('package_sources')
    if value is None:
        return None
    try:
        if not isinstance(value, dict) or set(value) != {'version', 'agreement_ids', 'disclosure_ids'} or type(value['version']) is not int or value['version'] != 1:
            raise ValueError()
        ids = source_ids(value['agreement_ids'], maximum=8); disclosures = source_ids(value['disclosure_ids'], maximum=1)
        if not 1 <= len(ids) + len(disclosures) <= 8: raise ValueError()
    except (TypeError, ValueError):
        raise RuntimeError('The saved source selection could not be confirmed.') from None
    return {'agreementIds': ids, 'disclosureIds': disclosures}


def receipt(saved, fingerprint, *, state, document_id=None, test_mode=None, recovered=False, created=False, source='saved', selection=None):
    return {'nativePackageDeliveryVersion': VERSION, 'packageId': saved['id'], 'package': saved,
            'packageFingerprint': fingerprint, 'state': state, 'documentId': document_id,
            'deliveryConfirmed': state in {'sent', 'signed'}, 'recovered': recovered,
            'testMode': test_mode, 'providerRequestCreated': created, 'statusSource': source, 'recoverySelection': selection}


async def get(user, data, *, read_rows):
    packages.owner(user); data = deepcopy(data)
    if (not isinstance(data, dict) or set(data) != {'action', 'nativePackageDeliveryVersion', 'packageId'}
            or data.get('action') != 'get_native_document_package_delivery'
            or type(data.get('nativePackageDeliveryVersion')) is not int or data['nativePackageDeliveryVersion'] != VERSION):
        raise ValueError('Use the current saved package lookup.')
    package_id = packages.identifier(data['packageId'])
    raw, saved = await owned(user, package_id, read_rows)
    journal = raw.get('signwell_delivery_journal')
    if journal is None and not saved['deliveryTracked'] and not saved['sent'] and saved['status'] in {'draft', 'ready_for_review', 'failed'}:
        return receipt(saved, None, state='no_saved_attempt')
    if not isinstance(journal, dict):
        raise RuntimeError('The saved signing attempt could not be confirmed.')
    try:
        fingerprint = _fingerprint(journal.get('fingerprint'))
    except ValueError:
        raise RuntimeError('The saved signing attempt could not be confirmed.') from None
    doc_id = tracked(raw, fingerprint)
    state = saved['status'] if saved['status'] in {'sent', 'signed', 'void'} else 'draft' if doc_id else 'creation_unconfirmed'
    if state in {'sent', 'signed', 'void'} and not doc_id:
        raise RuntimeError('The saved signing attempt could not be confirmed.')
    if state in {'sent', 'signed'} and not saved['sent']:
        raise RuntimeError('The saved delivery receipt could not be confirmed.')
    return receipt(saved, fingerprint, state=state, document_id=doc_id, recovered=bool(doc_id),
                   selection=source_selection(raw) if state == 'draft' else None)


async def send(user, data, *, read_rows, prepare, signing_context, signing_available, send_package):
    packages.owner(user); data = deepcopy(data)
    package_id, fingerprint = context(data, 'send_native_document_package',
        {'expectedVersion', 'agreementIds', 'disclosureIds', 'confirmedRecipients', 'viewedDocuments', 'confirmed'})
    if data['confirmed'] is not True:
        raise ValueError('Confirm the reviewed documents and signers before sending.')
    request = {'action': 'review_native_document_package', 'nativePackageReviewVersion': 1,
               **{key: data[key] for key in ('packageId', 'expectedVersion', 'agreementIds', 'disclosureIds')}}
    current = await review.review(user, request, read_rows=read_rows, prepare=prepare,
        signing_context=signing_context, signing_available=signing_available)
    if not current['combinedSigningAvailable']:
        raise PermissionError('Signature sending is unavailable. The package remains saved.')
    viewed = data['viewedDocuments']
    if (not isinstance(viewed, list) or any(type(index) is not int for index in viewed)
            or sorted(viewed) != list(range(len(current['documents'])))):
        raise ValueError('Open every package PDF before sending.')
    recipients = data['confirmedRecipients']
    if (not isinstance(recipients, list) or any(not isinstance(row, dict) or set(row) != {'id', 'name', 'email'} for row in recipients)
            or recipients != current['recipients'] or fingerprint != current['packageFingerprint']):
        raise PermissionError('The package or its signers changed. Review it again before sending.')
    # The same shared delivery path re-renders, verifies this fingerprint and
    # atomically claims the package version/source versions before provider I/O.
    result = await send_package(user, package_id, current['agreementIds'], fingerprint,
        disclosure_ids=current['disclosureIds'], _expected_version=data['expectedVersion'])
    return await confirm(user, current, result, read_rows=read_rows)


async def confirm(user, current, result, *, read_rows, expected_document_id=None):
    package_id = current['packageId']; fingerprint = current['packageFingerprint']
    recipients = current['recipients']
    raw, saved = await owned(user, package_id, read_rows)
    doc_id = tracked(raw, fingerprint)
    if (not isinstance(result, dict) or result.get('packageId') != package_id or not isinstance(result.get('status'), str)
            or result.get('status') not in {'sent', 'signed', 'void'}
            or type(result.get('recipientCount')) is not int or result.get('recipientCount') != len(recipients) or type(result.get('testMode')) is not bool
            or type(result.get('recovered')) is not bool or not doc_id
            or expected_document_id is not None and (doc_id != expected_document_id or result.get('recovered') is not True)
            or saved['status'] not in ({'sent', 'signed', 'void'} if result.get('status') == 'sent' else {result.get('status')})
            or saved['version'] <= current['expectedVersion']
            or any(saved[key] != current['package'][key] for key in ('requestId', 'transaction', 'documents', 'clientInfo'))
            or saved['status'] in {'sent', 'signed'} and not saved['sent']):
        raise RuntimeError('The delivery receipt could not be confirmed. Check the same saved attempt.')
    return receipt(saved, fingerprint, state=saved['status'], document_id=doc_id,
                   test_mode=result['testMode'], recovered=result['recovered'], created=not result['recovered'], source='send')


async def check(user, data, *, read_rows, inspect, reconcile):
    packages.owner(user); data = deepcopy(data)
    package_id, fingerprint = context(data, 'check_native_document_package_delivery', set())
    raw, saved = await owned(user, package_id, read_rows)
    if (raw.get('signwell_delivery_journal') is None and not saved['deliveryTracked'] and not saved['sent']
            and saved['status'] in {'draft', 'ready_for_review', 'failed'}):
        # An absence of a durable attempt is not proof of delivery or permission
        # to repeat POST. The caller must refresh/review before explicit Send.
        return receipt(saved, fingerprint, state='no_saved_attempt')
    doc_id = tracked(raw, fingerprint)
    if not doc_id:
        return receipt(saved, fingerprint, state='creation_unconfirmed')
    document = await inspect(doc_id)
    if not isinstance(document, dict) or (document.get('id') or document.get('document_id')) != doc_id:
        raise RuntimeError('The provider did not confirm this exact saved document.')
    delivery.verify_document_identity(document, doc_id, fingerprint)
    state = delivery.document_state(document)
    if saved['status'] in {'signed', 'void'} and state != saved['status'] or saved['status'] == 'sent' and state == 'draft':
        raise RuntimeError('The provider and saved status differ. Check again; no invitation was requested.')
    if state != 'draft':
        try:
            await reconcile(user, raw, doc_id, state, str(document.get('status') or document.get('document_status') or state))
        except Exception:
            # Read back a lost status-save reply once; never retry any write.
            pass
    latest, confirmed = await owned(user, package_id, read_rows)
    if tracked(latest, fingerprint) != doc_id:
        raise PermissionError('The saved attempt changed during its status check.')
    if state == 'draft':
        if latest != raw:
            raise RuntimeError('The saved attempt changed during its status check.')
        return receipt(confirmed, fingerprint, state='draft', document_id=doc_id, recovered=True, source='provider', selection=source_selection(latest))
    if (confirmed['status'] not in ({'sent', 'signed', 'void'} if state == 'sent' else {state})
            or confirmed['status'] in {'sent', 'signed'} and not confirmed['sent']):
        raise RuntimeError('The latest delivery status could not be saved. Check this same attempt again.')
    return receipt(confirmed, fingerprint, state=confirmed['status'], document_id=doc_id, recovered=True, source='provider')
