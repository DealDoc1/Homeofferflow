import test from'node:test';
import assert from'node:assert/strict';
import{readFileSync}from'node:fs';
import{createHash}from'node:crypto';
import{spawnSync}from'node:child_process';
import{createRequire}from'node:module';
import vm from'node:vm';
import{SIGN_IN_HELP as help}from'../src/help/sign-in-help.generated.mjs';
import{helpHost}from'./helpers/native-sign-in-help-host.mjs';
const root=new URL('../../',import.meta.url),require=createRequire(import.meta.url),React=require('react'),{transformSync}=require('@babel/core'),jsx=require('@babel/plugin-transform-react-jsx'),app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
test('native and static help stay in sync with reviewed public content and have no active remote dependencies',()=>{
 const r=spawnSync('python3',['scripts/build_native_sign_in_help.py','--check'],{cwd:root,encoding:'utf8'});assert.equal(r.status,0,r.stderr);
 const source=readFileSync(new URL('assets/sign-in-help.json',root));assert.equal(help.sourceSha256,createHash('sha256').update(source).digest('hex'));assert.throws(()=>help.sections[0].paragraphs.push('changed'));
 const ui=helpHost(),html=readFileSync(new URL('support.html',root),'utf8');for(const section of help.sections){assert.ok(ui.text.includes(section.title));for(const p of section.paragraphs){assert.ok(ui.text.includes(p));assert.ok(html.includes(p.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')));}}
 assert.doesNotMatch(html,/<script|<iframe|<form|<input|https?:\/\/[^"\s]+\.(?:js|css)/i);assert.match(html,/href="\/privacy.html"/);
});
test('help reading has no side effects and contact requires an explicit draft action with private-data guidance',async()=>{
 const opened=[],ui=helpHost({onOpenEmail:async url=>opened.push(url)});assert.deepEqual(opened,[]);assert.ok(ui.text.includes('same device'));assert.ok(ui.text.includes('sign-in link does not create a new account'));
 assert.ok(ui.nodes.filter(n=>n.props.selectable||n.props.accessibilityRole==='header').every(n=>n.props.style.color==='#ffffff'));assert.ok(ui.button('Back to HomeOfferFlow'));assert.ok(ui.button('Read Privacy Policy'));
 await ui.button('Open a support email draft').props.onPress();assert.deepEqual(opened,[help.emailUrl]);const url=new URL(opened[0]);assert.equal(url.protocol,'mailto:');assert.equal(url.pathname,'support@homeofferflow.com');assert.deepEqual([...url.searchParams.keys()],['subject','body']);assert.equal(url.searchParams.get('subject'),'HomeOfferFlow sign-in help');assert.match(url.searchParams.get('body'),/\n\n/);assert.doesNotMatch(url.searchParams.get('body'),/\\n/);assert.match(url.searchParams.get('body'),/Do not include passwords/);
});
test('email draft failures are sanitized and the support address remains selectable without an email app',async()=>{
 const ui=helpHost({onOpenEmail:async()=>{throw Error('PRIVATE TOKEN');}});await ui.button('Open a support email draft').props.onPress();ui.render();assert.match(ui.text,/email app could not be opened/);assert.doesNotMatch(ui.text,/PRIVATE TOKEN/);assert.ok(ui.nodes.some(n=>n.props.selectable&&n.props.children==='support@homeofferflow.com'));assert.equal(ui.button('Open a support email draft').props.disabled,false);
});
test('draft action is single-flight; Back, native Privacy and unmount suppress late callbacks',async()=>{
 for(const action of ['Back to HomeOfferFlow','Read Privacy Policy','unmount']){let reject,calls=0,back=0,privacy=0;const pending=new Promise((_,r)=>reject=r),ui=helpHost({onOpenEmail:()=>{calls++;return pending;},onBack:()=>back++,onPrivacy:()=>privacy++});const button=ui.button('Open a support email draft'),first=button.props.onPress();await button.props.onPress();assert.equal(calls,1);ui.render();assert.equal(ui.button('Open a support email draft').props.disabled,true);if(action==='unmount')ui.unmount();else ui.button(action).props.onPress();const before=ui.updates.length;reject(Error('late private data'));await first;assert.equal(ui.updates.length,before);await button.props.onPress();assert.equal(calls,1);assert.equal(back,action==='Back to HomeOfferFlow'?1:0);assert.equal(privacy,action==='Read Privacy Policy'?1:0);}
});
test('actual root opens help and privacy inside its shared overlay, without requesting a sign-in email or web navigation',()=>{
 const slice=app.slice(app.indexOf('  const openPrivacyPolicyPage = useCallback'),app.indexOf('  const openAccountDeletionRequestEmail = useCallback'));
 const open=app.split('\n').find(l=>l.includes('const openSignInSupportPage = useCallback'));
 const compiled=transformSync(slice+'\n'+open+'\n({openSignInSupportPage,policyModal});',{babelrc:false,configFile:false,plugins:[[jsx,{runtime:'classic'}]]}).code;
 let page=null;const emails=[],render=()=>vm.runInNewContext(compiled,{React,useCallback:fn=>fn,setPolicyPage:v=>page=v,policyPage:page,Modal:'Modal',NativeSignInHelpScreen:'NativeSignInHelpScreen',NativePolicyScreen:'NativePolicyScreen',Linking:{openURL:u=>emails.push(u)}});
 let state=render();assert.equal(state.policyModal.props.visible,false);state.openSignInSupportPage();assert.equal(page,'signin_help');state=render();const screen=state.policyModal.props.children;assert.equal(screen.type,'NativeSignInHelpScreen');assert.deepEqual(emails,[]);screen.props.onPrivacy();assert.equal(page,'privacy');assert.equal(render().policyModal.props.children.type,'NativePolicyScreen');state.policyModal.props.onRequestClose();assert.equal(page,null);
 assert.match(app,/if \(!session && demoMode\) return <><SampleWorkspaceScreen/);assert.match(app,/if \(!session\) return <><SignInScreen[\s\S]*?\{registrationModal\}\{policyModal\}/);assert.doesNotMatch(app,/await openSignInSupport\(Linking\)/);
});
