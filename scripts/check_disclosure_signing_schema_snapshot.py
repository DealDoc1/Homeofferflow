"""Compare the service-only signing reservation schema and executable contract."""
import json

CONTRACT = 'hof-disclosure-signing-reservations-v1'
KEYS = {'contract', 'exists', 'rls', 'columns', 'constraints', 'indexes', 'policies',
        'permissions', 'tableGrants', 'publicGrants', 'routines', 'guardTrigger', 'privateSchema'}


def compare(snapshot, expected):
    if not isinstance(snapshot, dict) or snapshot.get('contract') != CONTRACT:
        raise ValueError('Invalid disclosure signing-source schema snapshot contract.')
    if (not isinstance(expected, dict) or set(expected) != KEYS
            or expected.get('contract') != CONTRACT or expected.get('exists') is not True):
        raise ValueError('Invalid checked-in disclosure signing-source schema contract.')
    if snapshot.get('exists') is not True:
        return ['table:hof_disclosure_signing_reservations']
    differences = [key for key in sorted(expected)
                   if json.dumps(snapshot.get(key), sort_keys=True, allow_nan=False)
                   != json.dumps(expected[key], sort_keys=True, allow_nan=False)]
    if set(snapshot) - KEYS:
        differences.append('unexpected_fields')
    return differences
