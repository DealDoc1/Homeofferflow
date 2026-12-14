"""Versioned review/preview/send for the existing disclosure signing plan.

The web renderer, seller-review predicate, signer map and durable delivery
coordinator remain authoritative. This module adds native confirmation binding.
"""
from datetime import datetime
from hashlib import sha256
from io import BytesIO
import json
import re
from pypdf import PdfReader
from lib.seller_disclosure_package import content_fingerprint, document_codes
from lib.standalone_draft_request import request_id

MAX_PDF_BYTES = 20 * 1024 * 1024
ACTIONS = {'review_native_disclosure_signing','preview_native_disclosure_signing','send_native_disclosure_signing'}


def review(user, plan, reference, version, *, _tracked=False):
    draft = plan['draft']
    if (draft.get('id') != reference or draft.get('agent_user_id') != user['id']
            or draft.get('updated_at') != version or draft.get('status') != 'draft'
            or (not _tracked and (draft.get('signwell_document_id')
                or '_hof_signature_delivery' in (draft.get('response_data') or {})))):
        raise PermissionError('Reopen the current disclosure and its existing signing status.')
    pdf = plan['pdf_bytes']
    if not isinstance(pdf,bytes) or not 5 <= len(pdf) <= MAX_PDF_BYTES:
        raise ValueError('The signing PDF could not be reviewed.')
    pages = len(PdfReader(BytesIO(pdf)).pages)
    parties = [('Seller',name) for name in draft['seller_names']] + [('Buyer',name) for name in draft['buyer_names']]
    recipients = [{**{key:item[key] for key in ('id','name','email')},'role':role}
                  for item,(role,_) in zip(plan['recipients'],parties)]
    if (not 1 <= len(parties) <= 4 or len(plan['recipients']) != len(parties)
            or any(item['id'] != str(index) or item['name'] != str(name).strip()
                   for index,(item,(_,name)) in enumerate(zip(recipients,parties),1))):
        raise ValueError('Review the current signer list.')
    packet = {'included':document_codes(draft),'pageCount':pages}
    proof = {'owner':user['id'],'id':reference,'version':version,
             'content':content_fingerprint(draft,plan['render_context'],plan['fields']),
             'recipients':recipients,'packet':packet,'parallel':True}
    fingerprint = sha256(json.dumps(proof,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest()
    return {'nativeDisclosureSigningVersion':1,'draftId':reference,'userId':user['id'],
            'expectedVersion':version,'packetFingerprint':fingerprint,'recipients':recipients,'packet':packet}


async def handle(user,data,*,prepare,deliver):
    action = data.get('action') if isinstance(data,dict) else None
    base = {'action','nativeDisclosureSigningVersion','draftId','expectedVersion','signerEmails'}
    required = base | ({'packetFingerprint'} if action=='preview_native_disclosure_signing' else
                       {'packetFingerprint','confirmedRecipients','confirmed'} if action=='send_native_disclosure_signing' else set())
    if (action not in ACTIONS or set(data)!=required
            or type(data.get('nativeDisclosureSigningVersion')) is not int or data['nativeDisclosureSigningVersion']!=1
            or not isinstance(data['expectedVersion'],str) or not 1<=len(data['expectedVersion'])<=128):
        raise ValueError('Use the current signing review.')
    try:
        if datetime.fromisoformat(data['expectedVersion'].replace('Z','+00:00')).tzinfo is None: raise ValueError()
    except ValueError:
        raise ValueError('Reopen the current saved disclosure.') from None
    reference=request_id(data['draftId']);request_id(user['id'])
    if action!='review_native_disclosure_signing':
        if not isinstance(data['packetFingerprint'],str) or not re.fullmatch('[0-9a-f]{64}',data['packetFingerprint']):
            raise ValueError('Review the current signing PDF.')
    if action=='send_native_disclosure_signing' and data['confirmed'] is not True:
        raise ValueError('Confirm the PDF and recipient list before sending.')
    plan=await prepare(user,reference,data['signerEmails'])
    result=review(user,plan,reference,data['expectedVersion'])
    if action=='review_native_disclosure_signing':return result
    if data['packetFingerprint']!=result['packetFingerprint']:
        raise PermissionError('The packet or contacts changed. Review them again.')
    if action=='preview_native_disclosure_signing':
        return plan['pdf_bytes'],{'X-HomeOfferFlow-Disclosure-Id':reference,
            'X-HomeOfferFlow-Disclosure-Version':result['expectedVersion'],
            'X-HomeOfferFlow-Packet-Fingerprint':result['packetFingerprint']}
    expected=[{key:item[key] for key in ('id','name','email')} for item in result['recipients']]
    if data['confirmedRecipients']!=expected:
        raise PermissionError('The signing contacts changed. Review them again.')
    receipt=await deliver(user,{'draftId':reference,'signerEmails':data['signerEmails']},_prepared_plan=plan)
    if (not isinstance(receipt,dict) or receipt.get('ok') is not True or type(receipt.get('recipientCount')) is not int or receipt.get('recipientCount')!=len(expected)
            or str(receipt.get('status') or '').lower() not in {'sent','shared','viewed','in_progress','signed','completed','complete'}
            or type(receipt.get('testMode')) is not bool):
        raise RuntimeError('The signing request outcome could not be confirmed. Reopen its saved status.')
    document=request_id(receipt.get('documentId'))
    return {'nativeDisclosureSigningVersion':1,'draftId':reference,'userId':user['id'],
            'reviewedVersion':result['expectedVersion'],'packetFingerprint':result['packetFingerprint'],
            'documentId':document,'recipientCount':len(expected),'testMode':receipt['testMode'],'deliveryConfirmed':True}
