"""Versioned selection identity; source authority remains in the server adapter."""
import uuid


def source_id(value):
    try:
        result = uuid.UUID(value) if isinstance(value, str) and len(value) == 36 else None
    except (ValueError, AttributeError):
        result = None
    if result is None or not result.int:
        raise ValueError('Choose an available document from the HomeOfferFlow library.')
    return str(result)


def selection(value):
    keys = {'version', 'includeAgentIabs', 'informationNotice'}
    if (not isinstance(value, dict) or not keys <= set(value) or set(value) - keys - {'expectedIabs'}
            or type(value['version']) is not int or value['version'] != 1
            or type(value['includeAgentIabs']) is not bool):
        raise ValueError('Review the representation packet document choices.')
    notice = value['informationNotice']
    if notice is not None:
        if (not isinstance(notice, dict)
                or not {'formSourceId', 'consumerRole', 'additionalNotice', 'noticeAcknowledgment'} <= set(notice)
                or set(notice) - {'formSourceId', 'consumerRole', 'additionalNotice', 'noticeAcknowledgment', 'expectedSourceRevision'}
                or not isinstance(notice['consumerRole'], str) or notice['consumerRole'] not in {'buyer', 'tenant'}
                or not isinstance(notice['additionalNotice'], str)
                or len(notice['additionalNotice']) > 1000
                or notice['noticeAcknowledgment'] is not True):
            raise ValueError('Review the General Information notice and choose Buyer or Tenant.')
        notice = {**notice, 'formSourceId': source_id(notice['formSourceId'])}
        if 'expectedSourceRevision' in notice and (not isinstance(notice['expectedSourceRevision'], str)
                or not 1 <= len(notice['expectedSourceRevision']) <= 200):
            raise ValueError('Refresh the General Information notice before selecting it.')
    result = {'version': 1, 'includeAgentIabs': value['includeAgentIabs'], 'informationNotice': notice}
    if 'expectedIabs' in value:
        expected = value['expectedIabs']
        if (not value['includeAgentIabs'] or not isinstance(expected, dict) or set(expected) != {'documentId', 'updatedAt'}
                or not isinstance(expected['updatedAt'], str) or not 1 <= len(expected['updatedAt']) <= 128):
            raise ValueError('Refresh your saved IABS before selecting it.')
        result['expectedIabs'] = {**expected, 'documentId': source_id(expected['documentId'])}
    return result


def stored(value):
    if (not isinstance(value, dict) or type(value.get('version')) is not int or value['version'] != 1
            or type(value.get('include_agent_iabs')) is not bool
            or not isinstance(value.get('documents'), list) or len(value['documents']) > 1):
        raise ValueError('This representation packet must be prepared again.')
    expected = {'version', 'include_agent_iabs', 'documents'}
    if value['include_agent_iabs']:
        expected |= {'iabs_profile_document_id', 'iabs_profile_updated_at'}
        source_id(value.get('iabs_profile_document_id'))
        if not isinstance(value.get('iabs_profile_updated_at'), str) or not 1 <= len(value['iabs_profile_updated_at']) <= 128:
            raise ValueError('Your saved IABS must be selected again.')
    if set(value) != expected:
        raise ValueError('This representation packet must be prepared again.')
    for item in value['documents']:
        keys = {'form_code', 'form_source_id', 'source_revision', 'consumer_role', 'additional_notice',
                'notice_acknowledgment', 'signer_plan', 'signing_map_revision'}
        if not isinstance(item, dict) or set(item) != keys or item['form_code'] != 'TXR-1506':
            raise ValueError('This General Information notice must be selected again.')
        source_id(item['form_source_id'])
        for key in ('source_revision', 'signing_map_revision'):
            if not isinstance(item[key], str) or not 1 <= len(item[key]) <= 200:
                raise ValueError('This General Information source must be selected again.')
        if item['signer_plan'] not in ('consumers_and_associate', 'consumers_and_broker'):
            raise ValueError('This General Information signer plan must be selected again.')
        # Reuse the same public shape checks; the actual notice parser validates
        # the derived signer plan and legal notice answers in the adapter.
        selection({'version': 1, 'includeAgentIabs': False, 'informationNotice': {
            'formSourceId': item['form_source_id'], 'consumerRole': item['consumer_role'],
            'additionalNotice': item['additional_notice'], 'noticeAcknowledgment': item['notice_acknowledgment']}})
    return value
