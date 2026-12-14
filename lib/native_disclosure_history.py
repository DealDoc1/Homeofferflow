"""Owned bounded disclosure summaries. Cursor uses creation time, never answers."""
import base64
from datetime import datetime
import json
import re
from urllib.parse import quote
from lib.standalone_draft_request import request_id

LIMIT = 25
SELECT = 'id,agent_user_id,property_address,seller_names,status,created_at,updated_at'
STATES = {'draft', 'ready_for_review', 'sent', 'signed', 'void'}
STAMP = re.compile(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})', re.ASCII)


def stamp(value):
    if not isinstance(value, str) or not STAMP.fullmatch(value):
        raise ValueError('Invalid saved timestamp.')
    return datetime.fromisoformat(value.replace('Z', '+00:00'))


def cursor(owner, row):
    raw = json.dumps({'v': 1, 'owner': owner, 'created': row['createdAt'], 'id': row['id']}, separators=(',', ':')).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip('=')


def decode(value, owner):
    if value is None:
        return None
    try:
        if not isinstance(value, str) or not 1 <= len(value) <= 512 or not re.fullmatch(r'[A-Za-z0-9_-]+', value):
            raise ValueError()
        raw = json.loads(base64.b64decode(value + '='*((-len(value)) % 4), altchars=b'-_', validate=True))
        if (not isinstance(raw, dict) or set(raw) != {'v', 'owner', 'created', 'id'} or type(raw['v']) is not int
                or raw['v'] != 1 or raw['owner'] != owner or request_id(raw['id']) != raw['id']):
            raise ValueError()
        stamp(raw['created'])
        return raw
    except (ValueError, TypeError, KeyError, UnicodeError):
        raise ValueError('Refresh the saved disclosure list.') from None


def summary(user, row):
    try:
        if not isinstance(row, dict) or row['agent_user_id'] != user['id'] or request_id(row['id']) != row['id']:
            raise ValueError()
        names = row['seller_names']; address = row['property_address']
        if (not isinstance(address, str) or not address.strip() or len(address) > 400
                or not isinstance(names, list) or not 1 <= len(names) <= 2
                or any(not isinstance(name, str) or not name.strip() or len(name) > 180 for name in names)
                or row['status'] not in STATES):
            raise ValueError()
        stamp(row['created_at']); stamp(row['updated_at'])
        return {'id': row['id'], 'userId': user['id'], 'propertyAddress': address, 'sellerNames': list(names),
                'status': row['status'], 'createdAt': row['created_at'], 'version': row['updated_at']}
    except (KeyError, ValueError, TypeError, AttributeError):
        raise RuntimeError('The saved disclosure list could not be confirmed.') from None


async def listing(user, data, *, read_rows):
    if (not isinstance(data, dict) or set(data) != {'action', 'nativeDisclosureHistoryVersion', 'cursor'}
            or data['action'] != 'list_native_disclosure_drafts' or type(data['nativeDisclosureHistoryVersion']) is not int
            or data['nativeDisclosureHistoryVersion'] != 1):
        raise ValueError('Use the current saved disclosure list.')
    owner = request_id(user['id']); after = decode(data['cursor'], owner)
    query = 'hof_seller_disclosure_drafts?agent_user_id=eq.' + owner + '&select=' + SELECT + '&order=created_at.desc,id.desc&limit=26'
    if after:
        clause = '(created_at.lt.' + after['created'] + ',and(created_at.eq.' + after['created'] + ',id.lt.' + after['id'] + '))'
        query += '&or=' + quote(clause, safe='(),.')
    rows = await read_rows(query)
    if not isinstance(rows, list) or len(rows) > LIMIT + 1:
        raise RuntimeError('The saved disclosure list could not be confirmed.')
    items = [summary(user, row) for row in rows]
    previous = (stamp(after['created']), after['id']) if after else None
    seen = set()
    for item in items:
        position = (stamp(item['createdAt']), item['id'])
        if item['id'] in seen or previous is not None and position >= previous:
            raise RuntimeError('The saved disclosure order could not be confirmed.')
        seen.add(item['id']); previous = position
    page = items[:LIMIT]
    return {'nativeDisclosureHistoryVersion': 1, 'items': page,
            'nextCursor': cursor(owner, page[-1]) if len(items) > LIMIT else None}
