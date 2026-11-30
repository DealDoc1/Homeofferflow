from io import BytesIO
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from reportlab.pdfgen.canvas import Canvas
from scripts.qa.purchase_signing_check import canonical_layout_fingerprint as layout_fingerprint


def specimen(reverse=False, *, x=40, text='QA One', size=10,
             font='Helvetica', page_size=(612, 792)):
    output = BytesIO()
    canvas = Canvas(output, pagesize=page_size, invariant=True)
    canvas.setFont(font, size)
    entries = [(x, 700, text), (300, 500, 'QA Two')]
    for row in reversed(entries) if reverse else entries:
        canvas.drawString(*row)
    canvas.save()
    return output.getvalue()


class QALayoutFingerprintTests(unittest.TestCase):
    def setUp(self):
        self.fields = [[{'page': 1, 'type': 'signature', 'x': 40, 'y': 700,
                         'width': 180, 'height': 32, 'required': True}]]
        self.cases = [{'case': 'ordinary', 'output_pages': [1],
                       'content_sha256': ['serialization-one']}]

    def test_equivalent_nonoverlapping_draw_order_and_stream_hashes_have_one_layout(self):
        first = layout_fingerprint(specimen(), self.fields, self.cases)
        second = layout_fingerprint(specimen(reverse=True), self.fields,
            [{**self.cases[0], 'content_sha256': ['serialization-two']}])
        self.assertEqual(first, second)

    def test_visible_text_position_and_size_changes_still_invalidate_review(self):
        first = layout_fingerprint(specimen(), self.fields, self.cases)
        for changed in [specimen(x=41), specimen(text='QA Changed'), specimen(size=11),
                        specimen(font='Times-Roman'), specimen(page_size=(600, 792))]:
            self.assertNotEqual(first, layout_fingerprint(changed, self.fields, self.cases))

    def test_signing_geometry_required_state_and_case_coverage_remain_pinned(self):
        packet = specimen()
        first = layout_fingerprint(packet, self.fields, self.cases)
        for key, value in [('x', 41), ('required', False), ('page', 2), ('height', 33)]:
            with self.subTest(key=key):
                fields = [[{**self.fields[0][0], key: value}]]
                self.assertNotEqual(first, layout_fingerprint(packet, fields, self.cases))
        for key, value in [('case', 'different'), ('output_pages', [2]), ('buyer_count', 2)]:
            with self.subTest(key=key):
                cases = [{**self.cases[0], key: value}]
                self.assertNotEqual(first, layout_fingerprint(packet, self.fields, cases))

    def test_diagnostic_hashes_and_input_records_are_not_modified(self):
        import copy
        before = copy.deepcopy((self.fields, self.cases))
        layout_fingerprint(specimen(), self.fields, self.cases)
        self.assertEqual((self.fields, self.cases), before)

    def test_actual_amendment_manifests_match_across_independent_python_processes(self):
        root = Path(__file__).resolve().parents[1]
        records = []
        with tempfile.TemporaryDirectory() as directory:
            for seed in ['1', '2']:
                output = Path(directory) / seed
                subprocess.run([sys.executable, '-m', 'scripts.qa.amendment_signing_check',
                    '--output-dir', str(output)], cwd=root,
                    env={**os.environ, 'PYTHONHASHSEED': seed}, check=True,
                    capture_output=True, text=True)
                record = json.loads((output / 'manifest.json').read_text())
                self.assertEqual(record['layout_fingerprint_revision'], 'visible-glyph-positions-v2')
                self.assertTrue(record['nothing_sent'])
                self.assertEqual(len(record['fields'][0]), 24)
                self.assertEqual(len(record['cases']), 5)
                self.assertEqual(sum(len(case['content_sha256']) for case in record['cases']), 7)
                self.assertEqual(len(record['packet_sha256']), 64)
                records.append(record)
        self.assertEqual(records[0]['layout_sha256'], records[1]['layout_sha256'])
        self.assertEqual(records[0]['fields_sha256'], records[1]['fields_sha256'])
