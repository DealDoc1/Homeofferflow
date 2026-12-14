import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { createOfferInterviewScreen } from '../src/interview/offer-interview-screen.mjs';
import { HOME_OFFER_FLOW_COLORS as colors } from '../src/theme/homeofferflow-colors.mjs';
import { COMPLETE_AGENT_OFFER_ANSWERS as answers } from './fixtures/offer-interview-answers.mjs';
function fixture(props={}) {
  const slots=[],effects=[],cleanups=[],alerts=[],nodes=[];let cursor=0,closed=0;
  const hooks={...React,useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value}];},useRef:initial=>{const i=cursor++;if(!(i in slots))slots[i]={current:initial};return slots[i];},useEffect:(fn,deps)=>{const i=cursor++,old=slots[i];if(!old||deps.some((d,j)=>d!==old[j])){slots[i]=deps;effects.push(fn);}}};
  const Component=createOfferInterviewScreen({React:hooks,colors,...Object.fromEntries(['SafeAreaView','View','Text','TextInput','Pressable','ScrollView','DateInput'].map(k=>[k,k])),Alert:{alert:(...args)=>alerts.push(args)},BackHandler:{addEventListener:()=>({remove(){}})},Keyboard:{dismiss(){}}});
  const options={initialAnswers:answers,onClose:()=>closed++,...props};
  const visit=e=>{if(!e||typeof e!=='object')return;if(Array.isArray(e))return e.forEach(visit);nodes.push(e);visit(e.props?.children);};
  const render=()=>{cursor=0;nodes.length=0;visit(Component(options));while(effects.length){const cleanup=effects.shift()();if(cleanup)cleanups.push(cleanup);}return ui;};
  const ui={render,nodes,alerts,slots,closed:()=>closed,unmount:()=>cleanups.forEach(fn=>fn()),text:()=>nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).filter(x=>typeof x==='string').join(' '),button:label=>nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label),input:label=>nodes.find(n=>n.type==='TextInput'&&n.props.accessibilityLabel===label),title:()=>nodes.find(n=>n.type==='Text'&&n.props.accessibilityRole==='header')?.props.children};
  ui.goTo=title=>{for(let i=0;i<8&&ui.title()!==title;i++){const action=ui.button('Continue')||ui.button('Review offer');assert.ok(action,`Cannot reach ${title}`);action.props.onPress();render();}assert.equal(ui.title(),title);};
  return render();
}
function dirtyInterview(props={}) {
 const ui=fixture(props);ui.goTo('Parties & Contact');
 ui.input('Buyer / Client 1 First Name').props.onChangeText('Unsaved QA');ui.render();return ui;
}
test('exit confirmation expires when its interview unmounts',()=>{
 const ui=dirtyInterview();ui.button('Back to your workspace').props.onPress();
 const leave=ui.alerts[0][2][1].onPress;ui.unmount();leave();
 assert.equal(ui.closed(),0);
});
test('only one exit dialog may be active and its actions are single use',()=>{
 const ui=dirtyInterview();ui.button('Back to your workspace').props.onPress();
 ui.button('Back to your workspace').props.onPress();assert.equal(ui.alerts.length,1);
 ui.alerts[0][2][0].onPress();assert.equal(ui.closed(),0);
 ui.button('Back to your workspace').props.onPress();assert.equal(ui.alerts.length,2);
 ui.alerts[0][2][1].onPress();assert.equal(ui.closed(),0);
 ui.alerts[1][2][1].onPress();ui.alerts[1][2][1].onPress();assert.equal(ui.closed(),1);
});
test('dismissing exit confirmation keeps entries and invalidates a delayed destructive action',()=>{
 const ui=dirtyInterview();ui.button('Back to your workspace').props.onPress();
 const prompt=ui.alerts[0];prompt[3].onDismiss();prompt[2][1].onPress();
 assert.equal(ui.closed(),0);assert.equal(ui.input('Buyer / Client 1 First Name').props.value,'Unsaved QA');
 ui.button('Back to your workspace').props.onPress();assert.equal(ui.alerts.length,2);
});
test('an exit decision cannot interrupt a save started after its dialog opened',async()=>{
 let finish;
 const ui=dirtyInterview({onSave:()=>new Promise(resolve=>{finish=resolve;})});
 ui.button('Back to your workspace').props.onPress();const leave=ui.alerts[0][2][1].onPress;
 const pending=ui.button('Save draft').props.onPress();leave();assert.equal(ui.closed(),0);
 finish({id:'qa-saved'});await pending;ui.render();
 leave();assert.equal(ui.closed(),0);
 ui.button('Back to your workspace').props.onPress();assert.equal(ui.closed(),1);
});
test('a retained close button cannot close a screen after its interview unmounts',()=>{
 const ui=fixture(),close=ui.button('Back to your workspace').props.onPress;
 ui.unmount();close();assert.equal(ui.closed(),0);
});
test('native screen renders canonical terms and property-first questions with no web capability',()=>{
 const ui=fixture();assert.equal(ui.title(),'Disclaimer');assert.match(ui.text(),/HomeOfferFlow is form-completion software/);ui.button('Continue').props.onPress();ui.render();assert.equal(ui.title(),'Property & Leases');assert.ok(ui.input('Property Address'));assert.ok(!ui.text().includes('Continue on website'));
});
test('unacknowledged terms stay on the disclaimer and announce the required action',()=>{
 const ui=fixture({initialAnswers:{...answers,termsAccepted:false}});ui.button('Continue').props.onPress();ui.render();assert.equal(ui.title(),'Disclaimer');assert.match(ui.text(),/Acknowledge the terms above/);
});
test('buyer names remain editable across repeated keystrokes with stable field identity',()=>{
 const ui=fixture();ui.goTo('Parties & Contact');let input=ui.input('Buyer / Client 1 First Name');assert.ok(input);const type=input.type;
 for(const value of ['C','Ca','Car','Carv']){input.props.onChangeText(value);ui.render();input=ui.input('Buyer / Client 1 First Name');assert.equal(input.props.value,value);assert.equal(input.type,type);}
});
test('invalid current-step answers stay in place and target the named input',()=>{
 const ui=fixture({initialAnswers:{...answers,buyerEmail:'invalid'}});ui.goTo('Parties & Contact');let focuses=0;ui.input('Buyer Email').props.ref({focus:()=>focuses++});ui.button('Continue').props.onPress();ui.render();assert.equal(ui.title(),'Parties & Contact');assert.match(ui.text(),/valid buyer email/);assert.equal(ui.input('Buyer Email').props['aria-invalid'],true);assert.ok(focuses>0);
});
test('financing and HOA choices immediately show matching native follow-up fields',()=>{
 const ui=fixture();ui.goTo('Price & Financing');assert.equal(ui.input('Loan Term Years'),undefined);const conventional=ui.nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel.startsWith('Conventional Loan'));assert.ok(conventional);conventional.props.onPress();ui.render();assert.ok(ui.input('Loan Term Years'));assert.equal(ui.input('Loan Term Years').props.value,'30');
});
test('confirmed save announces success; failed or unconfirmed save retains entries with recovery',async()=>{
 let payload;const ui=fixture({onSave:async value=>{payload=value;return {id:'qa-draft'};}});await ui.button('Save draft').props.onPress();ui.render();assert.match(ui.text(),/Draft saved/);assert.equal(payload.data.buyer1,'QA Buyer');assert.equal(payload.answers.buyer1First,'QA');
 const failed=fixture({onSave:async()=>({})});await failed.button('Save draft').props.onPress();failed.render();assert.match(failed.text(),/could not be confirmed/);assert.doesNotMatch(failed.text(),/Draft saved\./);
});
test('rapid duplicate saves are suppressed and leaving dirty work needs confirmation',async()=>{
 let finish,saves=0;const ui=fixture({onSave:async()=>{saves++;return new Promise(r=>{finish=r})}});ui.goTo('Parties & Contact');ui.input('Buyer / Client 1 First Name').props.onChangeText('Different');ui.render();const first=ui.button('Save draft').props.onPress();await ui.button('Save draft').props.onPress();assert.equal(saves,1);ui.button('Back to your workspace').props.onPress();assert.equal(ui.closed(),0);finish({id:'qa'});await first;ui.render();ui.button('Back to your workspace').props.onPress();assert.equal(ui.closed(),1);
 const dirty=fixture();dirty.goTo('Parties & Contact');dirty.input('Buyer / Client 1 First Name').props.onChangeText('Changed');dirty.render();dirty.button('Back to your workspace').props.onPress();assert.equal(dirty.closed(),0);assert.equal(dirty.alerts[0][0],'Leave this offer?');dirty.alerts[0][2][1].onPress();assert.equal(dirty.closed(),1);
});
test('review contains selected saved terms and forwards data to document review only after validation',async()=>{
 let payload;const ui=fixture({onReview:async p=>{payload=p;}});ui.goTo('Review your offer');assert.match(ui.text(),/QA Buyer|QA/);assert.match(ui.text(),/100 Fictional QA Way/);assert.ok(ui.button('Continue to documents'));await ui.button('Continue to documents').props.onPress();assert.equal(payload.data.price,500000.55);assert.equal(payload.data.financing,'cash');
});
test('late save results cannot change the screen after it unmounts',async()=>{
 let finish;const ui=fixture({onSave:()=>new Promise(r=>{finish=r})});const pending=ui.button('Save draft').props.onPress();ui.unmount();finish({id:'qa'});await pending;ui.render();assert.doesNotMatch(ui.text(),/Draft saved\./);
});

