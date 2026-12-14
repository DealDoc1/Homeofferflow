import test from 'node:test';
import assert from 'node:assert/strict';
import {disclosureRuntimeFixture,owner,id} from './helpers/disclosure-runtime-fixture.mjs';
import {createDisclosureWorkspace} from '../src/disclosure/disclosure-workspace.mjs';
import {createDisclosureWorkspaceScreen} from '../src/disclosure/disclosure-workspace-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const originalPdf=new TextEncoder().encode('%PDF-1.7\noriginal fictional disclosure\n%%EOF');
async function fixture(){
 const outputs=[],flags={};const f=disclosureRuntimeFixture({pdfPreview:{async open(input){outputs.push({...input,copy:new Uint8Array(input.bytes)});if(flags.wait)await flags.wait;if(flags.fail)throw Error('PRIVATE device detail');return input.action==='preview'?{opened:true}:{dialogOpened:true,action:input.action};}}});
 const original=f.config.apiOptions.fetchImpl;
 f.config.apiOptions.fetchImpl=async(url,init)=>(init.method==='GET'&&new URL(url).searchParams.has('preview_seller_disclosure')||new URL(url).pathname==='/api/signwell-status')?new Response(new Uint8Array(originalPdf),{headers:{'content-type':'application/pdf','content-length':String(originalPdf.length)}}):original(url,init);
 const seed=await f.open();await seed.s.save(seed.model.collect());seed.s.dispose();
 const model=createDisclosureWorkspace({runtime:f.runtime,userId:owner,isCurrent:()=>f.flags.current,isVisible:()=>true}),ui=listingInterviewHost({model,onClose(){}},{factory:createDisclosureWorkspaceScreen});await ui.flush();await ui.button('Open last saved disclosure').props.onPress();ui.render();return{...f,outputs,outputFlags:flags,model,ui};
}
test('saved disclosure Open/Print/Share pass exact original bytes and title into private output; dialog result never claims delivery',async()=>{
 const f=await fixture();for(const [action,label] of [['preview','Open'],['print','Print'],['share','Share']]){
  await f.ui.button(`${label} unsigned disclosure draft PDF`).props.onPress();f.ui.render();const output=f.outputs.at(-1);assert.deepEqual(output.copy,originalPdf);assert.equal(output.title,'Seller disclosure draft PDF');assert.equal(output.action,action);assert.equal(output.bytes.every(x=>x===0),true);
  assert.match(f.ui.text,action==='preview'?/Unsigned draft PDF opened/:new RegExp(label+' dialog opened'));assert.doesNotMatch(f.ui.text,/successfully printed|delivered|successfully shared/i);
 }assert.equal(f.creates(),1);assert.equal(f.calls.some(b=>/send|sign|attest/.test(b?.action||'')),false);f.ui.unmount();
});
test('pending output blocks double taps and editing; account changes cannot announce a stale result',async()=>{
 const f=await fixture();let release;f.outputFlags.wait=new Promise(r=>release=r);const pending=f.ui.button('Print unsigned disclosure draft PDF').props.onPress();await f.ui.flush();assert.equal(f.ui.button('Print unsigned disclosure draft PDF').props.disabled,true);assert.equal(f.ui.button('Edit disclosure answers').props.disabled,true);
 await f.ui.button('Print unsigned disclosure draft PDF').props.onPress();assert.equal(f.outputs.length,1);f.flags.current=false;release();await pending;f.ui.render();assert.equal(f.ui.tree,null);assert.equal(f.outputs[0].bytes.every(x=>x===0),true);f.ui.unmount();
});
test('changed saved version never reaches output and leaves original saved answers visible',async()=>{
 const f=await fixture();f.records.get(id).version='2026-12-10T20:00:00Z';await f.ui.button('Open unsigned disclosure draft PDF').props.onPress();f.ui.render();assert.equal(f.outputs.length,0);assert.match(f.ui.text,/Reopen the disclosure/);assert.match(f.ui.text,/2 Fictional QA Road/);f.ui.unmount();
});
test('device failure clears action bytes, shows safe error and restores editing without sending',async()=>{
 const f=await fixture();f.outputFlags.fail=true;await f.ui.button('Share unsigned disclosure draft PDF').props.onPress();f.ui.render();assert.equal(f.outputs[0].bytes.every(x=>x===0),true);assert.equal(f.ui.button('Edit disclosure answers').props.disabled,false);assert.doesNotMatch(f.ui.text,/PRIVATE/);assert.match(f.ui.text,/saved work is unchanged/);f.ui.unmount();
});
test('signed or read-only saved state has no unsigned PDF actions',async()=>{
 const f=await fixture();f.records.get(id).status='signed';f.records.get(id).editable=false;await f.model.reloadSaved();f.ui.render();assert.equal(f.ui.button('Open unsigned disclosure draft PDF'),undefined);assert.equal(f.outputs.length,0);f.ui.unmount();
});

test('actual signed workspace opens, prints and shares original completed bytes without unsigned controls or new signing actions',async()=>{
 const f=await fixture();Object.assign(f.records.get(id),{status:'signed',editable:false});await f.model.reloadSaved();f.ui.render();assert.equal(f.ui.button('Open unsigned disclosure draft PDF'),undefined);
 for(const [action,label] of [['preview','Open'],['print','Print'],['share','Share']]){
  await f.ui.button(`${label} completed disclosure PDF`).props.onPress();f.ui.render();const output=f.outputs.at(-1);assert.deepEqual(output.copy,originalPdf);assert.equal(output.title,'Signed seller disclosure PDF');assert.equal(output.action,action);assert.equal(output.bytes.every(x=>x===0),true);
  assert.match(f.ui.text,action==='preview'?/Completed disclosure PDF opened/:new RegExp(label+' dialog opened'));assert.doesNotMatch(f.ui.text,/successfully printed|successfully shared|delivered/i);
 }assert.equal(f.creates(),1);assert.equal(f.calls.some(b=>/send|attest/.test(b?.action||'')),false);f.ui.unmount();
});
test('signed output rejects a stale saved record and does not expose completed actions for sent records',async()=>{
 const f=await fixture();Object.assign(f.records.get(id),{status:'signed',editable:false});await f.model.reloadSaved();f.ui.render();f.records.get(id).version='2026-12-10T20:00:00Z';await f.ui.button('Open completed disclosure PDF').props.onPress();f.ui.render();assert.equal(f.outputs.length,0);assert.match(f.ui.text,/Reopen the disclosure/);
 Object.assign(f.records.get(id),{status:'sent',editable:false});await f.model.reloadSaved();f.ui.render();assert.equal(f.ui.button('Open completed disclosure PDF'),undefined);assert.equal(f.ui.button('Open unsigned disclosure draft PDF'),undefined);f.ui.unmount();
});
