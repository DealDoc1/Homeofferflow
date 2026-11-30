"""Read-only audit of the exact completed replacement showing-form QA PDF.

No signing, network access or ledger writes. Visual review remains separate.
The measured provider transform belongs to this PDF, not older provider files.
"""
import argparse
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re

from pypdf import PdfReader
from lib import showing_signing_qa as qa
from lib.txr_1508 import build_signwell_fields_txr1508_clearance_candidate

COMPLETED_SHA256 = 'c7df865aa7e3619bbd288d81aa93331705cb2ebcc7d9a2a69baf9a73da3b19ef'
PROVIDER_SCALE = .75
TOLERANCE = .02
MAIN_RULES = {'agent': 518.17, 'client1': 560.29, 'client2': 604.00}


def expected_fields():
    fields = []
    for offset, (name, data) in enumerate(qa.cases()):
        count = 2 if name == 'unicode_continuation' else 1
        fields.extend({**f, 'api_id': name + '_' + f['api_id'], 'page': f['page'] + offset,
                       'recipient_id': 'qa_b' if f['recipient_id'] == '2' else 'qa_a'}
                      for f in build_signwell_fields_txr1508_clearance_candidate(
                          data, client_count=2, page_count=count)[0])
    if hashlib.sha256(json.dumps([fields], sort_keys=True).encode()).hexdigest() != qa.FIELDS_SHA256:
        raise ValueError('The showing QA field map changed; review the completed evidence again.')
    return fields


def match_marks(fields, marks):
    unused, matched = list(marks), []
    for field in [f for f in fields if f['type'] == 'initials']:
        x, top = (field['x'] + 1) * PROVIDER_SCALE, (field['y'] - 1) * PROVIDER_SCALE
        height = field['height'] * PROVIDER_SCALE
        matches = [m for m in unused if m['page'] == field['page']
                   and abs(m['x0'] - x) <= TOLERANCE
                   and abs(m['top'] - top) <= TOLERANCE
                   and abs(m['height'] - height) <= TOLERANCE
                   and 0 < m['width'] <= field['width'] * PROVIDER_SCALE + TOLERANCE]
        if len(matches) != 1:
            raise ValueError('Completed initials do not uniquely match ' + field['api_id'])
        mark = matches[0]
        rule = 724.0 if field['page'] == 4 else next(
            value for role, value in MAIN_RULES.items() if '_'+role+'_' in field['api_id'])
        if mark['top'] + mark['height'] >= rule:
            raise ValueError('Completed initials cross the printed rule.')
        unused.remove(mark)
        matched.append({'field': field['api_id'], **mark, 'printed_rule_top': rule})
    if unused:
        raise ValueError('Unexpected completed initials remain.')
    return matched


def audit(path):
    import pdfplumber
    path = Path(path)
    if hashlib.sha256(path.read_bytes()).hexdigest() != COMPLETED_SHA256:
        raise ValueError('This is not the reviewed completed replacement PDF.')
    reader = PdfReader(path)
    if len(reader.pages) != 4 or reader.get_fields() or any(
        a.get_object().get('/Subtype') == '/Widget'
        for page in reader.pages for a in page.get('/Annots', [])):
        raise ValueError('Completed PDF page or editable-field state changed.')
    fields, marks, dates = expected_fields(), [], []
    with pdfplumber.open(path) as pdf:
        for i, page in enumerate(pdf.pages, 1):
            if 'NOT LEGALLY VALID (TEST MODE)' not in (page.extract_text() or ''):
                raise ValueError('Expected fictional test-mode evidence is missing.')
            marks.extend({'page': i, **{k: float(m[k]) for k in ('x0', 'top', 'width', 'height')}}
                         for m in page.images if m['top'] > (700 if i == 4 else 480)
                         and m['height'] < 20)
        for field in [f for f in fields if f['type'] == 'date']:
            left, top = field['x'] * .75, (field['y'] - 1) * .75
            box = (left, top, left + field['width'] * .75, top + field['height'] * .75)
            words = pdf.pages[field['page']-1].crop(box).extract_words()
            found = [w for w in words if re.fullmatch(r'\d{2}/\d{2}/\d{4}', w['text'])]
            if len(found) != 1:
                raise ValueError('A completed signing date is missing or ambiguous.')
            word = found[0]
            datetime.strptime(word['text'], '%m/%d/%Y')
            rule = next(value for role, value in MAIN_RULES.items() if '_'+role+'_' in field['api_id'])
            if word['bottom'] >= rule:
                raise ValueError('Completed date crosses the printed rule.')
            dates.append({'field': field['api_id'], 'page': field['page'],
                          'text': word['text'], 'top': word['top'], 'bottom': word['bottom']})
    matched = match_marks(fields, marks)
    return {'completed_sha256': COMPLETED_SHA256, 'pages': 4,
            'fields_sha256': qa.FIELDS_SHA256, 'provider_scale': PROVIDER_SCALE,
            'initials': matched, 'dates': dates, 'nothing_sent': True,
            'visual_review_required': True, 'customer_map_promoted': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--completed', type=Path, required=True)
    print(json.dumps(audit(parser.parse_args().completed), indent=2))


if __name__ == '__main__':
    main()
