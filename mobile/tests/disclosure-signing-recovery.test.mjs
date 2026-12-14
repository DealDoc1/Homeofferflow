import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareDisclosureRecovery,resumeDisclosureSigning} from '../src/api/disclosure-recovery.mjs';
import {createDisclosureWorkspace} from '../src/disclosure/disclosure-workspace.mjs';
import {createDisclosureWorkspaceScreen} from '../src/disclosure/disclosure-workspace-screen.mjs';
import {disclosureRuntimeFixture,owner,id} from './helpers/disclosure-runtime-fixture.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const pdf=new TextEncoder().encode('%PDF-1.7\nfictional existing request\n%%EOF'),fingerprint='a'.repeat(64),doc='88888888-8888-4888-8888-888888888888';
async function fixture(four=false){
 const outputs=[],f=disclosureRuntimeFixture({pdfPreview:{async open(value){outputs.push({...value,bytes:new Uint8Array(value.bytes)});return value.action==='preview'?{opened:true}:{dialogOpened:true};}}}),seed=await f.open();
 if(four){seed.model.set('sellerTwo','QA Seller Two');seed.model.set('buyerOne','QA Buyer One');seed.model.set('buyerTwo','QA Buyer Two');}
 await seed.s.save(seed.model.collect());seed.s.dispose();f.records.get(id).editable=false;
 const original=f.config.apiOptions.fetchImpl,calls=[],flags={};
 f.config.apiOptions.fetchImpl=async(url,init)=>{
  const body=init.body?JSON.parse(init.body):null,draft=f.records.get(id);
  if(!['review_native_disclosure_recovery','preview_native_disclosure_recovery','resume_native_disclosure_signing'].includes(body?.action))return original(url,init);
  calls.push(body);assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
  const parties=[...draft.intake.sellerNames.map(name=>({role:'Seller',name})),...draft.intake.buyerNames.map(name=>({role:'Buyer',name}))];
  const review={nativeDisclosureRecoveryVersion:1,draftId:id,userId:owner,expectedVersion:draft.version,recoveryFingerprint:fingerprint,documentId:doc,
   recipients:parties.map((row,i)=>({id:String(i+1),name:row.name,email:`qa${i+1}@example.test`,role:row.role})),packet:{included:['TREC-55-1',...(draft.intake.waterSourceId?['TREC-61-0']:[])],pageCount:4}};
  if(body.action.startsWith('review')){if(flags.refuse)return Response.json({error:'PRIVATE'},{status:409});flags.alterReview?.(review);flags.afterReview?.(draft);return Response.json(review);}
  if(body.action.startsWith('preview'))return new Response(new Uint8Array(pdf),{headers:{'content-type':'application/pdf','content-length':String(pdf.length),
   'X-HomeOfferFlow-Disclosure-Id':id,'X-HomeOfferFlow-Disclosure-Version':draft.version,'X-HomeOfferFlow-Document-Id':flags.badPdf?'different':doc,'X-HomeOfferFlow-Packet-Fingerprint':fingerprint}});
  if(flags.wait)await flags.wait;if(flags.fail)return Response.json({error:'PRIVATE'},{status:503});
  const version=draft.version;Object.assign(draft,{version:'2026-12-11T00:00:00Z',status:'sent',editable:false});
  if(flags.lost)throw Error('PRIVATE lost response');
  const receipt={nativeDisclosureRecoveryVersion:1,draftId:id,userId:owner,reviewedVersion:version,recoveryFingerprint:fingerprint,documentId:doc,recipientCount:parties.length,testMode:true,deliveryConfirmed:true};flags.alterReceipt?.(receipt);return Response.json(receipt);
 };
 const mount=async()=>{const model=createDisclosureWorkspace({runtime:f.runtime,userId:owner,isCurrent:()=>f.flags.current,isVisible:()=>true}),ui=listingInterviewHost({model,onClose(){}},{factory:createDisclosureWorkspaceScreen});await ui.flush();await ui.button('Open last saved disclosure').props.onPress();ui.render();return{model,ui};};
 return{...f,...await mount(),mount,recoveryCalls:calls,recoveryFlags:flags,outputs};
}
const resumes=f=>f.recoveryCalls.filter(v=>v.action==='resume_native_disclosure_signing');
const checkbox=f=>f.ui.nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityRole==='checkbox'&&n.props.accessibilityLabel==='I reviewed the disclosure signing PDF and recipients');
async function review(f){await f.ui.button('Review existing signing request').props.onPress();f.ui.render();}
async function confirmed(f){await review(f);await f.ui.button('Open disclosure signing PDF').props.onPress();f.ui.render();checkbox(f).props.onPress();f.ui.render();}

