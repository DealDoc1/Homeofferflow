#!/usr/bin/env python3
"""Generate native question metadata and exact conditional rules from web dialogs."""
from html.parser import HTMLParser
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT=Path(__file__).resolve().parents[1]
OUTPUT=ROOT/'mobile/src/representation/web-representation-questions.generated.mjs'
VOID={'input','br','hr','img','meta','link'}
class Parser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.nodes=[];self.stack=[]
    def handle_starttag(self,tag,attrs):
        node={'tag':tag,'attrs':dict(attrs),'content':[],'parents':list(self.stack)}
        if self.stack:self.stack[-1]['content'].append(node)
        self.nodes.append(node)
        if tag not in VOID:self.stack.append(node)
    def handle_endtag(self,tag):
        for index in range(len(self.stack)-1,-1,-1):
            if self.stack[index]['tag']==tag:self.stack=self.stack[:index];break
    def handle_data(self,data):
        if self.stack:self.stack[-1]['content'].append(data)

def content(node,skip=()):
    return ' '.join(' '.join(part if isinstance(part,str) else content(part,skip) for part in node['content'] if isinstance(part,str) or part['tag'] not in skip).split())

def extract(source):
    forms={};rules={}
    for code in ('1507','1501'):
        block=re.search(r'<script id="hof-txr'+code+r'-drafts-v1">([\s\S]*?)</script>',source).group(1)
        opener='openDraftDialog' if code=='1507' else 'openLongDraftDialog'
        template=re.search(r'function '+opener+r'\(source\) \{[\s\S]*?modal.innerHTML = `([\s\S]*?)`;',block).group(1)
        if code=='1507':rule=re.search(r'function syncServiceQuestions\(\) \{[\s\S]*?\n    \}',block).group(0)+'\n    syncServiceQuestions();'
        else:rule="const retainer = modal.querySelector('[name=\"retainerAmount\"]');\n    "+re.search(r'const syncRetainer = \(\) => \{[\s\S]*?\n    \};',block).group(0)+'\n    syncRetainer();'
        parser=Parser();parser.feed(template);fields={}
        for node in parser.nodes:
            if node['tag'] not in {'input','select','textarea'}:continue
            attrs=node['attrs'];name=attrs.get('name');label=next((p for p in reversed(node['parents']) if p['tag']=='label'),None)
            if not name or not label:raise ValueError('Every representation input needs a named label.')
            kind=attrs.get('type','text') if node['tag']=='input' else node['tag']
            field={'name':name,'type':kind,'label':content(label,{'input','select','textarea','small'}),'required':'required' in attrs,'maxLength':int(attrs['maxlength']) if attrs.get('maxlength') else None,'placeholder':attrs.get('placeholder',''),'inputMode':attrs.get('inputmode',''),'container':label['attrs'].get('id'),'fullService':'data-txr1507-full-services' in label['attrs'],'help':' '.join(content(n) for n in parser.nodes if n['tag']=='small' and any(parent is label for parent in n['parents'])),'initialValue':attrs.get('value','') if kind!='radio' else ''}
            if kind=='radio':
                option={'value':attrs['value'],'label':field['label']}
                if name not in fields:
                    field['label']=next((content(child) for p in reversed(node['parents']) for child in p['content'] if isinstance(child,dict) and child['tag']=='span'),'Choose one')
                    field['options']=[];fields[name]=field
                fields[name]['options'].append(option);fields[name]['required']|=field['required'];continue
            if kind=='select':field['options']=[{'value':n['attrs'].get('value',''),'label':content(n)} for n in parser.nodes if n['tag']=='option' and any(parent is node for parent in n['parents'])]
            fields[name]=field
        containers={n['attrs']['id']:{'hidden':'display:none' in n['attrs'].get('style','').replace(' ','')} for n in parser.nodes if n['attrs'].get('id')}
        forms['TXR-'+code]={'title':next(content(n) for n in parser.nodes if n['tag']=='h3'),'fields':list(fields.values()),'containers':containers,'notices':[{'id':n['attrs']['id'],'text':content(n)} for n in parser.nodes if n['tag']=='p' and n['attrs'].get('id')],'sourceSha256':hashlib.sha256((template+rule).encode()).hexdigest()};rules[code]=rule
    return '// Generated from canonical representation dialogs in index.html; do not edit.\nexport const WEB_REPRESENTATION_FORMS = '+json.dumps(forms,ensure_ascii=False,indent=2)+';\nexport function applyWebRepresentationConditions(formCode,{modal}){\n'+''.join('  if(formCode==="TXR-'+code+'"){\n    '+rules[code]+'\n    return;\n  }\n' for code in ('1507','1501'))+'  throw new Error("Choose a supported representation agreement.");\n}\n'

if __name__=='__main__':
    value=extract((ROOT/'index.html').read_text())
    if '--check' in sys.argv:
        if OUTPUT.read_text()!=value:raise SystemExit('Native representation questions differ from the website.')
    else:OUTPUT.write_text(value)
