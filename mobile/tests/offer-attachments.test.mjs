import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfferAttachments} from '../src/interview/offer-attachments.mjs';
import {WEB_ATTACHMENT_LIMITS as limits,WEB_ATTACHMENT_TYPES as types} from '../src/interview/web-offer-rules.generated.mjs';
const pdf=(name='QA.pdf',size=20)=>({name,mimeType:'application/pdf',bytes:new Uint8Array([...new TextEncoder().encode('%PDF-1.7\n'),...new Uint8Array(Math.max(0,size-9))])});
test('shared attachment contract preserves web limits and all editable labels',()=>{assert.deepEqual(limits,{maxFiles:5,maxFileBytes:2097152,maxTotalBytes:2621440});assert.deepEqual(types.map(item=>item[0]),['seller_disclosure','survey','hoa_documents','pid_mud_notice','lead_based_paint','other']);});
test('registry copies selected bytes, suggests labels and builds exact existing packet DTO',()=>{
 const registry=createOfferAttachments(),file=pdf('QA Survey.pdf');const original=new Uint8Array(file.bytes);registry.add([file]);file.bytes.fill(0);const snapshot=registry.snapshot();assert.equal(snapshot.documents[0].type,'survey');assert.equal(snapshot.acknowledgementRequired,true);assert.throws(()=>registry.packet(),{code:'attachments_unacknowledged'});const packet=registry.packet({acknowledged:true});assert.deepEqual(new Uint8Array(Buffer.from(packet[0].base64,'base64')),original);assert.equal(packet[0].needsBuyerSignature,false);assert.equal(packet[0].needsBuyerInitials,false);assert.deepEqual(Object.keys(packet[0]).sort(),['name','type','size','mimeType','needsBuyerSignature','needsBuyerInitials','base64'].sort());assert.equal(JSON.stringify(snapshot).includes('base64'),false);
});
test('reorder, label changes and removals preserve stable IDs and exact packet sequence',()=>{
 const registry=createOfferAttachments();registry.add([pdf('A.pdf'),pdf('B.pdf')]);const [a,b]=registry.snapshot().documents;registry.setType(a.id,'seller_disclosure');registry.move(b.id,-1);assert.deepEqual(registry.packet({acknowledged:true}).map(doc=>doc.name),['B.pdf','A.pdf']);registry.remove(a.id);assert.equal(registry.snapshot().documents[0].id,b.id);assert.throws(()=>registry.bytes(a.id));assert.throws(()=>registry.setType(b.id,'invented'));assert.throws(()=>registry.move(b.id,2));
});
test('saved filenames are explicit missing-file cues, never invented attached bytes',()=>{
 const registry=createOfferAttachments({savedNames:['A.pdf','B.pdf','A.pdf']});assert.deepEqual(registry.snapshot().missingNames,['A.pdf','B.pdf']);assert.throws(()=>registry.packet({acknowledged:true}),{code:'attachments_missing'});registry.add([pdf('A.pdf')]);assert.deepEqual(registry.snapshot().missingNames,['B.pdf']);registry.removeMissing();assert.deepEqual(registry.snapshot().names,['A.pdf']);assert.equal(registry.packet({acknowledged:true}).length,1);
});
test('invalid files, duplicate names and oversized batches fail atomically',()=>{
 for(const selections of [[pdf('A.pdf'),{...pdf('B.pdf'),bytes:new Uint8Array([1,2,3])}],[pdf('A.pdf'),pdf('a.PDF')],[pdf('too-large.pdf',limits.maxFileBytes+1)],Array.from({length:6},(_,i)=>pdf(i+'.pdf')),[pdf('../outside.pdf')]]){const registry=createOfferAttachments();assert.throws(()=>registry.add(selections));assert.equal(registry.snapshot().documents.length,0);}
 const registry=createOfferAttachments();registry.add([pdf('A.pdf',1500000)]);assert.throws(()=>registry.add([pdf('B.pdf',1500000)]));assert.equal(registry.snapshot().documents.length,1);
});
test('lead picker assigns lead type and source authority acknowledgement is only required for general uploads',()=>{
 const registry=createOfferAttachments();registry.add([pdf('QA completed disclosure.pdf')],{lead:true});assert.equal(registry.snapshot().documents[0].type,'lead_based_paint');assert.equal(registry.validate(),true);assert.equal(registry.packet().length,1);registry.add([pdf('General.pdf')]);assert.throws(()=>registry.validate(),{code:'attachments_unacknowledged'});
});
test('IABS filename routes to Profile separately and never silently enters the packet',()=>{
 const registry=createOfferAttachments();assert.throws(()=>registry.add([pdf('my_IABS.pdf')]),{code:'profile_iabs_required'});assert.equal(registry.snapshot().documents.length,0);const independent=createOfferAttachments({routeIabsToProfile:false});independent.add([pdf('my_IABS.pdf')]);assert.equal(independent.snapshot().documents.length,1);
});
test('byte exports cannot mutate private registry and disposal clears all document state',()=>{
 const registry=createOfferAttachments();registry.add([pdf()]);const id=registry.snapshot().documents[0].id;registry.bytes(id).fill(0);assert.equal(registry.bytes(id)[0],37);registry.dispose();assert.throws(()=>registry.snapshot(),{code:'attachment_context_closed'});assert.throws(()=>registry.packet({acknowledged:true}),{code:'attachment_context_closed'});
});
test('base64 encoding preserves all byte values and padding across chunk boundaries',()=>{
 for(const length of [9,10,11,24575,24576,24577,50000]){const file=pdf('QA.pdf',length);for(let i=9;i<file.bytes.length;i++)file.bytes[i]=i%256;const registry=createOfferAttachments();registry.add([file]);assert.deepEqual(new Uint8Array(Buffer.from(registry.packet({acknowledged:true})[0].base64,'base64')),file.bytes);}
});
