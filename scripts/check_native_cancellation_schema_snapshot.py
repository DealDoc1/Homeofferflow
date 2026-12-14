"""Compare the service-only cancellation fence's reviewed executable schema."""
import json

CONTRACT='hof-native-cancellation-schema-v1'
KEYS={'contract','exists','rls','columns','constraints','indexes','policies','permissions',
      'tableGrants','publicGrants','routine','triggers','snapshotPermissions'}


def compare(snapshot,expected):
    if not isinstance(expected,dict) or set(expected)!=KEYS or expected.get('contract')!=CONTRACT or expected.get('exists') is not True:
        raise ValueError('Invalid cancellation schema contract.')
    if not isinstance(snapshot,dict) or snapshot.get('contract')!=CONTRACT:
        raise ValueError('Cancellation schema contract unavailable.')
    return [key for key in sorted(KEYS) if json.dumps(snapshot.get(key),sort_keys=True,allow_nan=False)!=json.dumps(expected[key],sort_keys=True,allow_nan=False)] + (['unexpected_fields'] if set(snapshot)-KEYS else [])
