"""Compare the service-only contract upload staging's reviewed executable schema."""
import json

CONTRACT='hof-contract-upload-schema-v1'
KEYS={'contract','exists','rls','columns','constraints','indexes','policies','permissions',
      'tableGrants','publicGrants','routine','triggers','snapshotPermissions','bucket','storageObjectsRls','storagePolicy'}


def compare(snapshot,expected):
    if not isinstance(expected,dict) or set(expected)!=KEYS or expected.get('contract')!=CONTRACT or expected.get('exists') is not True:
        raise ValueError('Invalid contract upload schema contract.')
    if not isinstance(snapshot,dict) or snapshot.get('contract')!=CONTRACT:
        raise ValueError('Contract upload schema contract unavailable.')
    return [key for key in sorted(KEYS) if json.dumps(snapshot.get(key),sort_keys=True,allow_nan=False)!=json.dumps(expected[key],sort_keys=True,allow_nan=False)] + (['unexpected_fields'] if set(snapshot)-KEYS else [])
