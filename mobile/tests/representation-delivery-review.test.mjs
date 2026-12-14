import test from 'node:test';
import assert from 'node:assert/strict';
import {deliveryFixture,deliveryId,tick} from './helpers/representation-delivery-fixture.mjs';
import {requestId} from './helpers/representation-fixtures.mjs';
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
test('opening, preparing, printing and confirmation stay read-only until the exact PDF is visibly opened',async()=>{
 const f=deliveryFixture();await f.model.load();assert.equal(f.model.getSnapshot().phase,'contacts');assert.equal(await f.model.send(),false);assert.equal(f.values.size,0);f.model.setClientEmail(0,'client@example.test');await f.model.prepare();assert.equal(await f.model.send(),false);await f.model.open('print');assert.equal(f.model.getSnapshot().viewed,false);assert.equal(f.model.setConfirmed(true),false);await f.model.open('preview');assert.equal(f.model.setConfirmed(true),true);assert.equal(f.model.getSnapshot().canSend,true);assert.equal(f.events.some(e=>e[0]==='send'),false);assert.equal(f.values.size,0);assert.ok(f.buffers.every(b=>b.every(n=>n===0)));
});
test('explicit Send stores the UUID first, confirms the matching saved receipt and clears recovery once',async()=>{
 const f=await deliveryFixture().ready();assert.equal(await f.model.send(),true);const s=f.model.getSnapshot();assert.equal(s.phase,'sent');assert.equal(s.testMode,true);assert.equal(s.canSend,false);assert.equal(f.values.size,0);assert.equal(f.events.filter(e=>e[0]==='send').length,1);assert.ok(f.events.findIndex(e=>e[0]==='store')<f.events.findIndex(e=>e[0]==='send'));assert.equal(await f.model.send(),false);
});
test('an unconfirmed send survives disposal/remount and only Check can reconcile the same provider record',async()=>{
 const f=deliveryFixture({send:async()=>{f.events.push(['send']);Object.assign(f.source,{documentId:'provider-id',status:'draft',version:'2026-12-08T12:05:00Z'});throw Error('PRIVATE timeout');}});await f.ready();assert.equal(await f.model.send(),false);assert.equal(f.model.getSnapshot().phase,'uncertain');assert.equal([...f.values.values()][0],deliveryId);f.model.dispose();const next=f.make();await next.load();assert.equal(next.getSnapshot().phase,'uncertain');assert.equal(next.getSnapshot().canSend,false);assert.equal(f.events.filter(e=>e[0]==='send').length,1);f.source.status='sent';assert.equal(await next.checkStatus(),true);assert.equal(next.getSnapshot().phase,'sent');assert.equal(f.values.size,0);assert.equal(f.events.filter(e=>e[0]==='send').length,1);
});
test('no recorded provider request returns only to review of the same agreement and preserves its pending reference',async()=>{
 const f=deliveryFixture({send:async()=>{throw Error('not reached');}});await f.ready();await f.model.send();const next=f.make();await next.load();assert.equal(next.getSnapshot().phase,'uncertain');await next.checkStatus();assert.equal(next.getSnapshot().phase,'contacts');assert.equal(next.getSnapshot().canSend,false);assert.equal(next.getSnapshot().recoveryPending,true);assert.equal([...f.values.values()][0],deliveryId);assert.equal(next.getSnapshot().clientEmails[0],'');
});
test('a tracked unsent provider draft cannot be replayed through native Send',async()=>{
 const f=deliveryFixture();f.source.documentId='provider-id';await f.model.load();assert.equal(f.model.getSnapshot().phase,'tracked');assert.equal(await f.model.checkStatus(),true);assert.equal(f.model.getSnapshot().phase,'tracked');assert.equal(await f.model.send(),false);assert.equal(f.events.some(e=>e[0]==='send'),false);
});
test('changed drafts and mid-download edits erase the stale packet and prevent Send',async()=>{
 const f=await deliveryFixture().ready();f.source.answers.market_area='Changed';assert.equal(await f.model.send(),false);assert.equal(f.model.getSnapshot().phase,'changed');assert.equal(f.events.some(e=>e[0]==='send'),false);
 const g=deliveryFixture({loadPdf:async()=>{g.source.version='2026-12-09T12:00:00Z';const b=new TextEncoder().encode('%PDF-private');g.buffers.push(b);return b;}});await g.model.load();g.model.setClientEmail(0,'client@example.test');assert.equal(await g.model.prepare(),false);assert.equal(g.model.getSnapshot().phase,'changed');assert.ok(g.buffers[0].every(b=>b===0));
});
test('editing contacts invalidates PDF confirmation; an invisible/cancelled viewer never enables Send',async()=>{
 const f=await deliveryFixture().ready();assert.equal(f.model.editContacts(),true);assert.equal(f.model.getSnapshot().canSend,false);assert.equal(f.model.getSnapshot().viewed,false);assert.equal(await f.model.send(),false);f.model.setClientEmail(0,'changed@example.test');await f.model.prepare();f.services.preview=async()=>({opened:false});assert.equal(await f.model.open(),false);assert.equal(f.model.setConfirmed(true),false);
});
test('save recovery is acknowledged only after the current signing PDF opens, with explicit retry if storage fails',async()=>{
 let attempts=0;const f=deliveryFixture({acknowledgeCreate:async()=>{if(++attempts===1)throw Error('PRIVATE');}},requestId);await f.model.load();f.model.setClientEmail(0,'client@example.test');await f.model.prepare();await f.model.open('print');assert.equal(attempts,0);await f.model.open();f.model.setConfirmed(true);assert.equal(f.model.getSnapshot().recoveryAcknowledged,false);assert.equal(await f.model.send(),false);assert.equal(await f.model.acknowledgeRecovery(),true);assert.equal(f.model.getSnapshot().canSend,true);
});
test('account changes or disposal hide contacts, erase late PDFs and suppress updates and Send',async()=>{
 const waiting=gate(),f=deliveryFixture({loadPdf:()=>waiting.promise});await f.model.load();f.model.setClientEmail(0,'client@example.test');const task=f.model.prepare();await tick();f.setCurrent(false);const bytes=new TextEncoder().encode('%PDF-private');waiting.resolve(bytes);assert.equal(await task,false);assert.ok(bytes.every(b=>b===0));assert.equal(f.model.getSnapshot().agreement,null);assert.deepEqual(f.model.getSnapshot().clientEmails,[]);assert.equal(await f.model.send(),false);f.model.dispose();
});
test('duplicate Send clicks remain locked through storage and provider work; late receipts do not navigate a disposed screen',async()=>{
 const waiting=gate(),f=deliveryFixture({send:async()=>{f.events.push(['send']);await waiting.promise;return{confirmed:true,agreementId:deliveryId,documentId:'provider-id',deliveryState:'sent'};}});await f.ready();const send=f.model.send();await tick();assert.equal(await f.model.send(),false);f.model.dispose();waiting.resolve();assert.equal(await send,false);assert.equal(f.events.filter(e=>e[0]==='send').length,1);assert.equal([...f.values.values()][0],deliveryId);
});
test('completed signed packet actions remain native, preserve status and erase temporary bytes',async()=>{
 const f=deliveryFixture();Object.assign(f.source,{status:'signed',signingStatus:'completed',documentId:'provider-id'});await f.model.load();assert.equal(f.model.getSnapshot().phase,'completed');for(const action of ['preview','print','share'])assert.equal(await f.model.openCompleted(action),true);assert.equal(f.events.filter(e=>e[0]==='send').length,0);assert.ok(f.buffers.every(b=>b.every(n=>n===0)));assert.equal(f.source.status,'signed');
});
test('failed local recovery cleanup keeps confirmed delivery visible and Check can finish without replaying Send',async()=>{
 const f=await deliveryFixture().ready(),remove=f.storage.removeItem;f.storage.removeItem=async()=>{throw Error('PRIVATE');};assert.equal(await f.model.send(),true);assert.equal(f.model.getSnapshot().phase,'sent');assert.equal(f.model.getSnapshot().recoveryPending,true);assert.match(f.model.getSnapshot().error,/recovery reference/);f.storage.removeItem=remove;assert.equal(await f.model.checkStatus(),true);assert.equal(f.values.size,0);assert.equal(f.events.filter(e=>e[0]==='send').length,1);
});
test('closed requests clear the matching pending reference and stay unavailable for another Send',async()=>{
 const f=deliveryFixture({send:async()=>{f.source.documentId='provider-id';throw Error('lost');},checkStatus:async()=>({agreementId:deliveryId,documentId:'provider-id',deliveryState:'void',agreement:structuredClone(f.source)})});await f.ready();await f.model.send();f.source.status='void';assert.equal(await f.model.checkStatus(),true);assert.equal(f.model.getSnapshot().phase,'closed_request');assert.equal(f.values.size,0);assert.equal(await f.model.send(),false);
});
test('a different pending agreement is never overwritten or rendered as the requested packet',async()=>{
 const f=deliveryFixture();f.values.set(`hof.representation-delivery.${f.source.userId}.TXR-1507`,'33333333-3333-4333-8333-333333333333');assert.equal(await f.model.load(),false);assert.equal(f.model.getSnapshot().phase,'error');assert.equal(f.events.some(e=>e[0]==='recipients'||e[0]==='send'),false);assert.equal(f.values.size,1);
});
test('an unconfirmed or mismatched delivery receipt cannot clear the pending signing reference',async()=>{
 const f=deliveryFixture({send:async()=>({confirmed:true,agreementId:'33333333-3333-4333-8333-333333333333',documentId:'other',deliveryState:'sent'})});await f.ready();assert.equal(await f.model.send(),false);assert.equal(f.model.getSnapshot().phase,'uncertain');assert.equal([...f.values.values()][0],deliveryId);
});
test('late viewer success cannot acknowledge a saved agreement after disposal',async()=>{
 const wait=gate();let acks=0;const f=deliveryFixture({preview:()=>wait.promise,acknowledgeCreate:async()=>acks++},requestId);await f.model.load();f.model.setClientEmail(0,'client@example.test');await f.model.prepare();const task=f.model.open();await tick();f.model.dispose();wait.resolve({opened:true});assert.equal(await task,false);assert.equal(acks,0);assert.ok(f.buffers.every(b=>b.every(n=>n===0)));
});
