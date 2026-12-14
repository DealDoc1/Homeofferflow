import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeListingDeliveryFixture as fixture} from './helpers/native-listing-delivery-fixture.mjs';
import {representationDeliveryHost} from './helpers/representation-delivery-host.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
import {createListingDeliveryScreen} from '../src/listing/listing-delivery-screen.mjs';
import {createListingWorkspace} from '../src/listing/listing-workspace.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
const render=review=>representationDeliveryHost(review,{factory:createListingDeliveryScreen});
const sends=f=>f.requests.filter(r=>r.body?.action==='send_native_listing_for_signature');
test('both listing types require actual PDF review and confirmation, persist only the owned ID before POST, then clear after confirmed owned status',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){
  const f=await fixture(code);await f.review.load();assert.equal(f.review.getSnapshot().phase,'contacts');f.review.setClientEmail(0,'seller@example.test');assert.equal(await f.review.prepare(),true);assert.equal(f.review.setConfirmed(true),false);assert.equal(await f.review.send(),false);assert.equal(sends(f).length,0);
  await f.review.open('print');assert.equal(f.values.size,1);assert.equal(f.review.getSnapshot().canSend,false);await f.review.open();assert.equal(f.values.size,0);f.review.setConfirmed(true);
  f.flags.afterSend=()=>{assert.deepEqual([...f.values.values()],[f.row.id]);assert.ok([...f.values.keys()][0].startsWith('hof.listing-delivery.'));assert.ok(f.storageCalls.some(c=>c.method==='set'&&c.value===f.row.id&&c.options.keychainService==='homeofferflow.listing-delivery-requests'&&c.options.keychainAccessible==='device-only'));};
  assert.equal(await f.review.send(),true);assert.equal(f.review.getSnapshot().phase,'sent');assert.equal(f.values.size,0);assert.equal(sends(f).length,1);assert.ok(f.outputs.every(output=>output.bytes.every(b=>b===0)));assert.equal(f.rows.size,1);
 }
});
test('lost send replies restore the saved signing record before any new interview and resolve through same-ID status without another send',async()=>{
 const f=await fixture();await f.ready();f.flags.sendLost=true;assert.equal(await f.review.send(),false);assert.equal(f.review.getSnapshot().phase,'uncertain');assert.deepEqual([...f.values.values()],[f.row.id]);f.session.dispose();
 const session=f.makeSession();await session.loadSources();const result=await session.recover('TXR-1101');assert.equal(result.kind,'saved_delivery');assert.equal(result.agreement.id,f.row.id);assert.throws(()=>session.createInterview('TXR-1101'));
 const review=session.createDeliveryReview({agreementId:f.row.id},f.preview);await review.load();assert.equal(review.getSnapshot().phase,'uncertain');assert.equal(await review.checkStatus(),true);assert.equal(review.getSnapshot().phase,'sent');assert.equal(f.values.size,0);assert.equal(sends(f).length,1);
});
test('an unsent existing request reviews immutable contacts and explicitly resumes the same provider ID',async()=>{
 const f=await fixture('TXR-1102');await f.ready();f.flags.sendStatus=503;f.flags.status='Draft - not sent';assert.equal(await f.review.send(),false);assert.equal(await f.review.checkStatus(),true);assert.equal(f.review.getSnapshot().phase,'tracked');assert.equal(f.review.getSnapshot().canRecover,true);
 assert.equal(await f.review.prepareRecovery(),true);assert.equal(f.review.getSnapshot().recovering,true);assert.ok(f.review.getSnapshot().recipients.every(r=>!r.emailEditable&&!r.nameEditable));assert.equal(f.review.editContacts(),false);assert.equal(f.review.setClientEmail(0,'other@example.test'),false);await f.review.open();f.review.setConfirmed(true);assert.equal(await f.review.send(),true);assert.equal(f.review.getSnapshot().phase,'sent');assert.equal(sends(f).length,1);
 const resume=f.requests.filter(r=>r.body?.action==='recover_native_listing_for_signature');assert.equal(resume.length,1);assert.equal(resume[0].body.expectedDocumentId,'qa-provider');assert.equal('clientEmails'in resume[0].body,false);assert.equal(f.values.size,0);
});
test('device storage refusal prevents POST, and a server creation marker without an ID remains uncertain without a replacement',async()=>{
 const f=await fixture();await f.ready();const store=f.secureStore.setItemAsync;f.secureStore.setItemAsync=async(key,...args)=>{if(key.startsWith('hof.listing-delivery.'))throw Error('PRIVATE refusal');return store(key,...args);};assert.equal(await f.review.send(),false);assert.equal(sends(f).length,0);assert.doesNotMatch(f.review.getSnapshot().error,/PRIVATE/);
 const g=await fixture();await g.ready();g.flags.createUnknown=true;g.flags.sendLost=true;assert.equal(await g.review.send(),false);assert.equal(await g.review.checkStatus(),false);assert.equal(g.review.getSnapshot().phase,'uncertain');assert.equal(g.review.getSnapshot().canSend,false);assert.deepEqual([...g.values.values()],[g.row.id]);assert.equal(sends(g).length,1);assert.equal(g.rows.size,1);
});
test('a changed packet or account blocks late output/send, disposes private review state and retains only the recovery ID when needed',async()=>{
 const f=await fixture();await f.ready();f.rows.get(f.row.id).answers.listing_price='420000';assert.equal(await f.review.send(),false);assert.equal(f.review.getSnapshot().phase,'changed');assert.equal(sends(f).length,0);
 const g=await fixture();await g.ready();g.flags.afterSend=()=>g.setCurrent(false);assert.equal(await g.review.send(),false);assert.equal(g.review.getSnapshot().phase,'closed');assert.equal(g.review.getSnapshot().agreement,null);assert.deepEqual([...g.values.values()],[g.row.id]);assert.equal(sends(g).length,1);
});
test('listing screen shows role-specific contacts, included/pending documents and separate delivery steps with the shared native theme',async()=>{
 const f=await fixture(),stored=f.rows.get(f.row.id);f.row.answers.addenda=stored.answers.addenda=['A','B'];f.row.answers.other_documents=stored.answers.other_documents='Separate survey review';f.value.packet.pageCount=9;f.value.packet.included.push({code:'A',label:'Information About Brokerage Services',startPage:9,endPage:9,informationOnly:true});f.value.packet.pending=[{code:'B',label:'Seller disclosure',reason:'Not prepared yet'}];f.value.packet.otherDocuments='Separate survey review';f.value.packet.remainingActions=['Deliver lead pamphlet and reports separately'];
 const ui=render(f.review);await ui.flush();const input=ui.input('Seller 1 email — '+f.row.clientNames[0]);assert.equal(input.props.style.color,colors.ink);input.props.onChangeText('seller@example.test');await ui.button('Prepare packet for review').props.onPress();ui.render();assert.match(ui.text,/information only, no signature fields/);assert.match(ui.text,/Still to prepare separately/);assert.match(ui.text,/Not prepared yet/);assert.match(ui.text,/Separate survey review/);assert.match(ui.text,/Deliver lead pamphlet/);assert.equal(ui.button('Send to all signers').props.disabled,true);await ui.button('Open signing PDF').props.onPress();ui.render();ui.checkbox().props.onPress();ui.render();assert.equal(ui.button('Send to all signers').props.disabled,false);assert.equal(sends(f).length,0);
});
test('missing broker signer details can be entered before review; recovered contacts cannot be edited',async()=>{
 const f=await fixture('TXR-1102');f.row.answers.signer_plan=f.rows.get(f.row.id).answers.signer_plan='clients_and_broker';f.value.recipients[1]={id:'broker',name:'',email:'',label:'Broker signer',emailEditable:true,nameEditable:true};const ui=render(f.review);await ui.flush();assert.ok(ui.input('Landlord 1 email — '+f.row.clientNames[0]));ui.input('Landlord 1 email — '+f.row.clientNames[0]).props.onChangeText('seller@example.test');ui.input('Broker signer name').props.onChangeText('QA Broker');ui.input('Broker signer email').props.onChangeText('broker@example.test');await ui.button('Prepare packet for review').props.onPress();ui.render();assert.match(ui.text,/QA Broker/);assert.equal(ui.input('Broker signer email'),undefined);assert.equal(f.review.getSnapshot().phase,'review');
});
test('workspace connects review-to-send and reopens tracked Saved IDs directly in delivery status without new creation',async()=>{
 const f=await fixture();const ui=representationWorkspaceHost({session:f.session,initialAgreementId:f.row.id,onClose(){},preview:f.preview},{factory:createListingWorkspace});await ui.flush();const document=ui.nodes.find(n=>n.type==='DocumentReviewScreen');assert.ok(document);document.props.onSend();ui.render();assert.ok(ui.nodes.find(n=>n.type==='DeliveryReviewScreen'));assert.equal(sends(f).length,0);
 f.rows.get(f.row.id).documentId='qa-provider';const next=representationWorkspaceHost({session:f.makeSession(),initialAgreementId:f.row.id,onClose(){},preview:f.preview},{factory:createListingWorkspace});await next.flush();assert.ok(next.nodes.find(n=>n.type==='DeliveryReviewScreen'));assert.equal(next.interview(),undefined);assert.equal(f.rows.size,1);
});
test('confirmed completed status enables native signed PDF preview/print/share without creating or sending again',async()=>{
 const f=await fixture();await f.ready();await f.review.send();f.flags.status='Buyer Signatures Complete';await f.review.checkStatus();const ui=render(f.review);await ui.flush();assert.equal(f.review.getSnapshot().phase,'completed');assert.ok(ui.button('Print signed packet'));assert.equal(await f.review.openCompleted('print'),true);assert.equal(await f.review.openCompleted('share'),true);assert.equal(sends(f).length,1);assert.equal(f.values.size,0);ui.unmount();await Promise.resolve();assert.equal(f.review.getSnapshot().phase,'closed');
});
