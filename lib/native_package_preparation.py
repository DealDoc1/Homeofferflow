"""Read-only native package preparation and selected-source compatibility.

No render, reservation, provider, database write or automatic source selection.
Reuse the web inventory/compatibility services and pin their package snapshot.
"""
from copy import deepcopy

from lib import native_document_packages as packages
from lib import custom_document_package as shared


def context(data, action, extra=()):
    packages.request(data, action, {'packageId', 'expectedVersion', *extra})
    package_id = packages.identifier(data['packageId'])
    version = data['expectedVersion']
    if type(version) is not int or not 1 <= version <= 2147483647:
        raise ValueError('Refresh the saved package before preparing documents.')
    return package_id, version


async def owned(user, package_id, version, read_rows):
    package = await packages.read(user, read_rows=read_rows, package_id=package_id)
    if package is None or package['version'] != version:
        raise PermissionError('The package changed. Refresh it before continuing.')
    return package


def preparable(package):
    return (package['status'] in {'draft', 'ready_for_review', 'failed'} and not package['sent']
            and not package['deliveryTracked'] and not package['deliveryReserved'])


async def unchanged(user, package, read_rows):
    latest = await owned(user, package['id'], package['version'], read_rows)
    if latest != package:
        raise PermissionError('The package changed. Refresh it before continuing.')


def candidate(row, package):
    """Use actual server-reported contents, not the primary form code alone."""
    if not isinstance(row, dict):
        raise RuntimeError('Saved forms could not be confirmed.')
    try:
        identity = packages.identifier(row.get('id'))
    except ValueError:
        raise RuntimeError('Saved forms could not be confirmed.') from None
    source = row.get('sourceKind', 'agreement')
    codes = row.get('documentCodes')
    if (source not in {'agreement', 'seller_disclosure'} or source == 'seller_disclosure' and row.get('formCode') != 'TREC-55-1' or not isinstance(codes, list)
            or not 1 <= len(codes) <= 20 or any(not isinstance(code, str) for code in codes)
            or len(set(codes)) != len(codes) or row.get('formCode') not in codes
            or row.get('status') not in {'draft', 'failed'}
            or row.get('signingAvailability') not in {'available', 'this_package', 'other_request'}):
        raise RuntimeError('Saved forms could not be confirmed.')
    names = row.get('clientNames')
    if row.get('formCode') in {'TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914'}:
        roles = row.get('partyNames')
        if (not isinstance(roles,dict) or set(roles)!={'buyer','seller'} or package['transaction'] not in roles
                or any(not isinstance(roles[key],list) or not 1<=len(roles[key])<=2
                       or any(not isinstance(name,str) or not name.strip() for name in roles[key]) for key in roles)
                or roles['buyer']+roles['seller']!=names):
            return None
        names = roles[package['transaction']]
    # The existing final compatibility service requires these exact clients.
    # Inventory is only a picker hint, never authority to send a saved source.
    if names != [party['name'] for party in package['clientInfo']['parties']] or set(codes) - set(package['documents']):
        return None
    stamp = packages._date(row.get('updatedAt'))
    result = {'id': identity, 'sourceKind': source, 'formCode': row['formCode'], 'documentCodes': list(codes),
              'clientNames': list(names), 'status': row['status'], 'updatedAt': stamp,
              'signingAvailability': row['signingAvailability']}
    if source == 'seller_disclosure':
        address = row.get('propertyAddress') or ''
        if not isinstance(address, str) or len(address) > 400:
            raise RuntimeError('Saved forms could not be confirmed.')
        result['propertyAddress'] = address
    return result


async def describe(user, data, *, read_rows, list_prepared):
    data = deepcopy(data)
    package_id, version = context(data, 'get_native_document_package_preparation')
    package = await owned(user, package_id, version, read_rows)
    catalog = shared.public_catalog()
    by_code = {row['code']: row for row in catalog['documents']}
    try:
        shared.validate_selection(package['documents'], package['transaction'])
        selection_valid = True
    except ValueError:
        selection_valid = False
    # Historical documents remain visible, including a code since removed from
    # the catalog. Current eligibility is not inferred from historical status.
    documents = [deepcopy(by_code.get(code, {'code': code, 'name': code})) for code in package['documents']]
    available = preparable(package) and selection_valid
    candidates = []
    if available:
        rows = await list_prepared(user, package_id=package_id, include_disclosures='TREC-55-1' in package['documents'])
        if not isinstance(rows, list) or len(rows) > 200:
            raise RuntimeError('Saved forms could not be confirmed.')
        identities = set()
        for row in rows:
            result = candidate(row, package)
            if result is None:
                continue
            identity = result['sourceKind'], result['id']
            if identity in identities:
                raise RuntimeError('Saved forms could not be confirmed.')
            identities.add(identity)
            candidates.append(result)
    await unchanged(user, package, read_rows)
    return {**packages.capabilities(), 'nativePackagePreparationVersion': 1, 'packageId': package_id,
            'package': package, 'documents': [{'code': row['code'], 'name': row['name']} for row in documents],
            'selectionValid': selection_valid, 'canPrepare': available, 'candidates': candidates}


def source_ids(values, *, maximum):
    if not isinstance(values, list) or len(values) > maximum:
        raise ValueError('Choose up to eight saved documents and one seller disclosure.')
    result = [packages.identifier(value) for value in values]
    if len(set(result)) != len(result):
        raise ValueError('Choose each saved document only once.')
    return result


async def validate(user, data, *, read_rows, validate_prepared):
    data = deepcopy(data)
    package_id, version = context(data, 'validate_native_document_package_preparation', {'agreementIds', 'disclosureIds'})
    ids = source_ids(data['agreementIds'], maximum=8)
    disclosures = source_ids(data['disclosureIds'], maximum=1)
    if not 1 <= len(ids) + len(disclosures) <= 8:
        raise ValueError('Choose one prepared form for every selected document.')
    package = await owned(user, package_id, version, read_rows)
    if not preparable(package):
        raise PermissionError('This package has a signing record. Refresh its progress.')
    shared.validate_selection(package['documents'], package['transaction'])
    result = await validate_prepared(user, package_id, ids, disclosure_ids=disclosures)
    if (not isinstance(result, dict) or result.get('packageId') != package_id or result.get('compatible') is not True
            or result.get('sent') is not False or type(result.get('combinedSigningAvailable')) is not bool):
        raise RuntimeError('The selected forms could not be confirmed.')
    await unchanged(user, package, read_rows)
    return {**packages.capabilities(), 'nativePackagePreparationVersion': 1, 'packageId': package_id,
            'expectedVersion': version, 'agreementIds': ids, 'disclosureIds': disclosures,
            'compatible': True, 'combinedSigningAvailable': result['combinedSigningAvailable'], 'sent': False}
