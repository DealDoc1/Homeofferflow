"""Versioned native package creation/recovery; no document or provider action."""
from copy import deepcopy
from datetime import datetime
import re
import uuid

from lib import custom_document_package as shared

VERSION = 1
STATUSES = {'draft', 'ready_for_review', 'sent', 'signed', 'void', 'failed'}
SELECT = ('id,agent_user_id,client_request_id,transaction_type,document_codes,client_info,'
          'version,status,signwell_status,created_at,updated_at,sent_at,signwell_document_id,signwell_delivery_journal')


def identifier(value):
    if not isinstance(value, str):
        raise ValueError('Choose a valid package reference.')
    try:
        parsed = uuid.UUID(value)
    except (ValueError, AttributeError):
        raise ValueError('Choose a valid package reference.') from None
    if parsed.int == 0 or str(parsed) != value.lower():
        raise ValueError('Choose a valid package reference.')
    return str(parsed)


def owner(user):
    try:
        return identifier(user['id'])
    except (KeyError, TypeError, ValueError):
        raise PermissionError('Sign in again to open your packages.') from None


def capabilities():
    return {'nativePackageDraftVersion': VERSION, 'createRequestRecovery': True,
            'clientDetailsVersion': 1, 'nativePackageUpdateVersion': 1, 'nativePackagePreparationVersion': 1}


def request(data, action, fields):
    if (not isinstance(data, dict) or set(data) != {'action', 'nativePackageDraftVersion', *fields}
            or data['action'] != action or type(data['nativePackageDraftVersion']) is not int
            or data['nativePackageDraftVersion'] != VERSION):
        raise ValueError('Use the current package workflow and provide only the requested details.')


def creation(data):
    request(data, 'create_native_document_package_draft', {'requestId', 'transaction', 'documents', 'nativeClientInfo'})
    reference = identifier(data['requestId'])
    normalized = shared.validate_draft(data['transaction'], data['documents'], data['nativeClientInfo'])
    return reference, normalized


def _date(value):
    if not isinstance(value, str) or len(value) > 100:
        raise RuntimeError('The saved package could not be confirmed.')
    try:
        if datetime.fromisoformat(value.replace('Z', '+00:00')).tzinfo is None:
            raise ValueError()
    except ValueError:
        raise RuntimeError('The saved package could not be confirmed.') from None
    return value


def project(row, user_id, *, request_id=None, package_id=None):
    """Verify row ownership/association, then discard internal/provider data."""
    failure = 'The saved package could not be confirmed.'
    try:
        if not isinstance(row, dict) or identifier(row['agent_user_id']) != user_id:
            raise ValueError()
        saved_id = identifier(row['id'])
        saved_request = identifier(row['client_request_id']) if row.get('client_request_id') is not None else None
        if request_id is not None and saved_request != request_id or package_id is not None and saved_id != package_id:
            raise ValueError()
        transaction = row['transaction_type']
        codes, info = row['document_codes'], row['client_info']
        # Do not re-run current catalog eligibility on a historical read. The
        # server revalidates current rules/source proofs before later writes.
        if (transaction not in {'buyer', 'seller', 'tenant', 'landlord'} or not isinstance(codes, list)
                or not 1 <= len(codes) <= 20 or any(not isinstance(code, str) or not re.fullmatch(r'(?:IABS|(?:TXR|TREC)-[A-Z0-9-]{1,24})', code) for code in codes)
                or len(set(codes)) != len(codes) or not isinstance(info, dict)):
            raise ValueError()
        parties = info['parties']
        if not isinstance(parties, list) or not 1 <= len(parties) <= 2:
            raise ValueError()
        clean = []
        for party in parties:
            if (not isinstance(party, dict) or party.get('role') != transaction
                    or not isinstance(party.get('name'), str) or not 1 <= len(party['name']) <= 180
                    or not isinstance(party.get('email'), str) or not 1 <= len(party['email']) <= 254):
                raise ValueError()
            clean.append({key: party[key] for key in ('name', 'email', 'role')})
        address = info.get('propertyAddress', '')
        if not isinstance(address, str) or len(address) > 400:
            raise ValueError()
        client_info = {'parties': clean, 'propertyAddress': address}
        if 'IABS' in codes:
            iabs = info['profileDocuments']['IABS']
            client_info['profileDocuments'] = {'IABS': {'id': identifier(iabs['id']), 'updatedAt': _date(iabs['updatedAt'])}}
        if type(row['version']) is not int or row['version'] < 1 or row['status'] not in STATUSES:
            raise ValueError()
        tracked = row.get('signwell_document_id')
        if tracked is not None and (not isinstance(tracked, str) or len(tracked) > 180):
            raise ValueError()
        journal = row.get('signwell_delivery_journal')
        if journal is not None and not isinstance(journal, dict):
            raise ValueError()
        if row.get('sent_at') is not None:
            _date(row['sent_at'])
        return {'id': saved_id, 'ownerUserId': user_id, 'requestId': saved_request,
                'transaction': transaction, 'documents': list(codes), 'clientInfo': client_info,
                'version': row['version'], 'status': row['status'],
                'createdAt': _date(row['created_at']), 'updatedAt': _date(row['updated_at']),
                'saved': True, 'sent': row.get('sent_at') is not None, 'deliveryTracked': bool(tracked),
                'deliveryReserved': journal is not None}
    except (KeyError, TypeError, ValueError, AttributeError, RuntimeError):
        raise RuntimeError(failure) from None


