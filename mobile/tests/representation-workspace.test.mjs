import test from 'node:test';
import assert from 'node:assert/strict';
import {representationWorkspaceHost as render} from './helpers/representation-workspace-host.mjs';
import {owner,sourceId,requestId,interviewValues} from './helpers/representation-fixtures.mjs';
import {createRepresentationInterviewModel} from '../src/representation/representation-interview-model.mjs';
const gate=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
function fixture(overrides={}){
 const calls=[];let current=true,model=null;const sources=['TXR-1507','TXR-1501'].map(formCode=>({id:sourceId,formCode,revision:'source-v1'}));
 const session={userId:owner,isCurrent:()=>current,loadSources:async()=>{calls.push('catalog');return sources;},recover:async code=>{calls.push(['recover',code]);return {kind:'none'};},createInterview:code=>{calls.push(['model',code]);model=createRepresentationInterviewModel({formCode:code,userId:owner});return model;},getSource:()=>sources.find(s=>s.formCode===model.formCode),createAddressLookup:()=>({fixture:true}),save:async answers=>{calls.push(['save',answers]);return receipt(model.formCode);},dispose:()=>{calls.push('dispose');current=false;model?.dispose();},...overrides};
 return {session,calls,setCurrent:value=>current=value};
}
const receipt=(formCode='TXR-1507')=>({requestId,agreement:{id:sourceId,userId:owner,sourceId,formCode,status:'draft',version:'saved-v1'}});
test('chooser displays source titles and approved availability without automatically creating or saving',async()=>{
 const f=fixture(),ui=render({session:f.session,onClose(){}});assert.match(ui.text,/Representation agreement/);assert.equal(ui.button('Choose TXR-1507').props.disabled,true);await ui.flush();assert.match(ui.text,/Straightforward representation agreement/);assert.match(ui.text,/Detailed representation agreement/);assert.equal(ui.button('Choose TXR-1501').props.disabled,false);assert.deepEqual(f.calls,['catalog']);assert.ok(ui.nodes.filter(n=>n.type==='Text').every(n=>n.props.style.color));
});
test('each available choice checks recovery before constructing the exact source interview and adapters',async()=>{
 for(const code of ['TXR-1507','TXR-1501']){const f=fixture(),ui=render({session:f.session,onClose(){}});await ui.flush();await ui.button(`Choose ${code}`).props.onPress();ui.render();const screen=ui.interview();assert.equal(screen.props.model.formCode,code);assert.equal(screen.props.userId,owner);assert.equal(screen.props.sourceId,sourceId);assert.equal(screen.props.sourceRevision,'source-v1');assert.equal(screen.props.addressLookup.fixture,true);assert.deepEqual(f.calls,['catalog',['recover',code],['model',code]]);assert.equal(screen.props.model.getValues().clientOne,'');}
});
test('recovered saved agreements open only on explicit action without new models, sends or acknowledgment',async()=>{
 const f=fixture({recover:async()=>({...receipt(),kind:'saved_agreement'})});let opened;const ui=render({session:f.session,onClose(){},onOpenSaved:async(value,guards)=>{assert.equal(guards.isCurrent(),true);opened=value;}});await ui.flush();await ui.button('Choose TXR-1507').props.onPress();ui.render();assert.match(ui.text,/Your last save was recovered/);assert.equal(opened,undefined);await ui.button('Open saved agreement').props.onPress();await ui.flush();assert.equal(opened.agreement.id,sourceId);assert.deepEqual(f.calls,['catalog']);assert.equal(ui.interview(),undefined);
});
test('catalog failure and unavailable sources still permit read-only last-save recovery and never a new interview',async()=>{
 for(const loadSources of [async()=>{throw Error('PRIVATE');},async()=>[]]){const f=fixture({loadSources,recover:async()=>({...receipt(),kind:'saved_agreement'})}),ui=render({session:f.session,onClose(){},onOpenSaved:async()=>{}});await ui.flush();assert.doesNotMatch(ui.text,/PRIVATE/);assert.equal(ui.button('Choose TXR-1507').props.disabled,true);await ui.button('Choose TXR-1507').props.onPress();assert.deepEqual(f.calls,[]);await ui.button('Check last save for TXR-1507').props.onPress();ui.render();assert.match(ui.text,/last save was recovered/);}
});
test('failed recovery prevents creation; not-found keeps same-request explanation and allows deliberate retry',async()=>{
 let attempts=0;const f=fixture({recover:async()=>{if(++attempts===1)throw Error('PRIVATE');return {kind:'not_found',requestId};}}),ui=render({session:f.session,onClose(){}});await ui.flush();await ui.button('Choose TXR-1507').props.onPress();ui.render();assert.match(ui.text,/last save could not be checked/);assert.doesNotMatch(ui.text,/PRIVATE/);assert.equal(ui.interview(),undefined);await ui.button('Check last save for TXR-1507').props.onPress();ui.render();assert.match(ui.text,/same save reference/);await ui.button('Choose TXR-1507').props.onPress();ui.render();assert.ok(ui.interview());assert.equal(attempts,3);
});
test('synchronous selection lock blocks duplicates, other-form choices and hardware close while checking',async()=>{
 const pending=gate(),f=fixture({recover:()=>pending.promise});let closed=0;const ui=render({session:f.session,onClose:()=>closed++});await ui.flush();const work=ui.button('Choose TXR-1507').props.onPress();await ui.button('Choose TXR-1501').props.onPress();ui.back();assert.equal(closed,0);pending.resolve({kind:'none'});await work;ui.render();assert.equal(ui.interview().props.model.formCode,'TXR-1507');assert.equal(f.calls.filter(c=>Array.isArray(c)&&c[0]==='model').length,1);
});
test('replaced account/session and unmounted screens suppress late catalog and recovery results and stale writes',async()=>{
 const catalog=gate(),a=fixture({loadSources:()=>catalog.promise}),b=fixture(),ui=render({session:a.session,onClose(){}});ui.render({session:b.session});await ui.flush();const before=ui.updates.length;catalog.resolve([{formCode:'PRIVATE'}]);await ui.flush();assert.equal(ui.updates.length,before);assert.ok(a.calls.includes('dispose'));assert.doesNotMatch(ui.text,/PRIVATE/);
 await ui.button('Choose TXR-1507').props.onPress();ui.render();const old=ui.interview().props;ui.unmount();await assert.rejects(old.onSave({}));assert.equal(b.calls.some(c=>Array.isArray(c)&&c[0]==='save'),false);
 const pending=gate(),c=fixture({recover:()=>pending.promise}),later=render({session:c.session,onClose(){}});await later.flush();const work=later.button('Choose TXR-1507').props.onPress();c.setCurrent(false);pending.resolve({kind:'none'});await work;later.render();assert.equal(later.nodes.length,0);assert.equal(c.calls.some(c=>Array.isArray(c)&&c[0]==='model'),false);
});
test('dirty close requires native confirmation, cancel preserves answers and discard keeps remote state untouched',async()=>{
 const f=fixture();let closed=0;const ui=render({session:f.session,onClose:()=>closed++});await ui.flush();await ui.button('Choose TXR-1507').props.onPress();ui.render();const screen=ui.interview().props;screen.model.set('clientOne','Unsaved client');screen.onClose();screen.onClose();assert.equal(ui.alerts.length,1);assert.equal(closed,0);ui.alerts[0][2][0].onPress();assert.equal(screen.model.getValues().clientOne,'Unsaved client');screen.onClose();ui.alerts[1][2][1].onPress();assert.equal(closed,1);assert.equal(f.calls.some(c=>Array.isArray(c)&&c[0]==='save'),false);assert.throws(()=>screen.model.getValues(),/closed/);
});
test('saved interview closes without misleading unsaved warning and delegates explicit saved review without acknowledgment',async()=>{
 const f=fixture();let closed=0,opened;const ui=render({session:f.session,onClose:()=>closed++,onOpenSaved:async value=>opened=value});await ui.flush();await ui.button('Choose TXR-1507').props.onPress();ui.render();const screen=ui.interview().props;for(const [key,value] of Object.entries(interviewValues))if(Object.hasOwn(screen.model.getValues(),key))screen.model.set(key,value);const saved=await screen.onSave(screen.model.collect());assert.equal(opened,undefined);await screen.onSaved(saved);assert.equal(opened.agreement.id,sourceId);screen.onClose();assert.equal(closed,1);assert.equal(ui.alerts.length,0);
});
test('React effect replay keeps the same owned session alive, whereas final unmount disposes it',async()=>{
 const f=fixture(),ui=render({session:f.session,onClose(){}});ui.replay();await ui.flush();assert.equal(f.session.isCurrent(),true);assert.equal(f.calls.includes('dispose'),false);ui.unmount();await Promise.resolve();assert.ok(f.calls.includes('dispose'));
});
test('saved-open failure remains recoverable and duplicate open and Back stay locked while navigating',async()=>{
 const pending=gate(),f=fixture({recover:async()=>({...receipt(),kind:'saved_agreement'})});let attempts=0,closed=0;const ui=render({session:f.session,onClose:()=>closed++,onOpenSaved:async()=>{if(++attempts===1)return pending.promise;}});await ui.flush();await ui.button('Check last save for TXR-1507').props.onPress();ui.render();const first=ui.button('Open saved agreement').props.onPress();await ui.button('Open saved agreement').props.onPress();ui.back();assert.equal(closed,0);assert.equal(attempts,1);pending.reject(Error('PRIVATE'));await first;await ui.flush();assert.match(ui.text,/saved agreement could not be opened/);assert.doesNotMatch(ui.text,/PRIVATE/);await ui.button('Open saved agreement').props.onPress();await ui.flush();assert.equal(attempts,2);
});
test('stale discard confirmation cannot close a replacement account or save its abandoned entries',async()=>{
 const a=fixture(),b=fixture();let closed=0;const ui=render({session:a.session,onClose:()=>closed++});await ui.flush();await ui.button('Choose TXR-1507').props.onPress();ui.render();const old=ui.interview().props;old.model.set('clientOne','Abandoned');old.onClose();ui.render({session:b.session});await ui.flush();ui.alerts[0][2][1].onPress();assert.equal(closed,0);await assert.rejects(old.onSave({}));assert.equal(b.session.isCurrent(),true);
});

