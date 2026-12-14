#!/usr/bin/env python3
"""Generate a native question/condition binding from the existing web amendment."""
import ast
import hashlib
import json
from pathlib import Path
import re
import sys
from html import escape
from build_native_representation_questions import Parser, content

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'assets/trec-39-11-amendment.js'
OUTPUT = ROOT / 'mobile/src/amendment/web-amendment-questions.generated.mjs'


def generate():
    source = SOURCE.read_text()
    choices = ast.literal_eval(re.search(r'const changeChoices = (\[[\s\S]*?\n  \]);', source).group(1))
    template = re.search(r'modal.innerHTML = `([\s\S]*?)`;', source).group(1)
    expression = "${changeChoices.map(([value, label]) => `<label><input type=\"checkbox\" name=\"amendmentChange\" value=\"${value}\"> ${label}</label>`).join('')}"
    expanded = ''.join('<label><input type="checkbox" name="amendmentChange" value="' + escape(value, quote=True) + '"> ' + escape(label) + '</label>' for value, label in choices)
    if expression not in template:
        raise ValueError('Review the amendment choice template before regenerating.')
    template = template.replace(expression, expanded)
    if '${' in template:
        raise ValueError('A new dynamic amendment question needs a native adapter.')
    parser = Parser()
    parser.feed(template)
    fields = []
    for node in parser.nodes:
        if node['tag'] not in {'input', 'select', 'textarea'}:
            continue
        attrs = node['attrs']
        name = attrs.get('name')
        label = next((parent for parent in reversed(node['parents']) if parent['tag'] == 'label'), None)
        if not name or label is None:
            raise ValueError('Every amendment control must have a name and visible label.')
        if attrs.get('type') == 'radio' and any(field['name'] == name for field in fields):
            continue
        panel = next((parent for parent in reversed(node['parents']) if 'data-change-panel' in parent['attrs']), None)
        field = {'name': name, 'label': content(label, {'input', 'select', 'textarea', 'small'}),
                 'type': attrs.get('type', node['tag'] if node['tag'] != 'input' else 'text'),
                 'required': 'required' in attrs, 'requiredWhenVisible': 'data-required-when-visible' in attrs,
                 'panel': panel['attrs']['data-change-panel'] if panel else None}
        for key, target in [('maxlength', 'maxLength'), ('placeholder', 'placeholder'), ('inputmode', 'inputMode')]:
            if key in attrs:
                field[target] = int(attrs[key]) if key == 'maxlength' else attrs[key]
        if name == 'amendmentChange':
            field['name'] += ':' + attrs['value']
            field['choiceValue'] = attrs['value']
        if node['tag'] == 'select':
            field['options'] = [{'value': item['attrs'].get('value', ''), 'label': content(item)} for item in parser.nodes if item['tag'] == 'option' and node in item['parents']]
        if attrs.get('type') == 'radio':
            legend = next(parent for parent in reversed(node['parents']) if parent['tag'] == 'fieldset')
            field['label'] = content(next(item for item in parser.nodes if item['tag'] == 'legend' and legend in item['parents']))
            field['type'] = 'select'
            field['options'] = [{'value': item['attrs']['value'], 'label': content(next(parent for parent in reversed(item['parents']) if parent['tag'] == 'label'), {'input'})} for item in parser.nodes if item['tag'] == 'input' and item['attrs'].get('name') == name]
        if name.endswith('SettlementValue'):
            field['label'] += ' — ' + attrs['placeholder']
        help_nodes = [item for item in parser.nodes if item['tag'] == 'small' and label in item['parents']]
        if help_nodes:
            field['help'] = ' '.join(content(item) for item in help_nodes)
        fields.append(field)
    if len({field['name'] for field in fields}) != len(fields):
        raise ValueError('Native amendment field names must be unique.')
    panels = []
    for node in parser.nodes:
        if 'data-change-panel' in node['attrs']:
            panels.append({'id': node['attrs']['data-change-panel'], 'title': content(next((item for item in parser.nodes if item['tag'] == 'legend' and node in item['parents']), node), {'input', 'select', 'textarea', 'small'})})
    definition = {'formCode': 'TREC-39-11', 'sourceSha256': hashlib.sha256(source.encode()).hexdigest(),
                  'title': content(next(node for node in parser.nodes if node['tag'] == 'h3')),
                  'introduction': content(next(node for node in parser.nodes if node['tag'] == 'p' and not node['attrs'])),
                  'changeChoices': choices, 'fields': fields, 'panels': panels}
    functions = '\n'.join(re.search(r'  function ' + name + r'\(form\) \{[\s\S]*?\n  \}', source).group(0) for name in ['moneyTotal', 'bindConditionalFields'])
    return '// Generated from assets/trec-39-11-amendment.js. Do not hand-edit.\nexport const WEB_AMENDMENT = ' + json.dumps(definition, ensure_ascii=False, indent=2) + ';\n\n' + functions + '\nexport {bindConditionalFields as bindWebAmendmentConditions};\n'


if __name__ == '__main__':
    result = generate()
    if '--check' in sys.argv:
        if not OUTPUT.exists() or OUTPUT.read_text() != result:
            raise SystemExit('Native amendment questions differ from the canonical web workflow.')
    else:
        OUTPUT.write_text(result)