test('HOA follow-ups appear and disappear immediately when the source choice changes',()=>{
 const ui=fixture();ui.goTo('HOA & Addenda');assert.equal(ui.input('HOA / POA Name'),undefined);
 ui.nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel.startsWith('Yes — HOA property')).props.onPress();ui.render();assert.ok(ui.input('HOA / POA Name'));
 ui.nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel.startsWith('No HOA')).props.onPress();ui.render();assert.equal(ui.input('HOA / POA Name'),undefined);
});
test('pending draft save and missing review adapters never imply the offer was sent',async()=>{
 const ui=fixture();assert.equal(ui.button('Save draft').props.disabled,true);ui.goTo('Review your offer');assert.equal(ui.button('Continue to documents').props.disabled,true);assert.doesNotMatch(ui.text(),/Offer sent|Packet delivered|Signatures complete/);
});

test('duplicate Continue or Previous taps before rerender cannot skip an interview step',()=>{
 const ui=fixture();const next=ui.button('Continue');next.props.onPress();next.props.onPress();ui.render();assert.equal(ui.title(),'Property & Leases');const previous=ui.button('Previous step');previous.props.onPress();previous.props.onPress();ui.render();assert.equal(ui.title(),'Disclaimer');
});

test('native screen opens a complete cloud interview before editing and shows fixed actionable save errors',async()=>{
 const sourceData=createOfferData();const ui=fixture({initialAnswers:{termsAccepted:true},initialOfferData:sourceData,onSave:async()=>{throw Object.assign(Error('private-provider-data'),{code:'empty_draft'});}});ui.goTo('Parties & Contact');assert.equal(ui.input('Buyer / Client 1 First Name').props.value,'QA');await ui.button('Save draft').props.onPress();ui.render();assert.match(ui.text(),/Add a property address/);assert.doesNotMatch(ui.text(),/private-provider-data/);
});
function createOfferData(){return {userType:'agent',buyer1:'QA Buyer',buyerEmail:answers.buyerEmail,buyerPhone:answers.buyerPhone,buyerMailAddr:answers.buyerMailAddr,seller:'QA Seller',address:answers.propAddress,city:answers.propCity,county:answers.propCounty,zip:answers.propZip,leases:'no',agentName:'QA Agent',agentLicense:'0000000',agentEmail:answers.agentEmailQuick,agentPhone:answers.agentPhoneQuick,price:500000.55,financing:'cash',earnest:0,optionFee:0,optionDays:'0'};}