test('internal native review preserves the owner session and returns to saved state without remounting an editable duplicate',async()=>{
 let disposed=0;const created=[],f=fixture({createDocumentReview:(input,preview)=>{created.push(input);return {getSnapshot:()=>({busy:false,recoveryAcknowledged:true}),dispose:()=>disposed++};}}),ui=render({session:f.session,onClose(){},preview:async()=>({opened:true})});await ui.flush();await ui.button('Choose TXR-1507').props.onPress();ui.render();const screen=ui.interview().props;for(const [key,value] of Object.entries(interviewValues))if(Object.hasOwn(screen.model.getValues(),key))screen.model.set(key,value);const saved=await screen.onSave(screen.model.collect());await screen.onSaved(saved);ui.render();let review=ui.nodes.find(n=>n.type==='DocumentReviewScreen');assert.ok(review);assert.equal(f.calls.includes('dispose'),false);review.props.onBack();ui.render();assert.equal(disposed,1);assert.equal(ui.interview(),undefined);assert.match(ui.text,/saved agreement is available/);await ui.button('Open saved agreement').props.onPress();await ui.flush();assert.equal(created.length,2);assert.equal(created[1].requestId,null);assert.equal(f.calls.filter(c=>Array.isArray(c)&&c[0]==='save').length,1);
});

