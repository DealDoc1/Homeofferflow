#!/usr/bin/env python3
"""Derive support field labels/options from the existing website modal."""
import json
from pathlib import Path
import sys
from build_native_representation_questions import Parser, content
ROOT=Path(__file__).resolve().parents[1]
OUTPUT=ROOT/'mobile/src/support/web-support-fields.generated.mjs'
STRUCTURED={'useful':'aiFeedbackUseful','concern':'aiFeedbackConcern','missing':'aiFeedbackMissing','disclaimer':'aiFeedbackDisclaimer','overclaiming':'aiFeedbackOverclaiming','disposition':'aiFeedbackDisposition'}

def build():
    source=(ROOT/'index.html').read_text()
    markup=source[source.index('<div class="feedback-modal" id="feedbackModal"'):source.index('<div class="wizard-overlay" id="wizardOverlay"')]
    parser=Parser();parser.feed(markup)
    def node(id):
        matches=[n for n in parser.nodes if n['attrs'].get('id')==id]
        if len(matches)!=1:raise ValueError('Support field boundary changed: '+id)
        return matches[0]
    def options(id):
        parent=node(id)
        return [{'value':n['attrs']['value'],'label':content(n)} for n in parser.nodes if n['tag']=='option' and any(p is parent for p in n['parents']) and n['attrs'].get('value')]
    def label(id):return next(content(n) for n in parser.nodes if n['tag']=='label' and n['attrs'].get('for')==id)
    checkbox=node('aiFeedbackAnonymized')
    value={'topics':options('feedbackIssueType'),'transactions':options('missingFormTransaction'),'scenarios':options('aiFeedbackScenario'),'anonymizedLabel':content(next(n for n in reversed(checkbox['parents']) if n['tag']=='label')),'privacyNote':content(next(n for n in parser.nodes if n['attrs'].get('class')=='feedback-privacy-note')),'structured':[{ 'name':key,'label':label(id),'options':options(id) if node(id)['tag']=='select' else [],'placeholder':node(id)['attrs'].get('placeholder','')} for key,id in STRUCTURED.items()]}
    return '// Generated from canonical website support fields; run scripts/build_native_support_fields.py.\nexport const WEB_SUPPORT_FIELDS='+json.dumps(value,ensure_ascii=False,indent=2)+';\n'

if __name__=='__main__':
    value=build()
    if '--check' in sys.argv:
        if not OUTPUT.exists() or OUTPUT.read_text()!=value:raise SystemExit('Native support fields are stale.')
        print('Native support fields match the canonical website.')
    else:OUTPUT.write_text(value)