test('native address selections apply through the real interview model before the next draft save',async()=>{
 let saved;const lookup={};const ui=fixture({addressLookup:lookup,onSave:async payload=>{saved=payload;return {id:'qa'};}});ui.goTo('Property & Leases');const address=ui.nodes.find(n=>typeof n.type==='function'&&n.props.fieldId==='propAddress');assert.ok(address);assert.equal(address.props.lookup,lookup);const part=(type,long,short=long)=>({types:[type],long_name:long,short_name:short});address.props.onSelectAddress({placeId:'QA',formattedAddress:'200 QA Lane, Sherman, TX',components:[part('street_number','200'),part('route','QA Lane'),part('locality','Sherman'),part('administrative_area_level_1','Texas','TX'),part('administrative_area_level_2','Grayson County'),part('postal_code','75090')]});ui.render();await ui.button('Save draft').props.onPress();assert.equal(saved.data.address,'200 QA Lane');assert.equal(saved.data.city,'Sherman');assert.equal(saved.data.county,'Grayson');assert.equal(saved.data.zip,'75090');
});

test('an unresolved address selection blocks saving or advancing even through callbacks captured before rerender',async()=>{
 let saves=0;const ui=fixture({addressLookup:{},onSave:async()=>{saves++;return {id:'qa'};}});ui.goTo('Property & Leases');const address=ui.nodes.find(n=>typeof n.type==='function'&&n.props.fieldId==='propAddress'),save=ui.button('Save draft'),next=ui.button('Continue');address.props.onSelecting(true);await save.props.onPress();next.props.onPress();ui.render();assert.equal(saves,0);assert.equal(ui.title(),'Property & Leases');assert.equal(ui.button('Save draft').props.disabled,true);address.props.onSelecting(false);ui.render();assert.equal(ui.button('Save draft').props.disabled,false);await ui.button('Save draft').props.onPress();assert.equal(saves,1);
});

