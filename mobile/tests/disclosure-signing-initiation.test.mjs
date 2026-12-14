import test from 'node:test';
import assert from 'node:assert/strict';
import {createDisclosureWorkspace} from '../src/disclosure/disclosure-workspace.mjs';
import {createDisclosureWorkspaceScreen} from '../src/disclosure/disclosure-workspace-screen.mjs';
import {disclosureRuntimeFixture,owner,id} from './helpers/disclosure-runtime-fixture.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const pdf=new TextEncoder().encode('%PDF-1.7\nfictional-signing-stream\n%%EOF'),fingerprint='a'.repeat(64),doc='88888888-8888-4888-8888-888888888888';
async function fixture(four=false){
 const outputs=[],f=disclosureRuntimeFixture({pdfPreview:{async open(value){outputs.push({...value,bytes:new Uint8Array(value.bytes)});return value.action==='preview'?{opened:true}:{dialogOpened:true};}}}),seed=await f.open();
 if(four){seed.model.set('sellerTwo','QA Seller Two');seed.model.set('buyerOne','QA Buyer One');seed.model.set('buyerTwo','QA Buyer Two');}
 await seed.s.save(seed.model.collect());seed.s.dispose();const original=f.config.apiOptions.fetchImpl,calls=[],flags={reviewed:true};
 f.config.apiOptions.fetchImpl=async(url,init)=>{
  const body=init.body?JSON.parse(init.body):null,draft=f.records.get(id);
  if(body?.action==='get_native_disclosure_review_progress')return Response.json({nativeDisclosureReviewVersion:1,draftId:id,userId:owner,expectedVersion:draft.version,sellers:draft.intake.sellerNames.map((name,index)=>({index:index+1,name,state:flags.reviewed?'complete':'awaiting_review'})),allSellersReviewed:flags.reviewed});
  if(!/^(review|preview|send)_native_disclosure_signing$/.test(body?.action||''))return original(url,init);
  calls.push(body);const parties=[...draft.intake.sellerNames.map(name=>({role:'Seller',name})),...draft.intake.buyerNames.map(name=>({role:'Buyer',name}))];
  const review={nativeDisclosureSigningVersion:1,draftId:id,userId:owner,expectedVersion:draft.version,packetFingerprint:fingerprint,recipients:parties.map((row,index)=>({id:String(index+1),name:row.name,email:body.signerEmails[index],role:row.role})),packet:{included:['TREC-55-1',...(draft.intake.waterSourceId?['TREC-61-0']:[])],pageCount:4}};
  if(body.action.startsWith('review')){flags.alterReview?.(review);return Response.json(review);}
  if(body.action.startsWith('preview'))return new Response(new Uint8Array(pdf),{headers:{'content-type':'application/pdf','content-length':String(pdf.length),'X-HomeOfferFlow-Disclosure-Id':id,'X-HomeOfferFlow-Disclosure-Version':draft.version,'X-HomeOfferFlow-Packet-Fingerprint':flags.badPdf?'0'.repeat(64):fingerprint}});
  if(flags.wait)await flags.wait;
  if(flags.fail)return Response.json({error:'PRIVATE'},{status:503});
  const version=draft.version;Object.assign(draft,{version:'2026-12-11T00:00:00Z',status:'sent',editable:false});
  if(flags.lost)throw Error('PRIVATE committed response lost');
  const receipt={nativeDisclosureSigningVersion:1,draftId:id,userId:owner,reviewedVersion:version,packetFingerprint:fingerprint,documentId:doc,recipientCount:parties.length,testMode:true,deliveryConfirmed:true};flags.alterReceipt?.(receipt);return Response.json(receipt);
 };
 const mount=async()=>{const model=createDisclosureWorkspace({runtime:f.runtime,userId:owner,isCurrent:()=>f.flags.current,isVisible:()=>true}),ui=listingInterviewHost({model,onClose(){}},{factory:createDisclosureWorkspaceScreen});await ui.flush();await ui.button('Open last saved disclosure').props.onPress();ui.render();return{model,ui};};
 return{...f,...await mount(),mount,signingCalls:calls,signingFlags:flags,outputs};
}
async function contacts(f){await f.ui.button('Prepare disclosure for signature').props.onPress();f.ui.render();
 const draft=f.records.get(id),parties=[...draft.intake.sellerNames.map(name=>({role:'Seller',name})),...draft.intake.buyerNames.map(name=>({role:'Buyer',name}))];
 parties.forEach((row,index)=>{f.ui.input(`Signing email for ${row.role} ${row.name}`).props.onChangeText(`qa${index+1}@example.test`);f.ui.render();});
 await f.ui.button('Review disclosure signing packet').props.onPress();f.ui.render();}
