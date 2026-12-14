#!/usr/bin/env python3
"""Derive native listing questions and pure rules from the canonical web interviews."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from build_native_representation_questions import Parser, content

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'mobile/src/listing/web-listing-questions.generated.mjs'
VM = r'''const vm=require('node:vm');let raw='';process.stdin.on('data',v=>raw+=v);process.stdin.on('end',()=>{const x=JSON.parse(raw);const result=vm.runInNewContext(x.code,Object.create(null),{timeout:2000,contextCodeGeneration:{strings:false,wasm:false}});process.stdout.write(result);});'''


def parts(source, code):
    marker = re.search(r'  const document\s*=\s*root.document', source)
    if not marker or source[:marker.start()].count('module.exports=') + source[:marker.start()].count('module.exports =') != 1:
        raise ValueError('Canonical listing pure-export boundary changed.')
    prefix = source[:marker.start()]
    if re.search(r'\b(?:fetch|eval|require)\s*\(|\bdocument\.', prefix):
        raise ValueError('Listing rule prefix must remain offline and platform independent.')
    opening = source.index('  async function openInterview')
    helpers = source[source.index('  const field', marker.end()):opening]
    template = re.search(r'modal.innerHTML\s*=\s*(`.*?</form>`);', source, re.S)
    if not template:
        raise ValueError('Canonical listing template boundary changed.')
    preferences = ''
    if code == '1102':
        preferences = source[source.index('    const preferenceTitle', opening):template.start()]
    context = "const initial={},context={},officeContext={},officeIdentity='',hasNoticeDetails=false;"
    markup = subprocess.run(['node', '-e', VM], input=json.dumps({'code': prefix + helpers + context + preferences + '\nreturn ' + template.group(1) + '\n})(Object.freeze({}));'}), text=True, capture_output=True, check=True, timeout=8).stdout
    if code == '1101':
        sync = re.search(r'    const sync = \(\) => \{.*?\n    \};', source, re.S).group(0)
    else:
        sync = re.search(r'    function sync\(\) \{.*?\n    \}', source, re.S).group(0)
    return prefix, markup, sync


def schema(markup, source):
    parser = Parser(); parser.feed(markup)
    steps = []
    for node in parser.nodes:
        if node['tag'] == 'section' and 'data-step' in node['attrs']:
            steps.append({'id': node['attrs']['data-step'], 'title': next(content(n) for n in parser.nodes if n['tag'] == 'h4' and node in n['parents'])})
    fields = {}
    for node in parser.nodes:
        attrs = node['attrs']; name = attrs.get('name')
        if node['tag'] not in {'input', 'textarea', 'select'} or not name:
            continue
        label = next((p for p in reversed(node['parents']) if p['tag'] == 'label'), None)
        section = next((p for p in reversed(node['parents']) if 'data-step' in p['attrs']), None)
        if label is None or section is None:
            raise ValueError('Every native listing question needs a label and a step.')
        kind = attrs.get('type', 'text') if node['tag'] == 'input' else node['tag']
        item = {'name': name, 'type': kind, 'label': content(label, {'input', 'select', 'textarea', 'small'}), 'step': section['attrs']['data-step'], 'required': 'required' in attrs, 'maxLength': int(attrs['maxlength']) if attrs.get('maxlength') else None, 'inputMode': attrs.get('inputmode', ''), 'conditions': [p['attrs']['data-condition'] for p in node['parents'] if 'data-condition' in p['attrs']], 'details': [next(content(n) for n in parser.nodes if n['tag'] == 'summary' and parent in n['parents']) for parent in node['parents'] if parent['tag'] == 'details'], 'initialValue': attrs.get('value', '')}
        if kind == 'checkbox':
            group = next((p for p in reversed(node['parents']) if p['tag'] == 'fieldset'), None)
            option = {'value': attrs['value'], 'label': item['label']}
            if name not in fields:
                item['initialValue'] = []; item['options'] = []
                if group:
                    item['label'] = next(content(n) for n in parser.nodes if n['tag'] == 'legend' and group in n['parents'])
                fields[name] = item
            if fields[name]['step'] != item['step'] or fields[name]['conditions'] != item['conditions']:
                raise ValueError('Checkbox group cannot span different steps/conditions.')
            fields[name]['options'].append(option)
            if 'checked' in attrs: fields[name]['initialValue'].append(attrs['value'])
            continue
        if name in fields:
            raise ValueError('Duplicate scalar listing question: ' + name)
        if kind == 'select':
            item['options'] = [{'value': n['attrs'].get('value', ''), 'label': content(n)} for n in parser.nodes if n['tag'] == 'option' and node in n['parents']]
            item['initialValue'] = item['options'][0]['value']
        fields[name] = item
    notes = []
    for node in parser.nodes:
        section = next((p for p in reversed(node['parents']) if 'data-step' in p['attrs']), None)
        if section is not None and node['tag'] in {'p', 'small'} and content(node):
            notes.append({'text': content(node), 'step': section['attrs']['data-step'], 'conditions': [p['attrs']['data-condition'] for p in node['parents'] if 'data-condition' in p['attrs']]})
    return {'title': next(content(n) for n in parser.nodes if n['tag'] == 'h3'), 'steps': steps, 'fields': list(fields.values()), 'notes': notes, 'sourceSha256': hashlib.sha256(source.encode()).hexdigest()}


def generate():
    forms = {}; rules = []; conditions = []
    for code in ('1101', '1102'):
        source = (ROOT / f'assets/txr{code}-interview.js').read_text()
        prefix, markup, sync = parts(source, code)
        forms['TXR-' + code] = schema(markup, source)
        rules.append(f'const rules{code}=(()=>{{\nconst module={{exports:{{}}}};\n{prefix}\n}})(Object.freeze({{}}));\nreturn Object.freeze(module.exports);\n}})();\n')
        conditions.append(f'if(formCode==="TXR-{code}"){{\n{sync}\nsync();return;\n}}\n')
    return ('// Generated from assets/txr1101-interview.js and txr1102-interview.js; do not edit.\n'
            + 'export const WEB_LISTING_FORMS = ' + json.dumps(forms, ensure_ascii=False, indent=2) + ';\n'
            + ''.join(rules) + 'export const WEB_LISTING_RULES=Object.freeze({"TXR-1101":rules1101,"TXR-1102":rules1102});\n'
            + 'export function applyWebListingConditions(formCode,{form,busy=false,uncertain=false}){\nconst get=name=>form.elements.namedItem(name)?.value||"";\n'
            + ''.join(conditions) + 'throw new Error("Choose a supported listing agreement.");\n}\n')


if __name__ == '__main__':
    value = generate()
    if '--check' in sys.argv:
        if not OUTPUT.exists() or OUTPUT.read_text() != value:
            raise SystemExit('Native listing questions/rules differ from the website. Regenerate them.')
        print('Native listing questions and rules match both canonical web interviews.')
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True); OUTPUT.write_text(value)
