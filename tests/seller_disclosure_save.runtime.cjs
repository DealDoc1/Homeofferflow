const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const STAMP='2026-12-09T20:00:00Z',LATER='2026-12-09T20:01:00Z',ID='22222222-2222-4222-8222-222222222222';
function code(start,end){const a=html.indexOf(start),b=html.indexOf(end,a);assert.ok(a>=0&&b>a);return html.slice(a,b);}
function setup(){const fields=new Map(),requests=[],flags={current:true,status:409,result:{refreshRequired:true},refreshes:0,previews:0};
 const get=id=>{if(!fields.has(id))fields.set(id,{value:'',dataset:{},hidden:false,disabled:false,textContent:'',setAttribute(){},scrollIntoView(){},addEventListener:(event,fn)=>get(id)[event]=fn});return fields.get(id);};
 const card=get('hofSellerDisclosureCard'),cache=new Map(),retryPreview=get('hofRetrySellerPreview');card.querySelectorAll=()=>[];
 const draft={id:ID,updated_at:STAMP,property_address:'2 Original QA Road',seller_names:['Seller QA'],buyer_names:[],disclosure_source_id:'66666666-6666-4666-8666-666666666666',response_data:{range:'Y'},water_rights_data:{}};
 const root={hofAuth:{session:{access_token:'fictional'}},hofCustomerActionError:(_e,fallback)=>fallback};
 const c={root,window:root,card,draftCache:cache,loadedSellerDisclosureSnapshots:new WeakMap(),document:{getElementById:get,querySelectorAll:()=>[]},Date,Number,console:{warn(){},error(){}},
   activeSellerDisclosurePreview:null,syncWaterRightsVisibility(){},syncDisclosureDetails(){},retryPreview,isCurrent:()=>flags.current,
   collectDisclosureResponses:(_card,kind,base)=>({...base}),refreshDrafts:async()=>{flags.refreshes++;cache.set(ID,{...draft,updated_at:LATER});},
   previewSellerDisclosure:async()=>{flags.previews++;},fetch:async(url,init)=>{requests.push({url,body:JSON.parse(init.body)});return Response.json(flags.result,{status:flags.status});}};
 vm.createContext(c);vm.runInContext(code('  root.loadSellerDisclosureDraft = function','  let listingDisclosureHandoffRevision'),c);
 vm.runInContext(code("    document.getElementById('hofSaveSellerDraft').addEventListener", "    document.getElementById('hofSellerEmail').addEventListener"),c);
 cache.set(ID,draft);root.loadSellerDisclosureDraft(ID);return {root,card,cache,draft,flags,get,requests,context:c,save:()=>get('hofSaveSellerDraft').click()};}

test('opened disclosure pins its displayed version even when saved-list refresh changes the cache',async()=>{
 const f=setup();f.get('hofSellerAddress').value='Unsaved QA edit';f.cache.set(ID,{...f.draft,updated_at:LATER,response_data:{notes:'Different cached detail'}});await f.save();
 assert.equal(f.requests[0].body.expectedUpdatedAt,STAMP);assert.equal(f.requests[0].body.responseData.range,'Y');assert.equal(f.requests[0].body.responseData.notes,undefined);assert.equal(f.get('hofSellerAddress').value,'Unsaved QA edit');assert.equal(f.card.dataset.loadedDraftUpdatedAt,STAMP);
 assert.match(f.get('hofSellerDraftStatus').textContent,/entries are still here/);assert.equal(f.flags.previews,0);assert.equal(f.get('hofSaveSellerDraft').disabled,false);
 assert.equal(f.card.dataset.loadedDraftId,ID);assert.equal(f.card.dataset.sellerDraftId,undefined);assert.equal(f.get('hofSendSellerReview').disabled,true);
});
test('explicit reopening adopts the saved version; a successful save pins its new returned version immediately',async()=>{
 const f=setup();await f.save();f.root.loadSellerDisclosureDraft(ID);assert.equal(f.card.dataset.loadedDraftUpdatedAt,LATER);
 f.flags.status=200;f.flags.result={draft:{...f.draft,updated_at:'2026-12-09T20:02:00Z',response_data:{notes:'Fresh verified detail'}}};await f.save();
 assert.equal(f.requests.at(-1).body.expectedUpdatedAt,LATER);assert.equal(f.card.dataset.loadedDraftUpdatedAt,'2026-12-09T20:02:00Z');assert.equal(f.flags.previews,1);
 await f.save();assert.equal(f.requests.at(-1).body.expectedUpdatedAt,'2026-12-09T20:02:00Z');assert.equal(f.requests.at(-1).body.responseData.notes,'Fresh verified detail');
});
test('new disclosure creates without edit version then subsequent saves use the returned identity/version',async()=>{
 const f=setup();delete f.card.dataset.loadedDraftId;delete f.card.dataset.loadedDraftUpdatedAt;f.flags.status=201;f.flags.result={draft:{...f.draft,updated_at:LATER}};
 await f.save();assert.equal(f.requests[0].body.action,'create_seller_disclosure_draft');assert.equal(Object.hasOwn(f.requests[0].body,'expectedUpdatedAt'),false);
 f.flags.status=200;await f.save();assert.equal(f.requests[1].body.action,'update_seller_disclosure_draft');assert.equal(f.requests[1].body.expectedUpdatedAt,LATER);
});
test('unconfirmed or foreign replies preserve the old loaded version and do not open a success preview',async()=>{
 for(const draft of [{id:ID},{...setup().draft,id:'foreign',updated_at:LATER}]){const f=setup();f.flags.status=200;f.flags.result={draft};await f.save();
 assert.equal(f.flags.previews,0);assert.equal(f.card.dataset.loadedDraftUpdatedAt,STAMP);assert.match(f.get('hofSellerDraftStatus').textContent,/couldn’t confirm/);}
});
test('stale account replies cannot replace the loaded save version or start a preview',async()=>{
 const f=setup();f.flags.current=false;f.flags.status=200;f.flags.result={draft:{...f.draft,updated_at:LATER}};await f.save();assert.equal(f.flags.previews,0);assert.equal(f.card.dataset.loadedDraftUpdatedAt,STAMP);
});

test('loaded database timestamp retains all microseconds when constructing the save request',async()=>{
 const f=setup(),stamp='2026-12-09T20:00:00.123456+00:00';f.cache.set(ID,{...f.draft,updated_at:stamp});f.root.loadSellerDisclosureDraft(ID);await f.save();
 assert.equal(f.requests[0].body.expectedUpdatedAt,stamp);
});

test('starting a save cancels a previous preview so a late PDF cannot replace conflict guidance',async()=>{
 const f=setup();let aborted=0;f.context.activeSellerDisclosurePreview={abort(){aborted++;}};await f.save();assert.equal(aborted,1);assert.equal(f.flags.previews,0);
 assert.match(f.get('hofSellerDraftStatus').textContent,/changed while you were editing/);
});
