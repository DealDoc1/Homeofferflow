"""Optional owner-bound creation identity for private standalone drafts."""
import hashlib
import json
import uuid

FINGERPRINT = '_hof_creation_fingerprint_v1'


class DraftRequestConflict(ValueError):
    """The identity already belongs to a different saved agreement."""


def request_id(value):
    if not isinstance(value, str):
        raise ValueError('Reopen the agreement and try saving again.')
    try:
        parsed = uuid.UUID(value)
    except (ValueError, AttributeError):
        raise ValueError('Reopen the agreement and try saving again.') from None
    if not parsed.int or len(value) != 36:
        raise ValueError('Reopen the agreement and try saving again.')
    return str(parsed)


def agreement_id(owner, identity):
    return str(uuid.uuid5(uuid.NAMESPACE_URL,
        'homeofferflow:standalone-draft:v1:'+str(owner)+':'+request_id(identity)))


def bind(record, identity):
    if identity is None:
        return record
    record = dict(record)
    record['agreement_data'] = dict(record['agreement_data'])
    canonical = json.dumps(record, sort_keys=True, separators=(',', ':'), ensure_ascii=False)
    fingerprint = hashlib.sha256(canonical.encode('utf-8')).hexdigest()
    record['id'] = agreement_id(record['agent_user_id'], identity)
    record['agreement_data'][FINGERPRINT] = fingerprint
    return record


def recover(existing, expected):
    # Only a verified owner lookup may supply existing. Defend that boundary too.
    fingerprint = expected.get('agreement_data', {}).get(FINGERPRINT)
    if (not isinstance(fingerprint, str) or len(fingerprint) != 64
            or any(char not in '0123456789abcdef' for char in fingerprint)
            or not isinstance(existing, dict)
            or any(existing.get(key) != expected.get(key) for key in
                   ('id', 'agent_user_id', 'form_code', 'form_source_id', 'source_revision'))
            or not isinstance(existing.get('agreement_data'), dict)
            or existing['agreement_data'].get(FINGERPRINT) != expected['agreement_data'].get(FINGERPRINT)):
        raise DraftRequestConflict('This request already saved a different agreement. Open your saved documents before starting another draft.')
    return existing
