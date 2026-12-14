"""Owned, bounded package history; no rendering, provider or mutation adapters."""
from datetime import datetime, timezone
from urllib.parse import quote

from lib import native_document_packages as packages

VERSION = 1
PAGE_SIZE = 10


def instant(value):
    packages._date(value)
    return datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(timezone.utc).isoformat(timespec='microseconds').replace('+00:00', 'Z')


def cursor(value):
    if value is None:
        return None
    if not isinstance(value, dict) or set(value) != {'updatedAt', 'id'}:
        raise ValueError('Refresh your saved packages.')
    try:
        return {'updatedAt': instant(value['updatedAt']), 'id': packages.identifier(value['id'])}
    except (ValueError, TypeError, RuntimeError):
        raise ValueError('Refresh your saved packages.') from None


def key(value):
    return value['updatedAt'], value['id']


def summary(row, user_id):
    saved = packages.project(row, user_id)
    return {name: saved[name] for name in ('id', 'ownerUserId', 'transaction', 'documents', 'version', 'status', 'sent', 'deliveryTracked', 'deliveryReserved')} | {
        'clientNames': [party['name'] for party in saved['clientInfo']['parties']],
        'propertyAddress': saved['clientInfo']['propertyAddress'], 'updatedAt': instant(saved['updatedAt'])}


async def read(user, data, *, read_rows):
    user_id = packages.owner(user)
    if (not isinstance(data, dict) or set(data) != {'action', 'nativePackageHistoryVersion', 'cursor'}
            or data['action'] != 'list_native_document_packages'
            or type(data['nativePackageHistoryVersion']) is not int or data['nativePackageHistoryVersion'] != VERSION):
        raise ValueError('Use the current saved-package workflow.')
    before = cursor(data['cursor'])
    query = ('hof_custom_document_packages?agent_user_id=eq.' + user_id + '&select=' + packages.SELECT
             + '&order=updated_at.desc,id.desc&limit=' + str(PAGE_SIZE + 1))
    if before:
        stamp = quote(before['updatedAt'], safe='')
        query += '&or=(updated_at.lt.' + stamp + ',and(updated_at.eq.' + stamp + ',id.lt.' + before['id'] + '))'
    try:
        rows = await read_rows(query)
        if not isinstance(rows, list) or len(rows) > PAGE_SIZE + 1:
            raise RuntimeError()
        clean = [summary(row, user_id) for row in rows]
        if (len({row['id'] for row in clean}) != len(clean)
                or any(key(left) <= key(right) for left, right in zip(clean, clean[1:]))
                or before and any(key(row) >= key(before) for row in clean)):
            raise RuntimeError()
    except Exception:
        # A failed/partial/malformed owned read is never an empty history.
        raise RuntimeError('Saved packages could not be confirmed. Refresh to try again.') from None
    has_more = len(clean) > PAGE_SIZE
    clean = clean[:PAGE_SIZE]
    return {'nativePackageDraftVersion': packages.VERSION, 'nativePackageHistoryVersion': VERSION,
            'ownerUserId': user_id, 'packages': clean, 'pageSize': PAGE_SIZE, 'hasMore': has_more,
            'nextCursor': {name: clean[-1][name] for name in ('updatedAt', 'id')} if has_more else None}
