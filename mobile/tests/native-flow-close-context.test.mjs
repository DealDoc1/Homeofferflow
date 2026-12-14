import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
const code=app.slice(app.indexOf('  const closeNativeOffer=useCallback'),app.indexOf('  useEffect(()=>{\n    iabsPickerCacheCleanupRef.current'))+'\ncloseNativeOffer;';
function fixture(kind='listing') {
  const calls=[],flow={kind,account:{userId:'qa-owner',accountEpoch:1},flow:{dispose:()=>calls.push('dispose')}};
  const ref={current:flow},cleanup={current:Promise.resolve(true)};
  const context={useCallback:fn=>fn,nativeFlowRef:ref,nativeOfferCacheCleanupRef:cleanup,
    setNativeFlow:value=>calls.push(['render',value]),setRefreshVersion:()=>calls.push('refresh'),
    clearNativeDocumentCaches:async()=>{calls.push('cleanup');return true;}};
  return {flow,ref,cleanup,calls,close:vm.runInNewContext(code,context)};
}
test('a close captured by an earlier screen cannot affect a newer workflow in the same account',async()=>{
  const f=fixture(),old=f.flow,newer={...old,flow:{dispose:()=>f.calls.push('disposed-newer')}};
  const closeOld=()=>f.close(old);f.ref.current=newer;
  assert.equal(closeOld(),false);await f.cleanup.current;
  assert.equal(f.ref.current,newer);assert.deepEqual(f.calls,[]);
});
test('a matched screen closes once and serializes private cleanup before reentry',async()=>{
  const f=fixture();let release;
  f.cleanup.current=new Promise(resolve=>{release=resolve;});
  assert.equal(f.close(f.flow),true);assert.equal(f.ref.current,null);
  assert.equal(f.close(f.flow),false);assert.equal(f.calls.filter(x=>x==='dispose').length,1);
  assert.equal(f.calls.includes('cleanup'),false);release(true);
  assert.equal(await f.cleanup.current,true);assert.equal(f.calls.filter(x=>x==='cleanup').length,1);
  assert.equal(f.calls.filter(x=>x==='refresh').length,1);
});
test('account-change force close retains cleanup while support close avoids a workspace refresh',async()=>{
  const f=fixture('support');assert.equal(f.close(),true);await f.cleanup.current;
  assert.equal(f.ref.current,null);assert.equal(f.calls.includes('dispose'),true);
  assert.equal(f.calls.includes('cleanup'),true);assert.equal(f.calls.includes('refresh'),false);
  const empty=fixture();empty.ref.current=null;empty.close();await empty.cleanup.current;
  assert.equal(empty.calls.includes('cleanup'),true);
});
test('all rendered document/support close callbacks capture their owning context',()=>{
  assert.doesNotMatch(app,/onClose=\{closeNativeOffer\}/);
  assert.equal(app.match(/onClose=\{\(\)=>closeNativeOffer\(nativeFlow\)\}/g)?.length,10);
});
test('an obsolete support modal dismissal cannot request closure of a later support session',()=>{
  const line=app.split('\n').find(line=>line.includes('onRequestClose=')&&line.includes('supportCloseRequestRef.current'));
  const callback=line.match(/onRequestClose=\{(.+)\}>/)[1];
  let requests=0;const owner={kind:'support'},ref={current:owner};
  const close=vm.runInNewContext(`(${callback})`,{nativeFlow:owner,nativeFlowRef:ref,supportCloseRequestRef:{current:()=>requests++}});
  close();assert.equal(requests,1);ref.current={kind:'support'};
  close();assert.equal(requests,1);
});
test('null or obsolete contexts never schedule cleanup against a replacement account',async()=>{
  const f=fixture(),old=f.flow;f.ref.current={kind:'consumer',account:{userId:'another-qa-owner',accountEpoch:2},flow:{dispose:()=>f.calls.push('foreign-dispose')}};
  assert.equal(f.close(null),false);assert.equal(f.close(old),false);
  await f.cleanup.current;assert.deepEqual(f.calls,[]);
});
