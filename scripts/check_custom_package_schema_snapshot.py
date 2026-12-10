#!/usr/bin/env python3
"""Compare a read-only catalog export with the isolated-tested package contract.

No network, credentials, DDL or migration-history operations. Exact differences
require review; same-name migrations are never assumed equivalent.
"""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
EXPECTED = ROOT / 'scripts/qa/contracts/custom_document_package.schema.json'
CONTRACT = 'hof-custom-package-schema-v1'
CONTRACT_KEYS = {'contract', 'exists', 'rls', 'columns', 'constraints', 'indexes', 'policies', 'permissions', 'tableGrants', 'publicGrants'}


def compare(snapshot, expected):
    if not isinstance(snapshot, dict) or snapshot.get('contract') != CONTRACT:
        raise ValueError('Invalid custom-package schema snapshot contract.')
    if (not isinstance(expected, dict) or set(expected) != CONTRACT_KEYS
            or expected.get('contract') != CONTRACT or expected.get('exists') is not True):
        raise ValueError('Invalid checked-in custom-package schema contract.')
    if snapshot.get('exists') is not True:
        return ['table:hof_custom_document_packages']
    differences = [key for key in sorted(expected)
                   if json.dumps(snapshot.get(key), sort_keys=True, allow_nan=False)
                   != json.dumps(expected.get(key), sort_keys=True, allow_nan=False)]
    if set(snapshot) - CONTRACT_KEYS:
        differences.append('unexpected_fields')
    return differences


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot', type=Path, help='JSON object or SQL export with schema_snapshot column')
    args = parser.parse_args(argv)
    try:
        snapshot = json.loads(args.snapshot.read_text())
        if isinstance(snapshot, list) and len(snapshot) == 1 and isinstance(snapshot[0], dict):
            snapshot = snapshot[0].get('schema_snapshot')
        differences = compare(snapshot, json.loads(EXPECTED.read_text()))
    except (OSError, ValueError, TypeError) as error:
        print('Schema audit could not verify the snapshot: ' + str(error), file=sys.stderr)
        return 2
    print(json.dumps({'contract': CONTRACT, 'ready': not differences, 'differences': differences}, sort_keys=True))
    return 1 if differences else 0


if __name__ == '__main__':
    raise SystemExit(main())
