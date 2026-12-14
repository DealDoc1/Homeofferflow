"""Native canonical question output through the actual shared web validator."""
import json
from pathlib import Path
import subprocess
import unittest
from lib.seller_disclosure_draft import parse_seller_disclosure_draft

ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
WATER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'


class NativeDisclosureInterviewTests(unittest.TestCase):
    def test_every_native_question_both_water_branches_and_unicode_pass_shared_validation(self):
        result = subprocess.run(['node', 'tests/native_disclosure_interview_contract.runtime.mjs'], cwd=ROOT, text=True, capture_output=True, check=True)
        cases = json.loads(result.stdout)
        self.assertEqual(len(cases), 2)
        for case in cases:
            parsed = parse_seller_disclosure_draft({'formCode': 'TREC-55-1', 'disclosureSourceId': SOURCE,
                'waterSourceId': WATER if case['water'] else None, **case['answers']})
            self.assertEqual(len(parsed['response_data']), 144)
            self.assertEqual(len(parsed['water_rights_data']), 25 if case['water'] else 0)
            self.assertEqual(parsed['response_data']['notes'], '李'*3000)
            self.assertEqual(parsed['seller_names'], ['José QA 李', 'Second Seller QA'])
            self.assertFalse(parsed['seller_review_attested'])
            self.assertEqual(parsed['status'], 'draft')
