"""Owner/version-scoped review progress. Never issues credentials or attests."""
from copy import deepcopy
from datetime import datetime, timezone
from urllib.parse import quote
from lib import native_disclosure_drafts as drafts, seller_review_access as access
from lib.seller_disclosure_explanations import RENDER_REVISION
from lib.standalone_draft_request import request_id

FIELDS = ('draft_id,agent_user_id,brokerage_id,seller_name,seller_index,seller_attested_name,'
          'seller_attested_at,review_content_revision,review_render_revision,revoked_at,'
          'expires_at,viewed_at,verified_at,created_at')


async def read(user, data, *, read_rows, now=None):
    if (not isinstance(data, dict) or set(data) != {'action', 'nativeDisclosureReviewVersion', 'draftId', 'expectedVersion'}
            or data['action'] != 'get_native_disclosure_review_progress'
            or type(data['nativeDisclosureReviewVersion']) is not int or data['nativeDisclosureReviewVersion'] != 1):
        raise ValueError('Use the current saved disclosure.')
    owner, reference = request_id(user['id']), request_id(data['draftId'])
    query = ('hof_seller_disclosure_drafts?id=eq.' + reference + '&agent_user_id=eq.' + owner
             + '&select=' + drafts.SELECT + ',brokerage_id,review_content_revision&limit=2')

    async def load():
        rows = await read_rows(query)
        if not isinstance(rows, list) or len(rows) != 1:
            raise PermissionError('Reopen the saved disclosure.')
        row = deepcopy(rows[0]); projected = drafts.project(user, row, reference)
        if projected['version'] != data['expectedVersion']:
            raise PermissionError('The saved disclosure changed.')
        request_id(row['brokerage_id']); request_id(row['review_content_revision'])
        return row, projected

    before, projected = await load()
    links = await read_rows('hof_seller_disclosure_review_links?draft_id=eq.' + reference
                           + '&agent_user_id=eq.' + owner + '&brokerage_id=eq.' + request_id(before['brokerage_id'])
                           + '&review_content_revision=eq.' + request_id(before['review_content_revision'])
                           + '&select=' + FIELDS + '&order=created_at.desc&limit=101')
    if not isinstance(links, list) or len(links) > 100:
        raise RuntimeError('Review progress is unavailable.')
    for link in links:
        if (not isinstance(link, dict) or link.get('draft_id') != reference or link.get('agent_user_id') != owner
                or link.get('brokerage_id') != before['brokerage_id']
                or link.get('review_content_revision') != before['review_content_revision']
                or type(link.get('seller_index')) is not int or link['seller_index'] not in {1, 2}):
            raise RuntimeError('Review progress is unavailable.')
        for key in ('created_at', 'expires_at', 'revoked_at', 'viewed_at', 'verified_at', 'seller_attested_at'):
            if link.get(key) is not None and access.parse_expiry(link[key]) is None:
                raise RuntimeError('Review progress is unavailable.')
    after, latest = await load()
    if before != after or projected != latest:
        raise PermissionError('The saved disclosure changed.')
    now = now or datetime.now(timezone.utc)
    sellers = []
    for index, name in enumerate(projected['intake']['sellerNames'], 1):
        matching = [link for link in links if link['seller_index'] == index
                    and access.seller_name_matches(link.get('seller_name'), [name])]
        if any(access.seller_review_attested(link, before, RENDER_REVISION, index, name) for link in matching):
            state = 'complete'  # An attested current review stays durable after link expiry.
        else:
            current = [link for link in matching if access.current_review(link, before, RENDER_REVISION)]
            active = [link for link in current if access.is_active(link.get('expires_at'), now=now)]
            state = ('verified' if any(link.get('verified_at') for link in active)
                     else 'viewed' if any(link.get('viewed_at') for link in active)
                     else 'awaiting_review' if active else 'expired' if current
                     else 'needs_new_review' if matching else 'not_requested')
        sellers.append({'index': index, 'name': name, 'state': state})
    return {'nativeDisclosureReviewVersion': 1, 'draftId': reference, 'userId': owner,
            'expectedVersion': projected['version'], 'sellers': sellers,
            'allSellersReviewed': all(row['state'] == 'complete' for row in sellers)}
