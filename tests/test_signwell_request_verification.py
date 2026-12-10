"""A provider draft must retain the exact reviewed fields and recipients."""
import copy
import unittest

from lib.signwell_request import document_matches_signing_request as matches


class RequestVerificationTests(unittest.TestCase):
    def setUp(self):
        self.fields = [[{'api_id': 'signature-1', 'recipient_id': 'buyer',
                        'type': 'signature', 'page': 1, 'x': 20, 'y': 30,
                        'width': 100, 'height': 25}]]
        self.recipients = [{'id': 'buyer', 'name': 'Test Buyer', 'email': 'buyer@example.com'}]
        self.document = copy.deepcopy({'fields': self.fields, 'recipients': self.recipients})

    def check(self):
        return matches(self.document, self.fields, self.recipients)

    def test_serialized_geometry_and_email_case_are_supported(self):
        self.document['fields'][0][0]['x'] = '20.1'
        self.document['recipients'][0]['email'] = 'BUYER@example.com'
        self.assertTrue(self.check())

    def test_duplicate_fields_cannot_hide_an_extra_signature(self):
        self.document['fields'].append(copy.deepcopy(self.fields[0]))
        self.assertFalse(self.check())

    def test_duplicate_expected_fields_are_also_invalid(self):
        self.fields[0].append(copy.deepcopy(self.fields[0][0]))
        self.assertFalse(self.check())

    def test_unidentified_or_malformed_extra_fields_are_rejected(self):
        for field in ({'type': 'signature'}, None, 'signature'):
            with self.subTest(field=field):
                self.document['fields'] = [self.fields[0] + [field]]
                self.assertFalse(self.check())

    def test_nonfinite_and_changed_geometry_are_rejected(self):
        for value in ('NaN', 'Infinity', '-Infinity', 900, None):
            with self.subTest(value=value):
                self.document['fields'][0][0]['x'] = value
                self.assertFalse(self.check())

    def test_changed_signer_identity_is_rejected(self):
        for key in ('name', 'email', 'id'):
            with self.subTest(key=key):
                self.document['recipients'] = copy.deepcopy(self.recipients)
                self.document['recipients'][0][key] = 'different'
                self.assertFalse(self.check())

    def test_duplicate_or_malformed_recipients_are_rejected(self):
        for recipients in (self.recipients * 2, [None], {}, None, [{'id': ''}]):
            with self.subTest(recipients=recipients):
                self.document['recipients'] = recipients
                self.assertFalse(self.check())

    def test_malformed_field_groups_and_documents_are_rejected(self):
        for fields in (None, {}, [None], [self.fields[0][0]]):
            self.document['fields'] = fields
            self.assertFalse(self.check())
        self.assertFalse(matches(None, self.fields, self.recipients))


class MultifileVerificationTests(unittest.TestCase):
    def setUp(self):
        self.fields = [[{'api_id': 'agreement-signature', 'recipient_id': 'buyer',
            'type': 'signature', 'page': 2, 'x': 20, 'y': 30, 'width': 100, 'height': 25},
            {'api_id': 'agreement-date', 'recipient_id': 'buyer', 'type': 'date',
             'page': 2, 'x': 120, 'y': 30, 'width': 60, 'height': 18}],
            [{'api_id': 'notice-signature', 'recipient_id': 'buyer', 'type': 'signature',
              'page': 6, 'x': 20, 'y': 30, 'width': 100, 'height': 25}], []]
        self.recipients = [{'id': 'buyer', 'name': 'QA Buyer', 'email': 'qa@example.test'}]
        self.document = copy.deepcopy({'fields': self.fields, 'recipients': self.recipients})

    def test_same_file_reordering_and_numeric_serialization_remain_supported(self):
        self.document['fields'][0].reverse()
        self.document['fields'][0][0]['x'] = '120.1'
        self.assertTrue(matches(self.document, self.fields, self.recipients))

    def test_swapped_source_groups_cannot_pass_with_identical_global_field_map(self):
        self.document['fields'][0], self.document['fields'][1] = self.document['fields'][1], self.document['fields'][0]
        self.assertFalse(matches(self.document, self.fields, self.recipients))

    def test_one_moved_field_is_rejected_even_when_geometry_and_signer_are_unchanged(self):
        self.document['fields'][1].append(self.document['fields'][0].pop())
        self.assertFalse(matches(self.document, self.fields, self.recipients))

    def test_collapsed_files_or_missing_informational_group_are_rejected(self):
        for returned in [[sum(self.document['fields'], [])], self.document['fields'][:-1]]:
            with self.subTest(groups=len(returned)):
                self.assertFalse(matches({'fields': returned, 'recipients': self.recipients}, self.fields, self.recipients))

    def test_empty_informational_file_cannot_move_to_another_source_position(self):
        self.document['fields'].insert(0, self.document['fields'].pop())
        self.assertFalse(matches(self.document, self.fields, self.recipients))
