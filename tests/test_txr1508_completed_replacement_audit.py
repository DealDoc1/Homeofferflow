import copy
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scripts.qa import audit_txr1508_completed as audit

OBSERVED = json.loads((Path(__file__).parent / 'fixtures/txr1508_completed_replacement_geometry.json').read_text())


class CompletedShowingAuditTests(unittest.TestCase):
    def setUp(self):
        self.fields = audit.expected_fields()
        self.marks = [{k: m[k] for k in ('page', 'x0', 'top', 'width', 'height')}
                      for m in OBSERVED['initials']]

    def test_all_three_cases_match_independently_measured_completed_initials(self):
        before = copy.deepcopy(self.marks)
        result = audit.match_marks(self.fields, self.marks)
        self.assertEqual(len(self.fields), 21)
        self.assertEqual(len(result), 12)
        self.assertEqual(self.marks, before)
        self.assertEqual({m['page'] for m in result}, {1, 2, 3, 4})
        self.assertTrue(all(m['top'] + m['height'] < m['printed_rule_top'] for m in result))

    def test_moved_missing_duplicate_and_extra_marks_are_rejected(self):
        moved = copy.deepcopy(self.marks)
        moved[0]['top'] += 1
        for marks in [moved, self.marks[1:], self.marks + [self.marks[0]]]:
            with self.assertRaises(ValueError):
                audit.match_marks(self.fields, marks)

    def test_historical_lower_fields_do_not_pass_the_new_completed_measurements(self):
        old = [{**f, 'y': f['y'] + 10} if f['page'] < 4 else f for f in self.fields]
        with self.assertRaises(ValueError):
            audit.match_marks(old, self.marks)

    def test_changed_field_pin_refuses_reusing_completed_approval(self):
        with patch.object(audit.qa, 'FIELDS_SHA256', '0' * 64):
            with self.assertRaisesRegex(ValueError, 'field map changed'):
                audit.expected_fields()

    def test_printed_rule_clearance_is_required_separately_from_origin_match(self):
        with patch.dict(audit.MAIN_RULES, {'agent': 500}):
            with self.assertRaisesRegex(ValueError, 'cross the printed rule'):
                audit.match_marks(self.fields, self.marks)

    def test_unknown_completed_file_is_refused(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'unreviewed.pdf'
            path.write_bytes(b'not reviewed')
            with self.assertRaisesRegex(ValueError, 'not the reviewed completed'):
                audit.audit(path)

    def test_actual_completed_pdf_when_explicitly_available(self):
        path = os.environ.get('HOF_SHOWING_COMPLETED_PDF')
        if not path:
            self.skipTest('Opt-in private completed QA PDF is not configured.')
        result = audit.audit(path)
        self.assertEqual(len(result['initials']), 12)
        self.assertEqual(len(result['dates']), 9)
        self.assertEqual({d['text'] for d in result['dates']}, {'11/30/2026'})
        self.assertTrue(result['nothing_sent'])
        self.assertFalse(result['customer_map_promoted'])


if __name__ == '__main__':
    unittest.main()
