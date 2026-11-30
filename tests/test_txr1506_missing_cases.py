from io import BytesIO
import hashlib
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from pypdf import PdfReader
from lib.txr_1506 import build_signwell_fields_txr1506
from scripts.qa import txr1506_missing_cases as qa


class MissingNoticeCoverageTests(unittest.TestCase):
    def test_existing_ordinary_associate_case_is_not_repeated(self):
        cases = list(qa.cases())
        self.assertEqual([(c['role'], c['client_count'], c['continuation_required'])
                          for c in cases], [('broker', 1, False), ('broker', 2, True),
                                           ('associate', 2, True)])
        self.assertTrue(all(c['data']['_for_signing'] for c in cases))
        self.assertTrue(all('QA' in n for c in cases for n in c['data']['client_names']))

    def test_wrong_source_refused_before_rendering(self):
        with patch.object(qa.recipe, 'render_txr_1506') as render:
            with self.assertRaisesRegex(ValueError, 'reviewed TXR-1506 source'):
                qa.build_packet(b'not the approved form')
            render.assert_not_called()

    def test_existing_review_artifacts_are_not_overwritten(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'review'
            output.mkdir()
            evidence = output / 'unsigned.pdf'
            evidence.write_bytes(b'existing reviewed artifact')
            source = Path(directory) / 'source.pdf'
            source.write_bytes(b'fixture')
            with patch('sys.argv', ['qa', '--source', str(source), '--output-dir', str(output)]), \
                 patch.object(qa, 'build_packet', return_value=(b'new', {})):
                with self.assertRaises(FileExistsError):
                    qa.main()
            self.assertEqual(evidence.read_bytes(), b'existing reviewed artifact')


class ActualNoticeMatrixTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        directory = os.environ.get('HOF_BUYER_QA_SOURCE_DIR')
        if not directory:
            raise unittest.SkipTest('Opt-in approved private source directory is not configured.')
        cls.source = (Path(directory) / 'TXR1506.pdf').read_bytes()
        cls.packet, cls.manifest = qa.build_packet(cls.source)

    def test_source_and_unsigned_review_boundaries(self):
        self.assertEqual(hashlib.sha256(self.source).hexdigest(), qa.SOURCE_SHA256)
        self.assertTrue(self.manifest['nothing_sent'])
        self.assertFalse(self.manifest['completed_provider_review'])
        self.assertFalse(self.manifest['recipient_roles_remapped'])
        self.assertFalse(PdfReader(BytesIO(self.packet)).get_fields())

    def test_each_case_preserves_every_production_field_and_role(self):
        all_fields = self.manifest['fields'][0]
        for recipe, coverage in zip(qa.cases(), self.manifest['cases']):
            pages = coverage['output_pages']
            expected = build_signwell_fields_txr1506(recipe['data'],
                client_count=recipe['client_count'], page_count=len(pages))[0]
            observed = [f for f in all_fields if f['page'] in pages]
            self.assertEqual(observed, [{**f, 'api_id': recipe['case'] + '_' + f['api_id'],
                                       'page': f['page'] + pages[0] - 1} for f in expected])
            for page in pages[6:]:
                roles = {f['recipient_id'] for f in observed if f['page'] == page}
                self.assertEqual(roles, {'1', '2', recipe['role']})
        self.assertEqual(len({f['api_id'] for f in all_fields}), len(all_fields))

    def test_long_answers_survive_on_continuations_with_correct_role_labels(self):
        pages = PdfReader(BytesIO(self.packet)).pages
        for recipe, coverage in zip(qa.cases(), self.manifest['cases']):
            if not recipe['continuation_required']:
                continue
            continuation = '\n'.join(pages[i-1].extract_text() for i in coverage['output_pages'][6:])
            normalized = ''.join(continuation.split())
            for value in recipe['data']['client_names'] + [recipe['data']['additional_notice'],
                                                           recipe['brokerage']['legal_name']]:
                self.assertIn(''.join(value.split()), normalized)
            self.assertIn(recipe['role'].title() + ' initials', continuation)


if __name__ == '__main__':
    unittest.main()
