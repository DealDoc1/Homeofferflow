const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{test}=require('node:test');
const file=path.join(__dirname,'../assets/txr1102-interview.js'),source=fs.readFileSync(file,'utf8'),model=require(file);
function values(changes={}){
 const data={landlord_one:'José 李 QA Landlord',landlord_two:'',property_address:'100 Fictional Lane',term_start:'2026-11-01',term_end:'2027-03-01',listing_price:'2,500',lease_min_months:'12',lease_max_months:'24',fee_scope:'with_other_broker',fee_basis:'month_percentage',fee_amount:'100',cobroker_basis:'month_percentage',cobroker_amount:'50',renewal_basis:'other',renewal_other:'No renewal compensation',sale_fee_basis:'percentage',sale_fee_amount:'0',mls_filing:'standard',internet_display:'full',make_ready:'not_authorized',hoa:'no',keybox:'yes',intermediary:'not_authorized',signer_plan:'clients_and_associate',addenda:[],...changes};
 return {get:key=>data[key]??'',getAll:key=>[...(data[key]||[])]};
}
test('maps only supported answers, strips currency commas, and preserves explicit zero',()=>{
 const result=model.collect(values({agent_user_id:'injected',_for_signing:true}));
 assert.deepEqual(result.clientNames,['José 李 QA Landlord']);assert.equal(result.agreementData.listing_price,'2500');assert.equal(result.agreementData.sale_fee_amount,'0');assert.equal(model.validateTerms(result),'');
 assert.ok(!('agent_user_id' in result.agreementData));assert.ok(!('_for_signing' in result.agreementData));
});
test('unknown age requests lease lead and flood without inventing landlord facts',()=>{
 assert.deepEqual(model.collect(values()).agreementData.addenda,['B','C']);
 assert.deepEqual(model.collect(values({built_before_1978:'no',addenda:['A','C']})).agreementData.addenda,['A','B']);
});
test('changed choices remove obsolete compensation, delay and make-ready answers',()=>{
 const a=model.collect(values({fee_scope:'broker_only',fee_basis:'other',fee_other:'Agreed service charge',fee_amount:'100',renewal_amount:'50',sale_fee_other:'stale',mls_filing:'none',mls_delay_days:'5',mls_delay_purpose:'stale',make_ready_limit:'500',make_ready_service_fee:'100'})).agreementData;
 assert.equal(a.fee_amount,'');assert.equal(a.renewal_amount,'');assert.equal(a.sale_fee_other,'');assert.equal(a.cobroker_basis,'');assert.equal(a.cobroker_amount,'');assert.equal(a.mls_delay_days,'');assert.equal(a.mls_delay_purpose,'');assert.equal(a.internet_display,'not_applicable');assert.equal(a.make_ready_limit,'');assert.equal(a.make_ready_service_fee,'');
});
test('excluded rental preferences and stale conditional details cannot leak into the agreement',()=>{
 let a=model.collect(values({include_rental_preferences:'no',animals:'permitted',animal_deposit:'500'})).agreementData;
 assert.equal(a.include_rental_preferences,false);assert.ok(!('animal_deposit' in a));
 a=model.collect(values({include_rental_preferences:'yes',animals:'not_permitted',animal_deposit:'500',rent_due:'first',rent_due_other:'stale',pool:'landlord',pool_contractor:'stale'})).agreementData;
 assert.equal(a.animal_deposit,'');assert.equal(a.rent_due_other,'');assert.equal(a.pool_contractor,'');assert.equal(a.yard,'unspecified');
});
test('reopening preserves saved legal terms and empty notice overrides; workspace cannot invent terms',()=>{
 const workspace={property_address:'New address',seller_names:['Landlord'],listing_price:'99999'};
 const initial=model.prefill(workspace);assert.ok(!('listing_price' in initial));
 const saved=model.prefill(workspace,{client_names:['Saved'],agreement_data:{property_address:'Saved address',fee_amount:'0',broker_notice_contacts:{address:''}}},{noticeContacts:{address:'Office'}});
 assert.equal(saved.property_address,'Saved address');assert.equal(saved.fee_amount,'0');assert.equal(saved.broker_notice_address,'');
});
test('validation rejects inverted lease terms and other-broker share above total',()=>{
 assert.match(model.validateTerms(model.collect(values({lease_min_months:'24',lease_max_months:'12'}))),/lease term/);
 assert.match(model.validateTerms(model.collect(values({cobroker_amount:'101'}))),/share cannot exceed/);
 assert.match(model.validateTerms(model.collect(values({renewal_other:''}))),/renewal compensation/);
});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function openingSetup(){
 const read=deferred(),requests=[];let creates=0;
 const root={document:{getElementById:()=>null,createElement:()=>{creates++;throw new Error('Stale account must not create DOM');}},hofAuth:{role:'agent',session:{user:{id:'actor'},access_token:'qa-token'}},hofLoadApprovedBrokerageSource:()=>read.promise,fetch:(url,options)=>{const pending=deferred();requests.push({url,options,...pending});return pending.promise;}};
 vm.runInNewContext(source,{window:root});return {root,read,requests,creates:()=>creates};
}
test('source and draft lookups discard work after account switch; duplicate opens collapse',async()=>{
 const x=openingSetup(),first=x.root.hofOpenTxr1102Draft(),second=x.root.hofOpenTxr1102Draft();x.root.hofAuth.session.user.id='other';x.read.resolve({id:'source'});await Promise.all([first,second]);assert.equal(x.creates(),0);
 const y=openingSetup(),pending=y.root.hofOpenTxr1102Draft({agreementId:'qa/id'});assert.match(y.requests[0].url,/txr1102_draft&agreement_id=qa%2Fid/);assert.equal(y.requests[0].options.cache,'no-store');assert.equal(y.requests[0].options.headers.Authorization,'Bearer qa-token');y.root.hofAuth.session.user.id='other';y.requests[0].resolve({ok:true,json:async()=>({agreement:{id:'qa'}})});await pending;assert.equal(y.creates(),0);
});
function submittingSetup(){
 const start=source.indexOf("    form.addEventListener('submit',async event=>{"),end=source.indexOf('\n    showStep();',start);assert.ok(start>0&&end>start);
 const requests=[],controls=[{disabled:false}],save={disabled:false,setAttribute(){}},back={disabled:false},status={textContent:'',appendChild(){}};let submit;
 const modal={isConnected:true,remove(){this.isConnected=false;}},form={addEventListener:(_,fn)=>{submit=fn;},querySelectorAll:()=>controls};
 const root={hofAuth:{session:{user:{id:'actor'},access_token:'qa-token'}},FormData:class{get(key){return values().get(key);}getAll(key){return values().getAll(key);}},fetch:(url,options)=>{const pending=deferred();requests.push({url,options,...pending});return pending.promise;}};
 const context=vm.createContext({root,form,modal,status,save,back,document:{createElement:()=>({addEventListener(){}})},validActor:()=>{if(root.hofAuth.session.user.id==='actor')return true;modal.remove();return false;},invalid:()=>false,collect:model.collect,validateTerms:model.validateTerms,approved:{id:'source'},sync:()=>{},openSaved:()=>{},step:5,busy:false,uncertain:false,saved:null});
 vm.runInContext(source.slice(start,end),context);
 return {context,requests,controls,save,status,modal,root,submit:()=>submit({preventDefault(){}}),reply:(index,body,code=200)=>requests[index].resolve({ok:code<300,status:code,json:async()=>body})};
}
test('submit freezes controls, suppresses duplicates and saves updates to the same versioned record',async()=>{
 const x=submittingSetup(),first=x.submit();await x.submit();assert.equal(x.requests.length,1);assert.equal(x.controls[0].disabled,true);x.reply(0,{agreement:{id:'saved',updated_at:'v1'}});await first;
 const next=x.submit(),body=JSON.parse(x.requests[1].options.body);assert.equal(body.action,'update_txr_1102_draft');assert.equal(body.agreementId,'saved');assert.equal(body.updatedAt,'v1');x.reply(1,{agreement:{id:'saved',updated_at:'v2'}});await next;assert.equal(x.save.disabled,false);
});
test('ambiguous or lost saves prevent blind duplicate creation',async()=>{
 for(const mode of ['lost','conflict','missing']){
  const x=submittingSetup(),first=x.submit();if(mode==='lost')x.requests[0].reject(new Error('lost response'));else if(mode==='conflict')x.reply(0,{refreshRequired:true},409);else x.reply(0,{});await first;assert.equal(x.save.disabled,true);await x.submit();assert.equal(x.requests.length,1);assert.match(x.status.textContent,/Check Prepared documents/);
 }
});
test('a changed account cannot show the previous actor’s save confirmation',async()=>{
 const x=submittingSetup(),first=x.submit();x.root.hofAuth.session.user.id='other';x.reply(0,{agreement:{id:'saved',updated_at:'v1'}});await first;assert.equal(x.modal.isConnected,false);assert.notEqual(x.status.className,'hof-iabs-status ready');
});

test('lease workspace opens the lease interview using only its own landlord/property details',async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const start=html.indexOf('  window.startListingAgreement ='),end=html.indexOf('  function listingWorkspaceLabel(',start);
 const calls=[],window={hofOpenTxr1101Draft:async options=>calls.push(['sale',options]),hofOpenTxr1102Draft:async options=>calls.push(['lease',options])};
 vm.runInNewContext(html.slice(start,end),{window,hofPlatform:{listingWorkspaces:[{id:'lease',listing_kind:'lease',property_address:'Saved rental',seller_names:['QA Landlord'],fee_amount:'999'}]},platformStatus(){throw new Error('Unexpected launch error');}});
 await window.startListingAgreement('lease');assert.equal(calls.length,1);assert.equal(calls[0][0],'lease');
 assert.equal(calls[0][1].workspace.property_address,'Saved rental');assert.deepEqual(Array.from(calls[0][1].workspace.seller_names),['QA Landlord']);assert.ok(!('fee_amount' in calls[0][1].workspace));
 await window.startListingAgreement('not-owned');assert.equal(calls.length,1);
});