test('saved four-party request reviews unchanged contacts/PDF then continues the same ID once without initial creation',async()=>{
 const f=await fixture(true);assert.ok(f.ui.button('Review existing signing request'));assert.equal(f.ui.button('Prepare disclosure for signature'),undefined);
 await review(f);assert.match(f.ui.text,/confirmed unsent/);assert.equal(f.ui.nodes.filter(n=>n.type==='TextInput').length,0);assert.equal(resumes(f).length,0);
 assert.equal(f.ui.button('Continue existing signing request').props.disabled,true);assert.equal(f.ui.button('Refresh disclosure signing status'),undefined);
 await f.ui.button('Print disclosure signing PDF').props.onPress();f.ui.render();assert.equal(checkbox(f).props.disabled,true);
 await f.ui.button('Open disclosure signing PDF').props.onPress();f.ui.render();assert.deepEqual(f.outputs.at(-1).bytes,pdf);checkbox(f).props.onPress();f.ui.render();
 await f.ui.button('Continue existing signing request').props.onPress();f.ui.render();assert.equal(resumes(f).length,1);
 assert.deepEqual(resumes(f)[0].confirmedRecipients.map(r=>r.id),['1','2','3','4']);assert.equal(resumes(f)[0].signerEmails,undefined);assert.equal(resumes(f)[0].documentId,undefined);
 assert.match(f.ui.text,/Signature requests confirmed for 4 recipients/);assert.equal(f.model.getSnapshot().saved.status,'sent');assert.ok(f.ui.button('Refresh disclosure signing status'));
 assert.equal(f.creates(),1);assert.equal(f.calls.some(v=>/send|create.*signing/.test(v?.action||'')),false);
 const marker=f.writes.find(v=>v.key.startsWith('hof.disclosure-resume.'));assert.deepEqual(JSON.parse(marker.value),{fingerprint,attempted:true});assert.doesNotMatch(marker.value,/@|José|PDF/);f.ui.unmount();
});
test('cancel and failed provider verification cannot continue or replace a request',async()=>{
 const f=await fixture();await review(f);await f.ui.button('Cancel disclosure signing').props.onPress();f.ui.render();assert.ok(f.ui.button('Review existing signing request'));assert.equal(f.model.getSnapshot().signingPlan,null);assert.equal(resumes(f).length,0);
 f.recoveryFlags.refuse=true;await review(f);assert.equal(f.ui.button('Continue existing signing request'),undefined);assert.doesNotMatch(f.ui.text,/PRIVATE/);assert.equal(resumes(f).length,0);f.ui.unmount();
});
test('wrong document header, stale version and stale review never unlock continuation',async()=>{
 const f=await fixture();await review(f);f.recoveryFlags.badPdf=true;await f.ui.button('Open disclosure signing PDF').props.onPress();f.ui.render();assert.equal(f.outputs.length,0);assert.equal(checkbox(f).props.disabled,true);assert.equal(resumes(f).length,0);f.ui.unmount();
 const g=await fixture();await confirmed(g);g.records.get(id).version='2026-12-10T22:00:00Z';await g.ui.button('Continue existing signing request').props.onPress();g.ui.render();assert.equal(resumes(g).length,0);assert.equal(g.ui.button('Continue existing signing request'),undefined);g.ui.unmount();
 const h=await fixture();h.recoveryFlags.afterReview=r=>r.version='2026-12-10T23:00:00Z';await review(h);assert.equal(h.ui.button('Continue existing signing request'),undefined);assert.equal(resumes(h).length,0);h.ui.unmount();
});
test('lost committed response reopens sent record by read alone without another delivery',async()=>{
 const f=await fixture();await confirmed(f);f.recoveryFlags.lost=true;await f.ui.button('Continue existing signing request').props.onPress();f.ui.render();assert.equal(resumes(f).length,1);assert.equal(f.ui.button('Review existing signing request'),undefined);assert.equal(f.ui.button('Refresh disclosure signing status'),undefined);
 await f.ui.button('Reopen latest disclosure').props.onPress();f.ui.render();assert.equal(f.model.getSnapshot().saved.status,'sent');assert.ok(f.ui.button('Refresh disclosure signing status'));assert.equal(resumes(f).length,1);assert.equal(f.creates(),1);f.ui.unmount();
});
test('unconfirmed attempt remains blocked across reopen and new session until the server proves a different attempt',async()=>{
 const f=await fixture();await confirmed(f);f.recoveryFlags.fail=true;await f.ui.button('Continue existing signing request').props.onPress();f.ui.render();assert.equal(resumes(f).length,1);
 await f.model.reloadSaved();f.ui.render();await review(f);assert.match(f.ui.text,/already continued/);assert.equal(f.ui.button('Continue existing signing request'),undefined);f.ui.unmount();
 const next=await f.mount();await next.ui.button('Review existing signing request').props.onPress();next.ui.render();assert.equal(next.ui.button('Continue existing signing request'),undefined);assert.equal(resumes(f).length,1);next.ui.unmount();
});
test('double tap stays single flight and late account change cannot display success',async()=>{
 const f=await fixture();await confirmed(f);let release;f.recoveryFlags.wait=new Promise(r=>release=r);const button=f.ui.button('Continue existing signing request'),work=button.props.onPress();await f.ui.flush();await button.props.onPress();assert.equal(resumes(f).length,1);f.flags.current=false;release();await work;f.ui.render();assert.equal(f.ui.tree,null);assert.equal(resumes(f).length,1);f.ui.unmount();
});
test('malformed/private-bearing reviews and wrong dispatch identity never show success',async()=>{
 for(const alter of [r=>r.documentId='bad',r=>r.userId=id,r=>r.recipients[0].name='different',r=>r.recipients[0].role='Buyer',r=>r.packet.included.push('extra'),r=>r.token='PRIVATE']){
  const f=await fixture();f.recoveryFlags.alterReview=alter;await review(f);assert.equal(f.ui.button('Continue existing signing request'),undefined);assert.equal(resumes(f).length,0);assert.doesNotMatch(f.ui.text,/PRIVATE/);f.ui.unmount();
 }
 for(const alter of [r=>r.documentId=id,r=>r.deliveryConfirmed=false,r=>r.recoveryFingerprint='0'.repeat(64),r=>r.signingUrls=['PRIVATE']]){
  const f=await fixture();await confirmed(f);f.recoveryFlags.alterReceipt=alter;await f.ui.button('Continue existing signing request').props.onPress();f.ui.render();assert.equal(resumes(f).length,1);assert.doesNotMatch(f.ui.text,/Signature requests confirmed|PRIVATE/);f.ui.unmount();
 }
});
test('direct SDK rejects editable drafts and missing confirmation before any delivery request',async()=>{
 const f=await fixture();const draft=f.model.getSnapshot().saved;await assert.rejects(prepareDisclosureRecovery(f.client,owner,{...draft,editable:true},f.config.apiOptions),{code:'disclosure_recovery_unconfirmed'});assert.equal(f.recoveryCalls.length,0);
 const value=await prepareDisclosureRecovery(f.client,owner,draft,f.config.apiOptions);
 await assert.rejects(resumeDisclosureSigning(f.client,owner,draft,value,{...f.config.apiOptions,confirmed:1,beforeSend:async()=>{}}),{code:'disclosure_recovery_unconfirmed'});assert.equal(resumes(f).length,0);f.ui.unmount();
});
