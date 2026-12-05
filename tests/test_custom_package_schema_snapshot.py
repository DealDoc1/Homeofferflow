"""The package schema audit must report exact capabilities, never assume history."""
from copy import deepcopy
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('package_schema_audit', ROOT / 'scripts/check_custom_package_schema_snapshot.py')
AUDIT = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(AUDIT)
EXPECTED = json.loads(AUDIT.EXPECTED.read_text())


class CustomPackageSchemaSnapshotTests(unittest.TestCase):
    def test_reviewed_contract_and_reordered_json_keys_match(self):
        self.assertEqual(AUDIT.compare(EXPECTED, EXPECTED), [])
        self.assertEqual(AUDIT.compare(dict(reversed(list(EXPECTED.items()))), EXPECTED), [])

    def test_missing_relation_reports_only_its_actionable_capability(self):
        snapshot = {'contract': AUDIT.CONTRACT, 'exists': False}
        self.assertEqual(AUDIT.compare(snapshot, EXPECTED), ['table:hof_custom_document_packages'])

    def test_reviewed_contract_keeps_package_access_server_only(self):
        self.assertTrue(EXPECTED['rls']['enabled'])
        self.assertEqual(EXPECTED['publicGrants'], [])
        self.assertFalse(any(EXPECTED['permissions']['authenticated'].values()))
        self.assertFalse(any(EXPECTED['permissions']['anon'].values()))
        self.assertTrue(all(EXPECTED['permissions']['service_role'].values()))
        self.assertTrue(all(column['grants'] == [] for column in EXPECTED['columns']))
        self.assertEqual(EXPECTED['policies'], [])

    def test_partial_schema_access_and_constraint_drift_are_not_ready(self):
        for key in ('columns', 'constraints', 'indexes', 'policies', 'permissions', 'tableGrants', 'publicGrants', 'rls'):
            with self.subTest(key=key):
                snapshot = deepcopy(EXPECTED)
                snapshot[key] = None
                self.assertEqual(AUDIT.compare(snapshot, EXPECTED), [key])
        snapshot = deepcopy(EXPECTED)
        snapshot['constraints'][0]['definition'] = 'CHECK (true)'
        self.assertEqual(AUDIT.compare(snapshot, EXPECTED), ['constraints'])
        snapshot = deepcopy(EXPECTED)
        snapshot['permissions']['authenticated']['UPDATE'] = 0
        self.assertEqual(AUDIT.compare(snapshot, EXPECTED), ['permissions'])

    def test_invalid_contracts_fail_without_echoing_untrusted_values(self):
        for value in (None, [], {}, {'contract': 'private-untrusted-value', 'exists': True}):
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, 'snapshot contract'):
                AUDIT.compare(value, EXPECTED)
        with self.assertRaisesRegex(ValueError, 'checked-in'):
            AUDIT.compare(EXPECTED, {'contract': AUDIT.CONTRACT, 'exists': True})
        snapshot = {**EXPECTED, 'private-extra-key': 'private-extra-value'}
        self.assertEqual(AUDIT.compare(snapshot, EXPECTED), ['unexpected_fields'])

    def test_cli_supports_actual_sql_export_and_distinguishes_absent_from_invalid(self):
        for snapshot, status, ready in (
            ([{'schema_snapshot': EXPECTED}], 0, True),
            ({'contract': AUDIT.CONTRACT, 'exists': False}, 1, False),
            ({'contract': 'wrong-private-marker'}, 2, None),
        ):
            with self.subTest(status=status), tempfile.TemporaryDirectory() as folder:
                source = Path(folder) / 'catalog-export.json'
                source.write_text(json.dumps(snapshot))
                result = subprocess.run(['python3', '-B', str(ROOT / 'scripts/check_custom_package_schema_snapshot.py'), str(source)],
                                        capture_output=True, text=True, timeout=10)
            self.assertEqual(result.returncode, status, result.stderr)
            self.assertNotIn('wrong-private-marker', result.stdout + result.stderr)
            if ready is not None:
                self.assertIs(json.loads(result.stdout)['ready'], ready)


if __name__ == '__main__':
    unittest.main()
