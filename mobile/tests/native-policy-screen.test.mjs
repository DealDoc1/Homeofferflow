import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import {NATIVE_POLICY_DOCUMENTS as policies} from '../src/policies/web-policies.generated.mjs';
import {createNativePolicyScreen} from '../src/policies/native-policy-screen.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
const require=createRequire(import.meta.url),React=require('react'),{transformSync}=require('@babel/core'),jsx=require('@babel/plugin-transform-react-jsx');
const root=new URL('../../',import.meta.url),app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
function host(props={}){
 let cursor=0,jobs=[];const slots=[],effects=new Map(),nodes=[],updates=[];
 const api={...React,useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=initial;return[slots[i],next=>{updates.push(next);slots[i]=next;}];},useRef:v=>{const i=cursor++;return slots[i]||(slots[i]={current:v});},useEffect:(fn,deps)=>{const i=cursor++,old=effects.get(i);if(!old||deps.some((v,j)=>old.deps[j]!==v))jobs.push(()=>{old?.cleanup?.();effects.set(i,{deps,cleanup:fn()});});}};
 const Component=createNativePolicyScreen({React:api,colors,...Object.fromEntries(['SafeAreaView','ScrollView','View','Text','Pressable'].map(name=>[name,name]))});
 const walk=node=>{if(!node||typeof node!=='object')return;if(Array.isArray(node))return node.forEach(walk);nodes.push(node);walk(node.props.children);};
 const ui={props:{onBack(){},onNavigate(){},...props},nodes,updates,render(next){if(next)ui.props={...ui.props,...next};cursor=0;nodes.length=0;ui.tree=Component(ui.props);walk(ui.tree);const batch=jobs;jobs=[];batch.forEach(fn=>fn());return ui;},button:label=>nodes.find(n=>n.props.accessibilityLabel===label),link:(label,type)=>nodes.find(n=>n.type==='Text'&&n.props.accessibilityRole==='link'&&n.props.children===label&&(!type||n.props.accessibilityHint.includes(type))),text:()=>nodes.flatMap(n=>typeof n.props.children==='string'?[n.props.children]:[]).join(' '),unmount(){for(const e of effects.values())e.cleanup?.();}};
 return ui.render();
}
test('generated content is immutable and exactly matches visible policy text, version, emphasis and source hashes for all four pages',()=>{
 const check=spawnSync('python3',['scripts/build_native_policies.py','--check'],{cwd:root,encoding:'utf8'});assert.equal(check.status,0,check.stderr);
 const scan=String.raw`from html.parser import HTMLParser
from pathlib import Path
import json,re
class Text(HTMLParser):
 def __init__(self):super().__init__();self.depth=0;self.parts=[]
 def handle_starttag(self,tag,attrs):
  if tag=='section' and dict(attrs).get('class')=='card':self.depth+=1
  elif tag=='footer':self.depth+=1
 def handle_endtag(self,tag):
  if tag in {'section','footer'}:self.depth-=1
 def handle_data(self,data):
  if self.depth:self.parts.append(data)
result={}
for name in ['privacy.html','terms.html','disclaimer.html','esign-consent.html']:
 p=Text();p.feed(Path(name).read_text());result[name]=re.sub(r'\s+',' ',''.join(p.parts)).strip()
print(json.dumps(result))`;
 const scanned=spawnSync('python3',['-c',scan],{cwd:root,encoding:'utf8'});assert.equal(scanned.status,0,scanned.stderr);const expected=JSON.parse(scanned.stdout);
 for(const[id,policy]of Object.entries(policies)){
  const source=readFileSync(new URL(policy.source,root),'utf8');assert.equal(policy.sourceSha256,createHash('sha256').update(source).digest('hex'));assert.equal(policy.blocks.map(b=>b.runs.map(r=>r.text).join('')).join(' ').replace(/\s+/g,' ').trim(),expected[policy.source]);
  const ui=host({policyId:id});assert.ok(ui.text().includes('Version 3.1'));assert.ok(ui.button('Back to HomeOfferFlow'));assert.ok(policy.blocks.some(b=>b.runs.some(r=>r.bold)));assert.throws(()=>policy.blocks[0].runs[0].text='Changed');
  assert.ok(ui.nodes.filter(n=>n.props.accessibilityRole==='header').every(n=>n.props.style.color===colors.ink));
 }
});
test('related policies navigate natively and E-Sign reading has no acceptance or signature action',async()=>{
 const changes=[],emails=[],ui=host({policyId:'privacy',onNavigate:id=>changes.push(id),onOpenEmail:async url=>emails.push(url)});assert.equal(emails.length,0);await ui.link('Terms of Service').props.onPress();assert.deepEqual(changes,['terms']);assert.equal(emails.length,0);
 ui.render({policyId:'esign'});assert.ok(ui.link('support@homeofferflow.com','email draft'));assert.equal(ui.nodes.some(n=>n.props.accessibilityRole==='checkbox'),false);assert.doesNotMatch(ui.text(),/Agree & Finish/);assert.equal(emails.length,0);
});
test('email contact is explicit, single-flight and failure is sanitized; closing or switching policy ignores stale callbacks',async()=>{
 let release,calls=0,back=0;const pending=new Promise((_,reject)=>release=reject),ui=host({onOpenEmail:()=>{calls++;return pending;},onBack:()=>back++});const link=ui.link('support@homeofferflow.com','email draft'),first=link.props.onPress();await link.props.onPress();assert.equal(calls,1);ui.button('Back to HomeOfferFlow').props.onPress();assert.equal(back,1);const before=ui.updates.length;release(Error('PRIVATE'));await first;assert.equal(ui.updates.length,before);await link.props.onPress();assert.equal(calls,1);
 const failed=host({onOpenEmail:async()=>{throw Error('SECRET');}});await failed.link('support@homeofferflow.com','email draft').props.onPress();failed.render();assert.match(failed.text(),/email app could not be opened/);assert.doesNotMatch(failed.text(),/SECRET/);
 const old=failed.link('Terms of Service');failed.render({policyId:'terms'});await old.props.onPress();assert.ok(failed.text().includes('Terms of Service'));
});
test('unknown policy IDs remain navigable and cannot expose object prototype members',()=>{
 for(const policyId of ['invalid','toString','__proto__']){const ui=host({policyId});assert.match(ui.text(),/Policy unavailable/);assert.ok(ui.button('Back to HomeOfferFlow'));}
});
test('actual root policy action opens a modal for signed-out and signed-in users without replacing workspace or using a browser',()=>{
 const source=transformSync(app.slice(app.indexOf('  const openPrivacyPolicyPage = useCallback'),app.indexOf('  const openAccountDeletionRequestEmail = useCallback'))+'\n({openPrivacyPolicyPage,closePolicyPage,policyModal});',{babelrc:false,configFile:false,plugins:[[jsx,{runtime:'classic'}]]}).code;
 let page=null;const execute=()=>vm.runInNewContext(source,{React,useCallback:fn=>fn,setPolicyPage:v=>page=v,policyPage:page,Modal:'Modal',NativePolicyScreen:'NativePolicyScreen',Linking:{openURL(){throw Error('No email tap made');}}});let state=execute();assert.equal(state.policyModal.props.visible,false);state.openPrivacyPolicyPage();assert.equal(page,'privacy');state=execute();assert.equal(state.policyModal.props.visible,true);assert.equal(state.policyModal.props.children.props.policyId,'privacy');state.policyModal.props.onRequestClose();assert.equal(page,null);
 assert.doesNotMatch(app,/await openPrivacyPolicy\(Linking\)|if\s*\(policyPage\).*return/);assert.match(app,/if \(!session\) return <><SignInScreen[\s\S]*?\{registrationModal\}\{policyModal\}/);assert.match(app,/<WorkspaceScreen[\s\S]*?\{policyModal\}[\s\S]*?Workspace privacy cover/);
});

test('policy extraction rejects unreviewed links or markup and retains inline emphasis',()=>{
 const source=String.raw`import sys,json
sys.path.insert(0,'scripts')
from build_native_policies import destination,extract,runs
for href in ['javascript:alert(1)','https://example.test/','mailto:other@example.test','mailto:support@homeofferflow.com?cc=other@example.test','mailto:support@homeofferflow.com?subject=one%0Atwo']:
 try:destination(href)
 except ValueError:pass
 else:raise AssertionError('Unsupported destination accepted')
try:extract('<section class="card"><h1>Test</h1><div class="updated">v1</div><script>hidden</script></section>','fixture')
except ValueError:pass
else:raise AssertionError('Unmapped markup accepted')
assert runs({'tag':'em','attrs':{},'content':['Emphasis']})==[{'text':'Emphasis','italic':True}]
print('ok')`;
 const result=spawnSync('python3',['-c',source],{cwd:root,encoding:'utf8'});assert.equal(result.status,0,result.stderr);
});