const attachmentPdf=name=>({name,mimeType:'application/pdf',bytes:new TextEncoder().encode('%PDF-1.7\nQA')});
const uploadAck=ui=>ui.nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityRole==='checkbox'&&n.props.accessibilityLabel?.startsWith('I reviewed the uploaded PDFs'));
test('actual PDF selection is labelled, authority-confirmed and forwarded only to packet review',async()=>{
 let saved,reviewed;const original=attachmentPdf('QA Survey.pdf');const ui=fixture({onChooseDocument:async()=>[original],onSave:async payload=>{saved=payload;return {id:'qa'};},onReview:async payload=>{reviewed=payload;}});ui.goTo('HOA & Addenda');await ui.button('Choose PDF').props.onPress();ui.render();assert.match(ui.text(),/QA Survey.pdf/);assert.ok(ui.button('Document type for QA Survey.pdf: Survey / T-47'));ui.button('Continue').props.onPress();ui.render();assert.equal(ui.title(),'HOA & Addenda');assert.match(ui.text(),/confirm that you have authority/);uploadAck(ui).props.onPress();ui.render();await ui.button('Save draft').props.onPress();assert.deepEqual(saved.data.uploadedDocNames,['QA Survey.pdf']);assert.equal(saved.uploadedDisclosureDocs,undefined);assert.equal(JSON.stringify(saved).includes('base64'),false);ui.goTo('Review your offer');await ui.button('Continue to documents').props.onPress();assert.equal(reviewed.uploadedDisclosureDocs.length,1);assert.deepEqual(new Uint8Array(Buffer.from(reviewed.uploadedDisclosureDocs[0].base64,'base64')),original.bytes);assert.equal(reviewed.data.uploadedDisclosureDocs,undefined);
});
test('reordering, changing a label or removing an attachment resets authority acknowledgement',async()=>{
 const ui=fixture({onChooseDocument:async()=>[attachmentPdf('A.pdf'),attachmentPdf('B.pdf')]});ui.goTo('HOA & Addenda');await ui.button('Choose PDF').props.onPress();ui.render();uploadAck(ui).props.onPress();ui.render();assert.equal(uploadAck(ui).props.accessibilityState.checked,true);ui.button('Move earlier: B.pdf').props.onPress();ui.render();assert.equal(uploadAck(ui).props.accessibilityState.checked,false);assert.ok(ui.text().indexOf('1. B.pdf')<ui.text().indexOf('2. A.pdf'));ui.button('Document type for B.pdf: Other uploaded document').props.onPress();ui.render();ui.button("Seller's Disclosure").props.onPress();ui.render();assert.match(ui.text(),/Check the seller’s signing date/);ui.button('Remove PDF: A.pdf').props.onPress();ui.render();assert.doesNotMatch(ui.text(),/2\. A.pdf/);
});
test('saved filenames require actual reattachment or explicit removal and filename-only callbacks cannot invent files',async()=>{
 const ui=fixture({initialOfferData:{uploadedDocNames:['Missing.pdf']},onChooseDocument:async()=>({name:'Missing.pdf'})});ui.goTo('HOA & Addenda');assert.match(ui.text(),/Files needed: Missing.pdf/);ui.button('Continue').props.onPress();ui.render();assert.match(ui.text(),/Some saved files are missing/);await ui.button('Choose PDF').props.onPress();ui.render();assert.match(ui.text(),/could not be added/);assert.match(ui.text(),/Files needed/);ui.button('Remove missing files').props.onPress();ui.render();assert.doesNotMatch(ui.text(),/Files needed/);
});
test('native attachment preview receives copied original bytes and unmounted picker results cannot attach files',async()=>{
 let opened;const ui=fixture({onChooseDocument:async()=>[attachmentPdf('QA.pdf')],onPreviewAttachment:async doc=>{opened=doc;}});ui.goTo('HOA & Addenda');await ui.button('Choose PDF').props.onPress();ui.render();await ui.button('Open PDF: QA.pdf').props.onPress();assert.equal(opened.name,'QA.pdf');assert.equal(opened.bytes[0],37);opened.bytes.fill(0);await ui.button('Open PDF: QA.pdf').props.onPress();assert.equal(opened.bytes[0],37);
 let finish;const other=fixture({onChooseDocument:()=>new Promise(resolve=>{finish=resolve;})});other.goTo('HOA & Addenda');const selection=other.button('Choose PDF').props.onPress();other.unmount();finish([attachmentPdf('Late.pdf')]);await selection;assert.doesNotMatch(other.text(),/Late.pdf/);
});

