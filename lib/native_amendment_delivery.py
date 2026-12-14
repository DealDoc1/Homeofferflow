"""Strict native amendment delivery envelopes; shared coordinator owns effects."""
import re
import uuid

VERSION = 1
ACTIONS = {
    'send': 'send_native_amendment_for_signature',
    'review': 'review_native_amendment_recovery',
    'preview': 'preview_native_amendment_recovery',
    'recover': 'recover_native_amendment_for_signature',
}


def validate(data, mode):
    required = {'action', 'nativeAmendmentDeliveryVersion', 'nativeAmendmentSigningReviewVersion',
                'agreementId', 'expectedAgreementVersion'}
    if mode == 'send':
        required |= {'clientEmails', 'confirmedRecipients', 'confirmedPacketFingerprint', 'confirmed'}
    else:
        required |= {'recoveryProtocolVersion', 'expectedDocumentId'}
        if mode in {'preview', 'recover'}:
            required |= {'expectedRequestFingerprint', 'confirmedPacketFingerprint'}
        if mode == 'recover':
            required |= {'confirmed', 'confirmedRecipients'}
    if (mode not in ACTIONS or not isinstance(data, dict) or set(data) != required
            or data.get('action') != ACTIONS[mode]
            or any(type(data.get(key)) is not int or data[key] != VERSION
                   for key in ('nativeAmendmentDeliveryVersion', 'nativeAmendmentSigningReviewVersion'))
            or mode != 'send' and (type(data['recoveryProtocolVersion']) is not int or data['recoveryProtocolVersion'] != 1)):
        raise ValueError('Review this saved amendment and its signers before continuing.')
    try:
        if not uuid.UUID(data['agreementId']).int:
            raise ValueError()
    except (ValueError, TypeError, AttributeError):
        raise ValueError('Choose the same saved amendment before continuing.') from None
    if (not isinstance(data['expectedAgreementVersion'], str) or not data['expectedAgreementVersion']
            or len(data['expectedAgreementVersion']) > 128):
        raise ValueError('Refresh the current amendment before continuing.')
    if mode != 'send' and (not isinstance(data['expectedDocumentId'], str)
                          or not re.fullmatch(r'[A-Za-z0-9_-]{1,180}', data['expectedDocumentId'])):
        raise ValueError('Keep the existing amendment signing request and check its status.')
    for key in ('confirmedPacketFingerprint', 'expectedRequestFingerprint'):
        if key in data and (not isinstance(data[key], str) or not re.fullmatch(r'[a-f0-9]{64}', data[key])):
            raise ValueError('Review the current amendment PDF before continuing.')
    if mode in {'send', 'recover'}:
        rows = data['confirmedRecipients']
        if (data['confirmed'] is not True or not isinstance(rows, list) or not 2 <= len(rows) <= 4
                or any(not isinstance(row, dict) or set(row) != {'id', 'name', 'email'}
                       or row['id'] != str(index + 1) or not isinstance(row['name'], str)
                       or not row['name'].strip() or len(row['name']) > 180
                       or not isinstance(row['email'], str) or len(row['email']) > 254
                       or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', row['email'])
                       for index, row in enumerate(rows))):
            raise ValueError('Confirm every Buyer and Seller before continuing.')
        if len({row['email'].casefold() for row in rows}) != len(rows):
            raise ValueError('Each Buyer and Seller needs a different signing email.')
        if mode == 'send' and data['clientEmails'] != [row['email'] for row in rows]:
            raise ValueError('The amendment signing contacts changed. Review them again.')
    return data
