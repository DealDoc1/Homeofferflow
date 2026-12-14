#!/usr/bin/env python3
"""Derive native consumer questions/conditions from the existing web dialogs."""
import hashlib
import ast
from html import escape, unescape
import json
from pathlib import Path
import re
import sys
from build_native_representation_questions import Parser, content

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'mobile/src/consumer/web-consumer-questions.generated.mjs'


def extract(source):
    forms = {}; condition = ''; termination_condition = ''; mineral_condition = ''; appraisal_condition = ''; fixture_condition = ''; lease_condition = ''; loan_condition = ''; seller_condition = ''
    for code, opener in [('1506', 'openNoticeDraft'), ('1508', 'openShowingDraftDialog'), ('62-0', 'openDraftDialog'), ('38-8', 'openDraftDialog'), ('1905', 'openDraftDialog'), ('1948', 'openDraft'), ('1917', 'open'), ('1954','openDraft'), ('1953','openDraft'), ('1919','open'), ('1914','openDraftDialog')]:
        block = (ROOT / ('assets/trec-62-followup.js' if code == '62-0' else 'assets/trec-38-8-followup.js')).read_text() if code in {'62-0', '38-8'} else re.search(r'<script id="hof-txr' + code + r'-drafts-v1">([\s\S]*?)</script>', source).group(1)
        template = re.search(r'function open\(s\)\{[\s\S]*?m.innerHTML=`([\s\S]*?)`;',block).group(1) if code=='1917' else re.search(r'function open\(source\)\{[\s\S]*?modal.innerHTML=`([\s\S]*?)`;',block).group(1) if code=='1919' else re.search(r'function ' + opener + r'\(' + ('preloadedSource' if code in {'62-0', '38-8'} else 'source') + r'\) \{[\s\S]*?modal.innerHTML = `([\s\S]*?)`;', block).group(1)
        if code == '1508':
            helper = re.search(r'function customerStatusField\(index\) \{\s*return `([\s\S]*?)`;', block).group(1)
            for index in (1, 2):
                template = template.replace('${customerStatusField(' + str(index) + ')}', helper.replace('${index}', str(index)))
            condition = re.search(r'    const customerTwo = modal.querySelector[\s\S]*?\n    \};', block).group(0) + '\n    syncCustomerTwo();'
        if code == '38-8':
            reasons = ast.literal_eval(re.search(r'const reasons = (\[[\s\S]*?\n  \]);', block).group(1))
            template = re.sub(r"\$\{reasons\.map[\s\S]*?\.join\(''\)\}", ''.join('<label><input type="checkbox" name="terminationReason" value="' + escape(value, quote=True) + '"> ' + escape(label) + '</label>' for value, label in reasons), template)
            termination_condition = re.search(r'    const other = modal.querySelector[\s\S]*?    const syncOther = [^\n]*;', block).group(0) + '\n    syncOther();'
        if code == '1905':
            mineral_condition = re.search(r"forEach\(input => input.addEventListener\('change', \(\) => \{([\s\S]*?)\n    \}\)\);", block).group(1)
            mineral_condition = mineral_condition.replace('input[name="reservationChoice"]:checked', '[name="reservationChoice"]')
        if code == '1948':
            appraisal_condition = re.search(r'    const refresh = \(\) => \{([\s\S]*?)\};',block).group(1).strip()
            appraisal_condition = appraisal_condition.replace('[name="appraisalChoice"]:checked','[name="appraisalChoice"]')
        if code == '1954':
            fixture_condition = re.search(r'const refresh = \(\) => \{([\s\S]*?)\};',block).group(1).strip().replace('[name="deliveryChoice"]:checked','[name="deliveryChoice"]')
            # The website labels these two controls by placeholder. Native
            # controls need a permanent label; retain that canonical wording.
            template = re.sub(r'(<input name="(?:leasedFixturesOther|assumedFixtureLeasesOther)"[^>]*placeholder="([^"]+)"[^>]*>)',r'<label>\2\1</label>',template)
        if code == '1953':
            lease_condition = re.search(r'const refresh = \(\) => \{([\s\S]*?)\};',block).group(1).strip().replace('[name="leaseStatus"]:checked','[name="leaseStatus"]').replace('[name="deliveryChoice"]:checked','[name="deliveryChoice"]')
            # The shared parser ignores all delivery terms for termination.
            # Do not leave retained assignment-only controls visible/required
            # after switching back to termination.
            for delivery in ('not_received','oral_notice'):
                lease_condition = lease_condition.replace("delivery === '"+delivery+"'", "status === 'assignment' && delivery === '"+delivery+"'")
        if code=='1919':
            loan_condition = 'const input=n=>modal.querySelector(`[name="${n}"]`);\n' + block.split('refresh=()=>{',1)[1].split("};['firstLoanEnabled'",1)[0]
            loan_condition = loan_condition.replace('[name="creditDocument"][value="other"]','[value="other"]')
        if code=='1914':
            seller_condition = 'const input=name=>modal.querySelector(`[name="${name}"]`);\n' + re.search(r'const refresh = \(\) => \{([\s\S]*?)\};',block).group(1)
            seller_condition = seller_condition.replace('[name="creditDocument"][value="other"]','[value="other"]').strip()
        template = template.replace('${escape(source.source_revision)}', 'currently approved')
        if '${' in template:
            raise ValueError('A consumer dialog expression needs a native adapter.')
        parser = Parser(); parser.feed(template); fields = []
        for node in parser.nodes:
            if node['tag'] not in {'input', 'select', 'textarea'}:
                continue
            attrs = node['attrs']; label = next((parent for parent in reversed(node['parents']) if parent['tag'] == 'label'), None)
            if not attrs.get('name') or label is None:
                raise ValueError('Every consumer question needs a named label.')
            kind = attrs.get('type', 'text') if node['tag'] == 'input' else node['tag']
            field = {'name': attrs['name'], 'type': kind, 'label': content(label, {'input', 'select', 'textarea', 'small'}),
                     'required': 'required' in attrs, 'maxLength': int(attrs['maxlength']) if attrs.get('maxlength') else None,
                     'placeholder': attrs.get('placeholder', ''), 'inputMode': attrs.get('inputmode', ''),
                     'containers': [parent['attrs']['id'] for parent in node['parents'] if parent['attrs'].get('id')],
                     'help': ' '.join(content(child) for child in parser.nodes if child['tag'] == 'small' and any(parent is label for parent in child['parents'])),
                     'initialValue': 'checked' in attrs if kind == 'checkbox' else attrs.get('value', '')}
            if code=='1917':
                field['name']={'address':'propertyAddress','b1':'buyerOne','b2':'buyerTwo','s1':'sellerOne','s2':'sellerTwo','days':'terminationDays','ack':'environmentalReviewAcknowledgment','review':'reviewType'}.get(field['name'],field['name'])
            if (code == '38-8' and attrs['name'] == 'terminationReason') or (code=='1917' and attrs['name']=='review') or (code=='1954' and kind=='checkbox' and attrs['name'] in {'leasedFixtureTypes','assumedFixtureLeases'}) or (code in {'1919','1914'} and attrs['name']=='creditDocument'):
                field['name'] += ':' + attrs['value']
                field['choiceValue'] = attrs['value']
            if kind == 'select':
                field['options'] = [{'value': child['attrs'].get('value', ''), 'label': content(child)} for child in parser.nodes
                                    if child['tag'] == 'option' and any(parent is node for parent in child['parents'])]
            if kind == 'radio':
                if any(item['name'] == field['name'] for item in fields):
                    continue
                choices = [item for item in parser.nodes if item['tag'] == 'input' and item['attrs'].get('type') == 'radio' and item['attrs'].get('name') == field['name']]
                group = next((parent for parent in reversed(node['parents']) if parent['tag'] == 'div' and any(child['tag'] == 'span' and any(ancestor is parent for ancestor in child['parents']) for child in parser.nodes)),None)
                field['label'] = next(content(child) for child in parser.nodes if child['tag'] == 'span' and any(parent is group for parent in child['parents'])) if group else re.sub(r'([A-Z])',r' \1',field['name']).capitalize()
                if code=='1953' and field['name']=='leaseStatus':
                    # This radio group has no heading on the web. Do not
                    # borrow a nested delivery group's unrelated heading.
                    field['label']='Lease status'
                field['type'] = 'select'
                field['options'] = [{'value': item['attrs']['value'], 'label': content(next(parent for parent in reversed(item['parents']) if parent['tag'] == 'label'), {'input'})} for item in choices]
                field['required'] = any('required' in item['attrs'] for item in choices)
                field['initialValue'] = next((item['attrs']['value'] for item in choices if 'checked' in item['attrs']), '')
            fields.append(field)
        if code == '62-0':
            next(field for field in fields if field['name'] == 'deliveryDate')['help'] = next(content(node) for node in parser.nodes if node['tag'] == 'p' and content(node).startswith('Do not send'))
        if len({field['name'] for field in fields}) != len(fields):
            raise ValueError('Consumer question names must be unique.')
        forms[('TREC-' if code in {'62-0', '38-8'} else 'TXR-') + code] = {'title': next(content(node) for node in parser.nodes if node['tag'] == 'h3'),
            'introduction': next(content(node) for node in parser.nodes if node['tag'] == 'p' and node['attrs'].get('class') != 'hof-agent-question-step'), 'fields': fields,
            'containers': {node['attrs']['id']: {'hidden': 'hidden' in node['attrs'] or 'display:none' in node['attrs'].get('style', '').replace(' ', ''), **({'hiddenAttribute': True} if 'hidden' in node['attrs'] else {})} for node in parser.nodes if node['attrs'].get('id')},
            'sourceSha256': hashlib.sha256((template + (condition if code == '1508' else termination_condition if code == '38-8' else mineral_condition if code == '1905' else appraisal_condition if code == '1948' else fixture_condition if code=='1954' else lease_condition if code=='1953' else loan_condition if code=='1919' else seller_condition if code=='1914' else '')).encode()).hexdigest()}
        if code=='1914':
            forms['TXR-1914']['introduction']=forms['TXR-1914']['introduction'].replace('Answer only the choices printed on the source.','Answer the questions needed for this document.')
        if code=='1919':
            forms['TXR-1919']['introduction']=forms['TXR-1919']['introduction'].replace('Answer only the choices printed on the source.','Answer the questions needed for this document.')
        if code=='1917':
            next(field for field in fields if field['name']=='terminationDays')['label']=unescape(re.search(r'<label for="environmentalTerminationDays">([^<]+)</label>',source).group(1))
            forms['TXR-1917']['introduction']=re.search(r"txr1917Dialog: '([^']+)'",source).group(1)
        if code == '1948':
            # Match the existing site's public-language normalizer; printed
            # options and the shared source validator remain unchanged.
            forms['TXR-1948']['introduction'] = forms['TXR-1948']['introduction'].replace('Answer only the choices printed on the source.','Answer the questions needed for this document.').replace('This saves a private draft only.','This prepares a document for your review before it is sent for signature.')
            for field in fields:
                field['label'] = field['label'].replace('This is a private draft, not a ','This is a document for review, not a ')
    return ('// Generated from canonical web document dialogs; do not edit.\nexport const WEB_CONSUMER_FORMS = '
            + json.dumps(forms, ensure_ascii=False, indent=2)
            + ';\nexport function applyWebConsumerConditions(formCode,{modal}){\n  if(formCode === "TXR-1506" || formCode === "TREC-62-0" || formCode === "TXR-1917") return;\n'
            + '  if(formCode === "TXR-1508"){\n' + condition + '\n    return;\n  }\n'
            + '  if(formCode === "TREC-38-8"){\n' + termination_condition + '\n    return;\n  }\n'
            + '  if(formCode === \"TXR-1905\"){\n' + mineral_condition + '\n    return;\n  }\n'
            + '  if(formCode === \"TXR-1948\"){\n' + appraisal_condition + '\n    return;\n  }\n'
            + '  if(formCode === "TXR-1954"){\n' + fixture_condition + '\n    return;\n  }\n'
            + '  if(formCode === "TXR-1953"){\n' + lease_condition + '\n    return;\n  }\n'
            + '  if(formCode === "TXR-1919"){\n' + loan_condition + '\n    return;\n  }\n'
            + '  if(formCode === "TXR-1914"){\n' + seller_condition + '\n    return;\n  }\n'
            + '  throw Error("Choose a supported consumer form.");\n}\n')


if __name__ == '__main__':
    value = extract((ROOT / 'index.html').read_text(encoding='utf-8'))
    if '--check' in sys.argv:
        if OUTPUT.read_text(encoding='utf-8') != value:
            raise SystemExit('Native consumer questions differ from the website.')
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True); OUTPUT.write_text(value, encoding='utf-8')