test('profile-filled native contact fields stay editable and save the typed value instead of stale defaults',async()=>{const initial={...answers};for(const key of ['agentNameQuick','agentName','agentLicenseQuick','agentLicense','agentEmailQuick','agentEmail','agentPhoneQuick','agentPhone','agentBrokerageQuick','agentBrokerage','agentBrokerLicenseQuick','agentBrokerLicense'])initial[key]='';let saved;const ui=fixture({initialAnswers:initial,profileDefaults:{role:'agent',accountProfile:{agent_name:'Profile Agent',agent_email:'profile@example.com',license_number:'123456',agent_phone:'2145550100'},session:{user:{email:'login@example.com'}}},onSave:async value=>{saved=value;return {id:'saved'};}});ui.goTo('Parties & Contact');assert.match(ui.text(),/saved contact details/);assert.equal(ui.input('Your Agent Name').props.value,'Profile Agent');for(const value of ['T','Ty','Typed Agent']){ui.input('Your Agent Name').props.onChangeText(value);ui.render();assert.equal(ui.input('Your Agent Name').props.value,value);}await ui.button('Save draft').props.onPress();assert.equal(saved.data.agentName,'Typed Agent');assert.equal(saved.data.agentEmail,'profile@example.com');});

test('closing and temporary-lease dates use the native calendar and save unchanged calendar-only values',async()=>{
 for(const [possession,extra] of [['closing',null],['sellerTemporaryLease','Lease termination date'],['buyerTemporaryLease','Lease start date']]){
  let saved;const ui=fixture({initialAnswers:{...answers,possession},onSave:async payload=>{saved=payload;return{id:'fixture'};}});ui.goTo('Closing & Agents');
  const closing=ui.nodes.find(n=>n.type==='DateInput'&&n.props.label==='Target Closing Date');assert.ok(closing);assert.equal(closing.props.value,'2027-01-20');assert.equal(closing.props.contextKey,'step7:closingDate');
  assert.equal(ui.input('Target Closing Date'),undefined);closing.props.onChange('2028-02-29');ui.render();
  if(extra){const lease=ui.nodes.find(n=>n.type==='DateInput'&&n.props.label===extra);assert.ok(lease);lease.props.onChange('2028-03-02');ui.render();}
  await ui.button('Save draft').props.onPress();assert.equal(saved.answers.closingDate,'2028-02-29');assert.equal(saved.data.closingDate,'2028-02-29');
  if(extra)assert.equal(saved.answers[possession==='sellerTemporaryLease'?'sellerTemporaryLeaseTerminationDate':'buyerTemporaryLeaseStartDate'],'2028-03-02');ui.unmount();
 }
});
test('sale contingency and backup dates use the same native calendar controls',()=>{
 const ui=fixture({initialAnswers:{...answers,saleContingency:'yes',backupOffer:'yes'}});ui.goTo('HOA & Addenda');
 for(const label of ['Sale Contingency Deadline','First Contract Date','Backup Termination Date']){const date=ui.nodes.find(n=>n.type==='DateInput'&&n.props.label===label);assert.ok(date,label);assert.equal(date.props.disabled,false);assert.match(date.props.contextKey,/^step5:/);assert.equal(ui.input(label),undefined);}ui.unmount();
});
test('blank or cleared closing dates stay blank and the shared validation blocks review',()=>{
 const ui=fixture({initialAnswers:{...answers,closingDate:''}});ui.goTo('Closing & Agents');let date=ui.nodes.find(n=>n.type==='DateInput'&&n.props.label==='Target Closing Date');assert.equal(date.props.value,'');ui.button('Review offer').props.onPress();ui.render();assert.equal(ui.title(),'Closing & Agents');assert.match(ui.text(),/closing date/i);
 date=ui.nodes.find(n=>n.type==='DateInput'&&n.props.label==='Target Closing Date');date.props.onChange('2028-02-29');ui.render();date=ui.nodes.find(n=>n.type==='DateInput'&&n.props.label==='Target Closing Date');date.props.onChange('');ui.render();assert.equal(ui.nodes.find(n=>n.type==='DateInput'&&n.props.label==='Target Closing Date').props.value,'');ui.unmount();
});
test('busy and unmounted offer screens ignore late native date selection',async()=>{
 let finish,saved;const wait=new Promise(resolve=>{finish=resolve;});const ui=fixture({onSave:async payload=>{saved=payload;await wait;return{id:'fixture'};}});ui.goTo('Closing & Agents');const old=ui.nodes.find(n=>n.type==='DateInput'&&n.props.label==='Target Closing Date');const work=ui.button('Save draft').props.onPress();ui.render();assert.equal(ui.nodes.find(n=>n.type==='DateInput'&&n.props.label==='Target Closing Date').props.disabled,true);old.props.onChange('2029-01-01');ui.render();assert.equal(saved.answers.closingDate,'2027-01-20');ui.unmount();const before=JSON.stringify(ui.slots);old.props.onChange('2030-01-01');assert.equal(JSON.stringify(ui.slots),before);finish();await work;
});
