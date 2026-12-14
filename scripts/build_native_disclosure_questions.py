#!/usr/bin/env python3
"""Derive every disclosure control and exact visibility function from the website."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from build_native_representation_questions import Parser, content

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'mobile/src/disclosure/web-disclosure-questions.generated.mjs'
SOURCE = ROOT / 'assets/seller-disclosure-interview.js'


def extract():
    # The canonical module only renders markup; the VM exposes no DOM, network,
    # storage or process globals. Do not maintain a second list of questions.
    script = """const fs=require('node:fs'),vm=require('node:vm');const ctx={window:{}};
vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'),ctx,{timeout:1000});
const x=ctx.window.hofDisclosureInterview; console.log(JSON.stringify({seller:x.renderResponses(),water:x.renderWaterResponses(),condition:x.disclosureDetailRelevant.toString()}));"""
    raw = json.loads(subprocess.run(['node', '-e', script, str(SOURCE)], capture_output=True, text=True, check=True).stdout)
    groups = {}
    for kind in ('seller', 'water'):
        parser = Parser(); parser.feed(raw[kind]); steps = []
        for details in (node for node in parser.nodes if node['tag'] == 'details'):
            within = lambda node: any(parent is details for parent in node['parents'])
            title = next(content(node) for node in parser.nodes if node['tag'] == 'summary' and within(node))
            fields = []
            for node in (node for node in parser.nodes if node['tag'] in {'input', 'textarea', 'select'} and within(node)):
                attrs = node['attrs']; key = attrs.get('data-' + kind + '-response')
                label = next((parent for parent in reversed(node['parents']) if parent['tag'] == 'label'), None)
                if not key or not label:
                    raise ValueError('Every disclosure input must have its canonical key and label.')
                field = {'name': kind + '.' + key, 'responseKey': key, 'kind': kind, 'type': node['tag'],
                         'label': content(label, {'input', 'textarea', 'select'}), 'required': False,
                         'maxLength': int(attrs.get('maxlength', '3000')), 'initialValue': '', 'help': ''}
                if node['tag'] == 'select':
                    field['options'] = [{'value': child['attrs'].get('value', ''), 'label': content(child)}
                                        for child in parser.nodes if child['tag'] == 'option' and any(parent is node for parent in child['parents'])]
                fields.append(field)
            steps.append({'id': kind + '-' + str(len(steps)), 'title': title,
                          'help': ' '.join(content(node) for node in parser.nodes if node['tag'] == 'p' and within(node)), 'fields': fields})
        names = [field['name'] for group in steps for field in group['fields']]
        if len(names) != len(set(names)):
            raise ValueError('Disclosure controls must have unique names.')
        groups[kind] = steps
    parser = Parser(); parser.feed(raw['seller'])
    prompt = next(content(node) for node in parser.nodes if node['tag'] == 'p')
    return ('// Generated from assets/seller-disclosure-interview.js; do not edit.\n'
            + 'export const DISCLOSURE_SOURCE_SHA256 = ' + json.dumps(hashlib.sha256(SOURCE.read_bytes()).hexdigest()) + ';\n'
            + 'export const DISCLOSURE_INTRODUCTION = ' + json.dumps(prompt, ensure_ascii=False) + ';\n'
            + 'export const WEB_DISCLOSURE_GROUPS = ' + json.dumps(groups, ensure_ascii=False, indent=2) + ';\n'
            + "const responseGroups = WEB_DISCLOSURE_GROUPS.seller.map(group => [group.title, group.fields.filter(field => field.options?.some(option => option.value === 'Y')).map(field => [field.responseKey, field.label])]);\n"
            + 'export const disclosureDetailRelevant = ' + raw['condition'] + ';\n')


if __name__ == '__main__':
    value = extract()
    if '--check' in sys.argv:
        if OUTPUT.read_text() != value:
            raise SystemExit('Native disclosure questions or conditions differ from the website.')
    else:
        OUTPUT.write_text(value)
