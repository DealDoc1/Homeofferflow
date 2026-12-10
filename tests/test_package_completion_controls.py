"""Combined requests must retain each document's required completion rules."""
from copy import deepcopy
import unittest

from lib.agent_document_package import build_multifile_envelope
from lib.signwell_controls import controls_match
from lib.signwell_delivery import request_fingerprint
from tests.test_signwell_controls import specimen


PACKAGE = '11111111-1111-4111-8111-111111111111'
SIGNERS = [{'id': '1', 'name': 'QA Client', 'email': 'qa@example.test'},
           {'id': 'associate', 'name': 'QA Agent', 'email': 'agent@example.test'}]


def document(code='TXR-1101', prefix='listing_'):
    fields, groups, rules = specimen()
    for field in fields[0]:
        field['api_id'] = prefix + field['api_id']
        field.update(page=1, x=70, y=120, width=24, height=24)
    for group in groups:
        group['group_name'] = prefix + group['group_name']
        group['checkbox_ids'] = [prefix + key for key in group['checkbox_ids']]
    for rule in rules:
        rule['target_id'] = prefix + rule['target_id']
        rule['action_field_ids'] = [prefix + key for key in rule['action_field_ids']]
        for condition in rule['conditions']:
            condition['field_api_ids'] = [prefix + key for key in condition['field_api_ids']]
    return {'form_code': code, 'source_revision': 'qa-revision', 'pdf_bytes': b'%PDF-qa-only',
            'fields': fields[0], 'checkbox_groups': groups, 'conditional_rules': rules}


def envelope(documents):
    return build_multifile_envelope(documents, [deepcopy(SIGNERS) for _ in documents],
                                   package_id=PACKAGE, test_mode=True)


class PackageCompletionControlsTests(unittest.TestCase):
    def test_two_documents_keep_controls_and_geometry_without_mutating_sources(self):
        documents = [document(), document('TXR-1506', 'notice_')]
        original = deepcopy(documents)
        payload = envelope(documents)
        self.assertEqual(payload['fields'], [row['fields'] for row in original])
        self.assertEqual(payload['checkbox_groups'], sum((row['checkbox_groups'] for row in original), []))
        self.assertEqual(payload['conditional_rules'], sum((row['conditional_rules'] for row in original), []))
        self.assertEqual(documents, original)
        self.assertFalse(payload['apply_signing_order'])
        self.assertTrue(controls_match(payload, payload['fields'], payload['checkbox_groups'], payload['conditional_rules']))
        payload['checkbox_groups'][0]['exact_value'] = 2
        self.assertEqual(documents, original)

    def test_composed_listing_packet_keeps_its_appended_controlled_pages_in_envelope(self):
        from tests.test_listing_packet import ListingPacketTests
        from pypdf import PdfReader
        from io import BytesIO
        import base64
        fixture = ListingPacketTests()
        packet = fixture.build(documents=[fixture.controlled_component()])
        listing = {'form_code': 'TXR-1101', 'source_revision': 'qa-listing',
                   'pdf_bytes': packet.pdf, 'fields': packet.fields[0],
                   'checkbox_groups': packet.checkbox_groups,
                   'conditional_rules': packet.conditional_rules}
        payload = envelope([listing, document('TXR-1506', 'notice_')])
        self.assertEqual(base64.b64decode(payload['files'][0]['file_base64']), packet.pdf)
        self.assertEqual(len(PdfReader(BytesIO(packet.pdf)).pages), 11)
        self.assertEqual(payload['fields'][0], packet.fields[0])
        self.assertEqual(payload['checkbox_groups'][0], packet.checkbox_groups[0])
        self.assertEqual(payload['conditional_rules'][0], packet.conditional_rules[0])
        self.assertIn('listing_B_yes', payload['conditional_rules'][0]['conditions'][0]['field_api_ids'])
        self.assertTrue(all(field['page'] == 11 for field in payload['fields'][0]
                            if field['api_id'].startswith('listing_B_')))

    def test_changed_completion_requirement_changes_tracked_request_identity(self):
        first = document()
        changed = deepcopy(first)
        changed['checkbox_groups'][0]['exact_value'] = 2
        a, b = envelope([first]), envelope([changed])
        self.assertEqual(a['fields'], b['fields'])
        self.assertNotEqual(request_fingerprint(a, {}), request_fingerprint(b, {}))
        changed = deepcopy(first)
        changed['conditional_rules'][0]['conditions'][0]['status'] = 'not_completed'
        self.assertNotEqual(request_fingerprint(a, {}), request_fingerprint(envelope([changed]), {}))

    def test_readback_cannot_drop_or_weaken_one_documents_requirements(self):
        payload = envelope([document(), document('TXR-1506', 'notice_')])
        for kind in ('checkbox_groups', 'conditional_rules'):
            returned = deepcopy(payload)
            returned[kind].pop()
            self.assertFalse(controls_match(returned, payload['fields'], payload['checkbox_groups'], payload['conditional_rules']))
        returned = deepcopy(payload)
        returned['checkbox_groups'][-1]['exact_value'] = 2
        self.assertFalse(controls_match(returned, payload['fields'], payload['checkbox_groups'], payload['conditional_rules']))

    def test_cross_document_and_cross_signer_control_references_are_refused(self):
        other = document('TXR-1506', 'notice_')
        variants = []
        row = document(); row['checkbox_groups'][0]['checkbox_ids'][0] = 'notice_yes'; variants.append(row)
        row = document(); row['conditional_rules'][0]['action_field_ids'] = ['notice_details']; variants.append(row)
        row = document(); row['fields'][-1]['recipient_id'] = 'associate'; variants.append(row)
        row = document(); row['checkbox_groups'][0]['recipient_id'] = 'associate'; variants.append(row)
        for row in variants:
            with self.subTest(row=row), self.assertRaises(ValueError):
                envelope([row, other])

    def test_duplicate_field_ids_and_group_names_across_files_are_refused(self):
        first = document()
        second = document('TXR-1506', 'notice_')
        for duplicate in ('fields', 'groups'):
            changed = deepcopy(second)
            if duplicate == 'fields':
                changed['fields'][0]['api_id'] = first['fields'][0]['api_id']
            else:
                changed['checkbox_groups'][0]['group_name'] = first['checkbox_groups'][0]['group_name']
            with self.subTest(duplicate=duplicate), self.assertRaisesRegex(ValueError, 'unique'):
                envelope([first, changed])

    def test_limit_applies_to_whole_request_and_malformed_controls_fail_closed(self):
        first, second = document(), document('TXR-1506', 'notice_')
        first['conditional_rules'] *= 6
        second['conditional_rules'] *= 5
        with self.assertRaisesRegex(ValueError, 'conditional-rule limit'):
            envelope([first, second])
        for key in ('checkbox_groups', 'conditional_rules'):
            for value in (None, {}, 'bad', [None]):
                row = document(); row[key] = value
                with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                    envelope([row])

    def test_empty_controls_preserve_previous_payload_and_fingerprint(self):
        row = document(); row.pop('checkbox_groups'); row.pop('conditional_rules')
        payload = envelope([row])
        self.assertNotIn('checkbox_groups', payload)
        self.assertNotIn('conditional_rules', payload)
        self.assertNotIn('completion_controls_sha256', payload['metadata'])
        explicit = deepcopy(row); explicit.update(checkbox_groups=[], conditional_rules=[])
        self.assertEqual(payload, envelope([explicit]))
        self.assertEqual(request_fingerprint(payload, {}), request_fingerprint(envelope([explicit]), {}))


if __name__ == '__main__':
    unittest.main()
