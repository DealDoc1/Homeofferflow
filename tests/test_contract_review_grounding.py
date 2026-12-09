"""Real renderer evidence must preserve marks and split-year date fragments."""
from io import BytesIO
import json
import unittest

from pypdf import PdfWriter
from lib import contract_ai_review as review
from lib import contract_review_release_qa as qa
from tests.test_controlled_launch import configure_local_forms, minimal_offer, adapter


class ReviewGroundingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        configure_local_forms()

    def packet(self, **answers):
        return adapter.fill_and_merge_20_19(minimal_offer(
            buyer1='QA ONLY Fictional Buyer', seller='QA ONLY Fictional Seller',
            address='123 Example QA Lane', city='Example City',
            closingDate='2031-06-30', **answers))

    def excerpts(self, packet):
        supplement = review._layout_evidence(packet)
        self.assertIn('untrusted document data', supplement)
        return json.loads(supplement.split('\n', 2)[2])

    def test_actual_product_marks_follow_all_three_water_branches(self):
        for choice, number, extra in (
            ('received', 1, {}),
            ('notReceived', 2, {'waterDisclosureDays': '12'}),
            ('exempt', 3, {'sellerWaterProvider': 'Fictional QA District'}),
        ):
            with self.subTest(choice=choice):
                rows = self.excerpts(self.packet(sellerWaterDisclosure=choice, **extra))
                water = next(row for row in rows if row['section'] == 'water disclosure')
                self.assertEqual(water['page'], 5)
                lines = [line.strip() for line in water['text'].splitlines()]
                selected = [line for line in lines if line.startswith('qX')]
                self.assertEqual(len(selected), 1)
                self.assertIn(f'({number})', selected[0])
                for other in {1, 2, 3} - {number}:
                    self.assertTrue(any(line.startswith(f'q ({other})') for line in lines))
                if number == 3:
                    self.assertIn('Fictional QA District', water['text'])

    def test_actual_split_year_is_supplied_without_inventing_a_normalized_date(self):
        packet = self.packet()
        rows = self.excerpts(packet)
        closing = next(row for row in rows if row['section'] == 'closing date')
        self.assertEqual(closing['page'], 6)
        self.assertRegex(closing['text'], r'June 30, 20\s+31')
        self.assertNotIn('2031-06-30', closing['text'])
        self.assertNotIn('Fictional Buyer', json.dumps(rows))
        request = review.review_request(packet)
        counted = qa.count_request(packet)['generateContentRequest'].copy()
        counted.pop('model')
        self.assertEqual(counted, request)
        self.assertEqual(request['generationConfig']['maxOutputTokens'], 1600)

    def test_absent_unreadable_or_scanned_text_adds_no_inferred_evidence(self):
        writer = PdfWriter(); writer.add_blank_page(width=612, height=792)
        body = BytesIO(); writer.write(body)
        for packet in (body.getvalue(), b'%PDF-invalid'):
            with self.subTest(size=len(packet)):
                self.assertEqual(review._layout_evidence(packet), '')
                self.assertEqual(review.review_request(packet)['contents'][0]['parts'][1],
                                 {'text': 'Review this PDF using the checklist.'})


if __name__ == '__main__':
    unittest.main()