function checkbox(f){return f.ui.nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityRole==='checkbox'&&n.props.accessibilityLabel==='I reviewed the disclosure signing PDF and recipients');}
async function confirmed(f){await contacts(f);await f.ui.button('Open disclosure signing PDF').props.onPress();f.ui.render();checkbox(f).props.onPress();f.ui.render();}
const sends=f=>f.signingCalls.filter(row=>row.action==='send_native_disclosure_signing');

test('four actual saved parties review original PDF before one simultaneous initial send',async()=>{
 const f=await fixture(true);assert.equal(sends(f).length,0);await contacts(f);assert.equal(sends(f).length,0);assert.equal(f.ui.button('Send disclosure to all signers').props.disabled,true);assert.equal(checkbox(f).props.disabled,true);
 await f.ui.button('Print disclosure signing PDF').props.onPress();f.ui.render();assert.equal(f.ui.button('Send disclosure to all signers').props.disabled,true);
 await f.ui.button('Open disclosure signing PDF').props.onPress();f.ui.render();assert.deepEqual(f.outputs.at(-1).bytes,pdf);checkbox(f).props.onPress();f.ui.render();assert.equal(f.ui.button('Send disclosure to all signers').props.disabled,false);
 await f.ui.button('Send disclosure to all signers').props.onPress();f.ui.render();assert.equal(sends(f).length,1);assert.equal(sends(f)[0].confirmed,true);assert.deepEqual(sends(f)[0].confirmedRecipients.map(row=>row.id),['1','2','3','4']);assert.match(f.ui.text,/Signature requests confirmed for 4 recipients/);assert.match(f.ui.text,/Test mode/);assert.doesNotMatch(f.ui.text,/All signatures complete/);
 assert.equal(f.model.getSnapshot().saved.status,'sent');assert.equal(f.ui.button('Edit disclosure answers'),undefined);assert.ok(f.ui.button('Refresh disclosure signing status'));
 const marker=f.writes.find(row=>row.key.startsWith('hof.disclosure-signing.'));assert.deepEqual(JSON.parse(marker.value),{version:'2026-12-09T20:00:00Z',attempted:true});assert.doesNotMatch(marker.value,/@|José/);f.ui.unmount();
});
test('incomplete seller review cannot open signing contacts or make provider-preparation call',async()=>{
 const f=await fixture();f.signingFlags.reviewed=false;await f.ui.button('Prepare disclosure for signature').props.onPress();f.ui.render();assert.match(f.ui.text,/Every seller must review/);assert.equal(f.ui.button('Review disclosure signing packet'),undefined);assert.equal(f.signingCalls.length,0);f.ui.unmount();
});
test('invalid duplicate emails and cancellation send nothing',async()=>{
 const f=await fixture(true);await f.ui.button('Prepare disclosure for signature').props.onPress();f.ui.render();await f.ui.button('Review disclosure signing packet').props.onPress();f.ui.render();assert.equal(f.signingCalls.length,0);
 for(const node of f.ui.nodes.filter(n=>n.type==='TextInput'&&n.props.accessibilityLabel?.startsWith('Signing email'))){node.props.onChangeText('same@example.test');f.ui.render();}
 await f.ui.button('Review disclosure signing packet').props.onPress();f.ui.render();assert.match(f.ui.text,/different valid signing email/);assert.equal(sends(f).length,0);await f.ui.button('Cancel disclosure signing').props.onPress();f.ui.render();assert.equal(f.model.getSnapshot().signingPlan,null);f.ui.unmount();
});
test('wrong preview headers cannot mark a signing PDF as reviewed',async()=>{
 const f=await fixture();await contacts(f);f.signingFlags.badPdf=true;await f.ui.button('Open disclosure signing PDF').props.onPress();f.ui.render();assert.equal(f.outputs.length,0);assert.equal(f.ui.button('Send disclosure to all signers').props.disabled,true);assert.equal(checkbox(f).props.disabled,true);assert.equal(sends(f).length,0);f.ui.unmount();
});
test('changed saved answers refuse send before any provider request',async()=>{
 const f=await fixture();await confirmed(f);f.records.get(id).version='2026-12-10T23:00:00Z';await f.ui.button('Send disclosure to all signers').props.onPress();f.ui.render();assert.equal(sends(f).length,0);assert.match(f.ui.text,/could not be confirmed/);f.ui.unmount();
});
test('lost committed response recovers current saved status by read, never resending',async()=>{
 const f=await fixture();await confirmed(f);f.signingFlags.lost=true;await f.ui.button('Send disclosure to all signers').props.onPress();f.ui.render();assert.equal(sends(f).length,1);assert.match(f.ui.text,/Nothing will be sent again automatically/);assert.doesNotMatch(f.ui.text,/PRIVATE/);
 await f.ui.button('Reopen latest disclosure').props.onPress();f.ui.render();assert.equal(f.model.getSnapshot().saved.status,'sent');assert.ok(f.ui.button('Refresh disclosure signing status'));assert.equal(f.ui.button('Prepare disclosure for signature'),undefined);assert.equal(sends(f).length,1);f.ui.unmount();
});
test('uncommitted lost request stays marked across reopen and new session',async()=>{
 const f=await fixture();await confirmed(f);f.signingFlags.fail=true;await f.ui.button('Send disclosure to all signers').props.onPress();await f.model.reloadSaved();f.ui.render();await f.ui.button('Prepare disclosure for signature').props.onPress();f.ui.render();assert.match(f.ui.text,/already attempted/);assert.equal(f.ui.button('Review disclosure signing packet'),undefined);f.ui.unmount();
 const next=await f.mount();await next.ui.button('Prepare disclosure for signature').props.onPress();next.ui.render();assert.equal(next.ui.button('Review disclosure signing packet'),undefined);assert.equal(sends(f).length,1);next.ui.unmount();
});
test('doubletap stays single flight and account change suppresses late signing success',async()=>{
 const f=await fixture();await confirmed(f);let release;f.signingFlags.wait=new Promise(r=>release=r);const button=f.ui.button('Send disclosure to all signers'),work=button.props.onPress();await f.ui.flush();await button.props.onPress();assert.equal(sends(f).length,1);f.flags.current=false;release();await work;f.ui.render();assert.equal(f.ui.tree,null);assert.equal(sends(f).length,1);f.ui.unmount();
});
test('malformed review or receipts cannot show signing success or private provider values',async()=>{
 for(const alter of [v=>v.userId=id,v=>v.packet.included.push('unknown'),v=>v.recipients[0].email='other@example.test',v=>v.token='PRIVATE']){const f=await fixture();f.signingFlags.alterReview=alter;await contacts(f);assert.equal(f.ui.button('Open disclosure signing PDF'),undefined);assert.equal(sends(f).length,0);assert.doesNotMatch(f.ui.text,/PRIVATE/);f.ui.unmount();}
 for(const alter of [v=>v.deliveryConfirmed=false,v=>v.packetFingerprint='0'.repeat(64),v=>v.signingUrls=['PRIVATE']]){const f=await fixture();await confirmed(f);f.signingFlags.alterReceipt=alter;await f.ui.button('Send disclosure to all signers').props.onPress();f.ui.render();assert.equal(sends(f).length,1);assert.doesNotMatch(f.ui.text,/Signature requests confirmed|PRIVATE/);f.ui.unmount();}
});