def same_creation(draft, normalized):
    info = draft['clientInfo']
    # The original server-owned IABS snapshot is preserved on create recovery,
    # even if Profile changed. Later packet preparation revalidates that proof.
    return (draft['transaction'] == normalized['selection']['transaction']
            and draft['documents'] == normalized['selection']['documents']
            and {key: info[key] for key in ('parties', 'propertyAddress')} == normalized['clientInfo'])


async def read(user, *, read_rows, request_id=None, package_id=None):
    user_id = owner(user)
    if (request_id is None) == (package_id is None):
        raise ValueError('Choose one package reference.')
    request_id = identifier(request_id) if request_id is not None else None
    package_id = identifier(package_id) if package_id is not None else None
    field, value = ('client_request_id', request_id) if request_id is not None else ('id', package_id)
    try:
        rows = await read_rows('hof_custom_document_packages?agent_user_id=eq.' + user_id
                               + '&' + field + '=eq.' + value + '&select=' + SELECT + '&limit=2')
    except Exception:
        # Adapter/JSON failures are ambiguous reads, never input-validation
        # errors that could tell a client to discard an uncertain save key.
        raise RuntimeError('The saved package could not be confirmed.') from None
    if not isinstance(rows, list) or len(rows) > 1:
        raise RuntimeError('The saved package could not be confirmed.')
    return project(rows[0], user_id, request_id=request_id, package_id=package_id) if rows else None


async def create(user, data, *, read_rows, save):
    owner(user)
    data = deepcopy(data)
    reference, normalized = creation(data)
    existing = await read(user, read_rows=read_rows, request_id=reference)
    if existing is None:
        try:
            await save(user, {'transaction': data['transaction'], 'documents': data['documents'],
                              'clientInfo': data['nativeClientInfo'], 'clientRequestId': reference})
        except Exception:
            # Ambiguous acceptance is reconciled only by an owned read. Never
            # create a replacement or trust a bare successful write response.
            pass
        existing = await read(user, read_rows=read_rows, request_id=reference)
    if existing is None:
        raise RuntimeError('The package save is unconfirmed. Check this same reference before trying again.')
    if not same_creation(existing, normalized):
        raise PermissionError('This save reference already belongs to a different package. Open the saved package before continuing.')
    return {**capabilities(), 'requestId': reference, 'package': existing}


async def update(user, data, *, read_rows, save):
    """Correct client details on an existing owned draft, never create or send.

    The shared save performs an atomic owner/version/delivery-state comparison.
    A lost response is reconciled by one owned read, never a second mutation.
    A deliberate retry with the same version can recover an accepted update.
    """
    owner(user)
    data = deepcopy(data)
    request(data, 'update_native_document_package_draft', {'packageId', 'expectedVersion', 'nativeClientInfo'})
    package_id = identifier(data['packageId'])
    version = data['expectedVersion']
    if type(version) is not int or not 1 <= version < 2147483647:
        raise ValueError('Reload this package before editing its client details.')
    current = await read(user, read_rows=read_rows, package_id=package_id)
    if current is None:
        raise PermissionError('That package is unavailable.')
    normalized = shared.validate_draft(current['transaction'], current['documents'], data['nativeClientInfo'])
    # Recovery is read-only even if signing started after the accepted update.
    if current['version'] == version + 1 and same_creation(current, normalized):
        return {**capabilities(), 'packageId': package_id, 'package': current}
    if (current['version'] != version or current['status'] != 'draft'
            or current['sent'] or current['deliveryTracked'] or current['deliveryReserved']):
        raise PermissionError('This package changed or has a signing record. Reload it before continuing.')
    try:
        await save(user, {'packageId': package_id, 'version': version,
                          'transaction': current['transaction'], 'documents': current['documents'],
                          'clientInfo': data['nativeClientInfo']})
    except Exception:
        # Includes parse failures after successful acceptance. No bare write
        # reply is sufficient; ownership and actual persisted content win.
        pass
    saved = await read(user, read_rows=read_rows, package_id=package_id)
    if saved is not None and saved['version'] == version + 1 and same_creation(saved, normalized):
        return {**capabilities(), 'packageId': package_id, 'package': saved}
    if saved is not None and saved['version'] != version:
        raise PermissionError('This package changed. Reload it before continuing.')
    raise RuntimeError('The change could not be confirmed. Reload this same package before editing again.')
