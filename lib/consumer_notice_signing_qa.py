"""Fixed uncovered TXR-1506 specimen; pure preparation, no delivery side effects."""
import base64
import hashlib
import json
from io import BytesIO

from pypdf import PdfReader, PdfWriter
from lib.txr_1506 import render_txr_1506, build_signwell_fields_txr1506
from lib.purchase_signing_qa import QA_OPERATOR_EMAILS, QA_RECIPIENTS

SOURCE_SHA256 = 'df83ca9db03a72c22da12838254915c3b34a9a4ac7f057340c454b73bc0055b4'
QA_REVISION = 'txr1506-missing-provider-2026-11-30-v1'
QA_SCENARIO = 'txr1506-provider-placement-remaining'
REVIEWED_SOURCE_COMMIT = 'b024807e6dac896be99058b32c6bbf18a3290baa'
RENDER_REVISION = 'txr-1506-2026-09-18-answer-continuation-v2'
FIELDS_SHA256 = '221e88645aedec5d67ce3d0cd5e544c38761bb740fcf0417157c4043ad281a4d'
DOCUMENT_PREFIX = 'QA ONLY - TXR-1506 missing cases - '
QA_TITLE = 'TXR-1506 missing broker and Unicode provider cases'
QA_DESCRIPTION = 'One broker/single-consumer case and both long/Unicode professional roles; ordinary associate case is already covered.'
TEST_LABEL = 'consumer-notice signing'


def cases():
    for role, count, long in [('broker', 1, False), ('broker', 2, True),
                              ('associate', 2, True)]:
        names = ['QA José Hernández', 'QA Zoë O’Connell'][:count]
        brokerage = {'legal_name': 'QA ONLY Review Brokerage'}
        notice = 'QA ONLY - Ask the broker about the property before signing.'
        if long:
            names = [name + ' Review FamilyName' * 12 for name in names]
            brokerage['legal_name'] += ' Regional Review Office' * 12
            notice = ('QA ONLY - José and Zoë review the café façade; preserve every word. ' * 22).strip()
        yield {
            'case': f'{role}_{count}_consumers_' + ('unicode_continuation' if long else 'standard'),
            'role': role, 'client_count': count, 'continuation_required': long,
            'data': {'client_names': names, 'signer_plan': 'consumers_and_' + role,
                     'additional_notice': notice, '_for_signing': True},
            'brokerage': brokerage,
        }


def build_review_packet(source):
    if hashlib.sha256(source).hexdigest() != SOURCE_SHA256:
        raise ValueError('Use the reviewed TXR-1506 source; nothing was sent.')
    writer, fields, coverage = PdfWriter(), [], []
    for case in cases():
        raw = render_txr_1506(source, case['data'], case['brokerage'])
        pages = PdfReader(BytesIO(raw)).pages
        if (len(pages) > 6) != case['continuation_required']:
            raise ValueError('Consumer-notice continuation coverage changed.')
        original = build_signwell_fields_txr1506(case['data'],
            client_count=case['client_count'], page_count=len(pages))[0]
        offset = len(writer.pages)
        for page in pages:
            writer.add_page(page)
        fields.extend({**field, 'page': field['page'] + offset,
                       'api_id': case['case'] + '_' + field['api_id']} for field in original)
        coverage.append({key: value for key, value in case.items()
                         if key not in {'data', 'brokerage'}} | {
            'output_pages': list(range(offset + 1, len(writer.pages) + 1)),
            'field_count': len(original),
            'content_sha256': [hashlib.sha256(p.get_contents().get_data()).hexdigest() for p in pages],
        })
    if len({field['api_id'] for field in fields}) != len(fields):
        raise ValueError('Review field identifiers must be unique.')
    writer.add_metadata({'/Title': 'QA ONLY - uncovered TXR-1506 cases',
                         '/Subject': 'Unsigned fictional review; not a provider request'})
    output = BytesIO()
    writer.write(output)
    packet = output.getvalue()
    if len(writer.pages) != 20 or len(fields) != 47:
        raise ValueError('The uncovered consumer-notice matrix shape changed.')
    return packet, [fields], coverage


def build_packet(source):
    packet, fields, coverage = build_review_packet(source)
    # Only this explicitly fictional composite shares professional/customer 1
    # roles with QA A; consumer 2 remains independently assigned to QA B.
    mapped = [[{**field, 'recipient_id': 'qa_b' if field['recipient_id'] == '2' else 'qa_a'}
               for field in fields[0]]]
    cases = [{**case, 'source_pages': list(range(1, len(case['output_pages']) + 1))}
             for case in coverage]
    return packet, mapped, cases


def build_payload(packet, fields, release_sha):
    if release_sha != REVIEWED_SOURCE_COMMIT:
        raise ValueError('Use the exact reviewed consumer-notice revision. Nothing was sent.')
    if not FIELDS_SHA256 or hashlib.sha256(json.dumps(fields, sort_keys=True).encode()).hexdigest() != FIELDS_SHA256:
        raise ValueError('The consumer-notice test differs from the reviewed map. Nothing was sent.')
    return {'test_mode': True, 'draft': False, 'apply_signing_order': False,
            'with_signature_page': False, 'reminders': False,
            'name': DOCUMENT_PREFIX + release_sha[:12],
            'subject': 'TEST ONLY: remaining consumer-notice signing cases',
            'message': 'Fictional nonbinding TXR-1506 test, not a client agreement. Only missing broker and long-name cases are included. QA Signer A completes professional and first-consumer fields; QA Signer B completes second-consumer fields. Both recipients may sign independently.',
            'recipients': [dict(r) for r in QA_RECIPIENTS],
            'files': [{'name': 'QA_ONLY_TXR1506_missing_cases.pdf',
                       'file_base64': base64.b64encode(packet).decode('ascii')}],
            'fields': fields,
            'metadata': {'qa_kind': 'txr1506-missing-placement', 'release_sha': release_sha,
                         'qa_revision': QA_REVISION}}