test('an explicit saved ID bypasses new-source selection and opens its owned native document review read-only',async()=>{
 let reviewed;const saved={...receipt(),kind:'saved_agreement',requestId:null};
 const f=fixture({openSavedAgreement:async id=>{assert.equal(id,sourceId);return saved;},createDocumentReview:(input,preview)=>{reviewed=input;assert.equal(typeof preview,'function');return {getSnapshot:()=>({busy:false}),dispose(){}};}});
 const ui=render({session:f.session,initialAgreementId:sourceId,onClose(){},preview:async()=>({opened:true})});assert.match(ui.text,/Opening saved agreement/);await ui.flush();
 assert.equal(ui.nodes.find(n=>n.type==='DocumentReviewScreen').props.review.getSnapshot().busy,false);assert.deepEqual(reviewed,{agreementId:sourceId,requestId:null});assert.deepEqual(f.calls,[]);assert.equal(ui.interview(),undefined);
});
test('tracked saved IDs reopen delivery status/recovery without a create or send',async()=>{
 let input;const f=fixture({createDocumentReview:()=>{throw Error('tracked requests use delivery review');},openSavedAgreement:async()=>({...receipt(),kind:'saved_delivery',requestId:null}),createDeliveryReview:value=>{input=value;return {getSnapshot:()=>({busy:false}),dispose(){}};}});
 const ui=render({session:f.session,initialAgreementId:sourceId,onClose(){},preview:async()=>({opened:true})});await ui.flush();assert.ok(ui.nodes.find(n=>n.type==='DeliveryReviewScreen'));assert.deepEqual(input,{agreementId:sourceId,requestId:null});assert.deepEqual(f.calls,[]);
});
test('failed or mismatched saved-ID reads offer Retry and Back without falling into a new agreement',async()=>{
 for(const bad of [null,{...receipt(),kind:'saved_agreement',requestId:null,agreement:{...receipt().agreement,id:requestId}}]){
  let reads=0;const f=fixture({openSavedAgreement:async()=>{reads++;if(bad===null)throw Error('fixture unavailable');return bad;}});
  const ui=render({session:f.session,initialAgreementId:sourceId,onClose(){}});await ui.flush();assert.match(ui.text,/Nothing was sent or changed/);assert.equal(ui.button('Choose TXR-1507'),undefined);assert.ok(ui.button('Retry saved agreement'));assert.equal(ui.button('Back to your workspace').props.disabled,false);ui.button('Retry saved agreement').props.onPress();await ui.flush();await ui.flush();assert.equal(reads,2);assert.deepEqual(f.calls,[]);
 }
});
test('a saved-ID response after account change or unmount cannot open another account document',async()=>{
 for(const end of ['account','unmount']){const deferred=gate();let opened=0;const f=fixture({openSavedAgreement:()=>deferred.promise,createDocumentReview:()=>{opened++;throw Error('must not open');}});const ui=render({session:f.session,initialAgreementId:sourceId,onClose(){},preview:async()=>({opened:true})});if(end==='account')f.setCurrent(false);else ui.unmount();deferred.resolve({...receipt(),kind:'saved_agreement',requestId:null});await ui.flush();assert.equal(opened,0);assert.equal(ui.interview(),undefined);}
});
