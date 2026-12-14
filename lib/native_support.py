"""Stable identity and minimal receipt for native support; no provider operations."""
from datetime import datetime
import uuid

VERSION = 1
CONTEXT = 'homeofferflow-native:support'
AGENT = 'HomeOfferFlow native'
ISSUE_LABELS = {
    'bug': 'Bug / something broken',
    'pdf_field': 'PDF field or placement issue',
    'signwell': 'SignWell / signature issue',
    'missing_addendum': 'Missing addendum or form',
    'billing': 'Billing / subscription issue',
    'brokerage_access': 'Brokerage membership / access',
    'crm_data': 'CRM / saved data issue',
    'ai_review': 'AI offer review calibration',
    'suggestion': 'Suggestion / improvement',
    'other': 'Other',
}
KEYS = {'action', 'nativeFeedbackVersion', 'requestId', 'issueType', 'nativeMessage', 'anonymized', 'calibrationScenario'}


def identifier(value):
    if not isinstance(value, str):
        raise ValueError('Choose a valid support request reference.')
    try:
        result = uuid.UUID(value)
    except (ValueError, AttributeError):
        raise ValueError('Choose a valid support request reference.') from None
    if result.int == 0 or str(result) != value.lower():
        raise ValueError('Choose a valid support request reference.')
    return str(result)


def record_id(user_id, request_id):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, 'homeofferflow:native-feedback:v1:' + identifier(user_id) + ':' + identifier(request_id)))


def envelope(request, *, submit=False):
    allowed = KEYS if submit else {'action', 'nativeFeedbackVersion', 'requestId'}
    if set(request) - allowed or type(request.get('nativeFeedbackVersion')) is not int or request['nativeFeedbackVersion'] != VERSION:
        raise ValueError('Update the app before sending this support request.')
    if submit and (not isinstance(request.get('nativeMessage'), str) or not isinstance(request.get('issueType'), str)):
        raise ValueError('Choose a support topic and enter a message.')
    return identifier(request.get('requestId'))


def receipt(row, user_id, request_id):
    expected = record_id(user_id, request_id)
    if (not isinstance(row, dict) or row.get('id') != expected or row.get('user_id') != user_id
            or row.get('page_url') != CONTEXT or row.get('user_agent') != AGENT
            or row.get('issue_type') not in ISSUE_LABELS):
        raise RuntimeError('The support receipt could not be confirmed.')
    message = row.get('message')
    scenario = row.get('calibration_scenario')
    if (not isinstance(message, str) or not message.strip() or len(message) > 4000
            or (row['issue_type'] == 'ai_review' and scenario not in {'AI-CAL-01', 'AI-CAL-02', 'AI-CAL-03', 'AI-CAL-04', 'AI-CAL-05'})
            or (row['issue_type'] != 'ai_review' and scenario is not None)):
        raise RuntimeError('The support receipt could not be confirmed.')
    created = row.get('created_at')
    try:
        date = datetime.fromisoformat(created.replace('Z', '+00:00')) if isinstance(created, str) and len(created) <= 100 else None
    except ValueError:
        date = None
    if date is None or date.tzinfo is None:
        raise RuntimeError('The support receipt could not be confirmed.')
    return {'id': expected, 'userId': user_id, 'issueType': row['issue_type'], 'createdAt': created}


def matches(row, feedback):
    return all(row.get(key) == feedback.get(key) for key in ('issue_type', 'message', 'calibration_scenario', 'page_url', 'user_agent'))
