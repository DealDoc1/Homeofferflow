"""Initial native seller review invitations using the existing web sender.

No follow-up/retry authority: an existing current review stays a read-only task.
The device reserves one attempt before sending and never repeats a lost result.
"""
from datetime import datetime
from lib import native_disclosure_review as progress
from lib.seller_review_access import normalize_email
from lib.standalone_draft_request import request_id


async def send(user, data, *, read_rows, send_links):
    if (not isinstance(data, dict) or set(data) != {
            'action','nativeDisclosureInvitationVersion','draftId','expectedVersion','sellerEmails'}
            or data['action'] != 'send_native_disclosure_review_requests'
            or type(data['nativeDisclosureInvitationVersion']) is not int
            or data['nativeDisclosureInvitationVersion'] != 1):
        raise ValueError('Review the saved disclosure and recipients again.')
    owner, reference = request_id(user['id']), request_id(data['draftId'])
    stamp = data['expectedVersion']
    if not isinstance(stamp,str) or not 1 <= len(stamp) <= 128:
        raise ValueError('Reopen the saved disclosure.')
    try:
        if datetime.fromisoformat(stamp.replace('Z','+00:00')).tzinfo is None: raise ValueError()
    except ValueError:
        raise ValueError('Reopen the saved disclosure.') from None
    emails = data['sellerEmails']
    if not isinstance(emails,list) or not 1 <= len(emails) <= 2:
        raise ValueError('Provide one email address for each seller.')
    emails = [normalize_email(value) for value in emails]
    if len(set(emails)) != len(emails):
        raise ValueError('Each seller must use a different email address.')
    async def editable_rows(query):
        rows = await read_rows(query)
        if query.startswith('hof_seller_disclosure_drafts?'):
            if not isinstance(rows,list) or len(rows)!=1:
                raise PermissionError('Reopen the saved disclosure.')
            projected = progress.drafts.project(user, rows[0], reference)
            if projected['status'] != 'draft' or not projected['editable']:
                raise PermissionError('This disclosure is read-only.')
        return rows
    checked = await progress.read(user, {'action':'get_native_disclosure_review_progress',
        'nativeDisclosureReviewVersion':1,'draftId':reference,'expectedVersion':stamp}, read_rows=editable_rows)
    if (len(checked['sellers']) != len(emails)
            or any(row['state'] not in {'not_requested','expired','needs_new_review'} for row in checked['sellers'])):
        raise PermissionError('A current seller review already exists. Check its progress before a follow-up.')
    result = await send_links(user, {'draftId':reference, 'expectedUpdatedAt':stamp,
        'questionnaireEnabled':False, 'sellerReviews':[
        {'sellerIndex':row['index'],'sellerName':row['name'],'sellerEmail':email}
        for row,email in zip(checked['sellers'],emails)]})
    links = result.get('links') if isinstance(result,dict) else None
    if (not isinstance(links,list) or len(links)!=len(emails)
            or [row.get('sellerIndex') for row in links] != list(range(1,len(emails)+1))):
        raise RuntimeError('The review request outcome could not be confirmed. Check progress before any follow-up.')
    for row in links:
        request_id(row.get('id'))
    # Delivery may already have happened if answers change during the email
    # request. Never claim those invitations cover the now-current answers.
    await progress.read(user, {'action':'get_native_disclosure_review_progress',
        'nativeDisclosureReviewVersion':1,'draftId':reference,'expectedVersion':stamp}, read_rows=editable_rows)
    return {'nativeDisclosureInvitationVersion':1,'draftId':reference,'userId':owner,
            'expectedVersion':stamp,'recipientCount':len(emails),'deliveryAccepted':True}
