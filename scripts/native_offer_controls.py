"""Extract field metadata and conditional containers; never render website HTML."""
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import sys

VOID = {'input', 'br', 'hr', 'img', 'meta', 'link', 'area', 'base', 'embed', 'param', 'source', 'track', 'wbr'}
TEXT_CLASSES = {'radio-group-label', 'notice', 'helper-box', 'field-hint', 'field-note'}
TEXT_TAGS = {'strong', 'legend', 'label', 'option', 'textarea', 'p', 'small', 'span', 'h2', 'h3', 'h4'}

class Parser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.fields, self.labels, self.options, self.nodes = [], [], [], [], []
        self.step_counters = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        step = attrs.get('id') if re.fullmatch(r'step(?:\d+|Success)', attrs.get('id', '')) else (self.stack[-1]['step'] if self.stack else None)
        local_index = self.step_counters.get(step, 0)
        if step:
            self.step_counters[step] = local_index + 1
        key = attrs.get('id') or (f'_native_{step}_{local_index}' if step and (tag in TEXT_TAGS or TEXT_CLASSES.intersection(attrs.get('class', '').split()) or 'field-group' in attrs.get('class', '') or 'display:none' in attrs.get('style', '').replace(' ', '')) else None)
        node = {'tag': tag, 'attrs': attrs, 'step': step, 'order': local_index, 'key': key, 'text': [], 'parents': list(self.stack), 'children': []}
        if self.stack:
            self.stack[-1]['children'].append(node)
        self.nodes.append(node)
        if tag in {'input', 'select', 'textarea'} and step:
            self.fields.append(node)
        if tag == 'label':
            self.labels.append(node)
        if tag == 'option':
            self.options.append((node, next((parent for parent in reversed(self.stack) if parent['tag'] == 'select'), None)))
        if tag not in VOID:
            self.stack.append(node)

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index]['tag'] == tag:
                self.stack = self.stack[:index]
                break

    def handle_data(self, data):
        for node in self.stack:
            if node['tag'] in TEXT_TAGS or TEXT_CLASSES.intersection(node['attrs'].get('class', '').split()):
                if 'radio-group-label' in node['attrs'].get('class', '').split() and any(parent['tag']=='button' and 'helper-btn' in parent['attrs'].get('class','') for parent in self.stack):
                    continue
                node['text'].append(data)


def label_in(node):
    if node['tag'] == 'label' and 'radio-card' not in node['attrs'].get('class', '').split():
        return node
    return next((found for child in node['children'] if (found := label_in(child))), None)


def text(node):
    return ' '.join(' '.join(node['text']).split()) if node else ''

parser = Parser()
parser.feed(Path(sys.argv[1]).read_text())
labels = {node['attrs']['for']: node for node in parser.labels if node['attrs'].get('for')}
fields = []
for node in parser.fields:
    attrs = node['attrs']
    label = labels.get(attrs.get('id')) or next((parent for parent in reversed(node['parents']) if parent['tag'] == 'label'), None)
    group = next((parent for parent in reversed(node['parents']) if 'field-group' in parent['attrs'].get('class', '').split()), None)
    if not label:
        descendant = node
        for parent in reversed(node['parents']):
            preceding = parent['children'][:next(index for index, child in enumerate(parent['children']) if child is descendant)]
            label = next((found for child in reversed(preceding) if (found := label_in(child))), None)
            if label:
                break
            descendant = parent

    question = next((child for child in (group['children'] if group else []) if child['tag'] == 'label' and not child['attrs'].get('for')), None)
    descendant = node
    for parent in reversed(node['parents']):
        preceding = parent['children'][:next(index for index, child in enumerate(parent['children']) if child is descendant)]
        found = next((child for child in reversed(preceding) if 'radio-group-label' in child['attrs'].get('class', '').split()), None)
        if found:
            question = found
            break
        descendant = parent
    fieldset = next((parent for parent in reversed(node['parents']) if parent['tag'] == 'fieldset'), None)
    legend = next((child for child in fieldset['children'] if child['tag'] == 'legend'), None) if fieldset else None
    if legend:
        question = legend
    field = {key: value for key, value in attrs.items() if key in {'id', 'name', 'type', 'value', 'min', 'max', 'step', 'maxlength', 'placeholder', 'autocomplete', 'inputmode'}}
    field.update(tag=node['tag'], stepId=node['step'], order=node['order'], required='required' in attrs, checked='checked' in attrs, label=text(label), labelId=label['key'] if label else None, question=text(question), ancestors=[parent['key'] for parent in node['parents'] if parent['key']])
    if node['tag'] == 'select':
        field['options'] = [{'value': option['attrs'].get('value', ''.join(option['text'])), 'label': text(option), 'selected': 'selected' in option['attrs']} for option, select in parser.options if select is node]
    fields.append(field)
elements = []
for node in parser.nodes:
    if not node['step'] or not node['key']:
        continue
    attrs = node['attrs']
    display = re.search(r'display\s*:\s*([^;]+)', attrs.get('style', ''))
    parent = node['parents'][-1] if node['parents'] else None
    preceding = parent['children'][:next(index for index, child in enumerate(parent['children']) if child is node)] if parent else []
    caption = text(preceding[-1]) if preceding and preceding[-1]['tag'] in {'span', 'label'} else ''
    classes = attrs.get('class', '').split()
    kind = 'helper' if 'helper-box' in classes else 'notice' if 'notice' in classes else 'heading' if node['tag'] in {'h3', 'h4'} else 'text' if node['tag'] == 'p' or {'field-hint', 'field-note'}.intersection(classes) else None
    title = next((text(child) for child in node['children'] if child['tag'] == 'strong'), '')
    elements.append({'id': node['key'], 'stepId': node['step'], 'order': node['order'], 'kind': kind, 'title': title, 'tag': node['tag'], 'display': display[1].strip() if display else '', 'hidden': 'hidden' in attrs, 'text': text(node), 'caption': caption, 'ancestors': [parent['key'] for parent in node['parents'] if parent['key']]})
print(json.dumps({'controls': fields, 'elements': elements}, ensure_ascii=False))
