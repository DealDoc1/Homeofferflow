import test from 'node:test';
import assert from 'node:assert/strict';
import {createAmendmentInterviewModel} from '../src/amendment/amendment-interview-model.mjs';
import {createAmendmentInterviewScreen} from '../src/amendment/amendment-interview-screen.mjs';
import {amendmentValues} from './helpers/amendment-interview-values.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sourceId='11111111-1111-4111-8111-111111111111',requestId='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
function fixture(changes=['repairs'],{save=null}={}){
 const model=createAmendmentInterviewModel({userId:owner,initialValues:{...amendmentValues,...Object.fromEntries(changes.map(code=>['amendmentChange:'+code,true]))}});
 let saved=0,closed=0,current=true;const ui=listingInterviewHost({model,userId:owner,sourceId,sourceRevision:'amendment-component-qa',isCurrent:()=>current,
 onSave:async answers=>{saved++;if(save)return save(answers);return {requestId,agreement:{id,userId:owner,formCode:model.formCode,sourceId,sourceRevision:'amendment-component-qa',clientNames:answers.clientNames}};},
 onRecover:async()=>({kind:'not_found'}),onClose:()=>closed++},{factory:createAmendmentInterviewScreen});
 return {ui,model,saved:()=>saved,closed:()=>closed,hide:()=>{current=false;}};
}
function review(ui){for(let i=0;i<20&&ui.button('Continue');i++){ui.button('Continue').props.onPress();ui.render();}assert.ok(ui.button('Save amendment draft'));}
const choice=(ui,label)=>ui.nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label);

test('all four parties and only chosen terms appear in review; explicit draft save has no signature claim',async()=>{
 const f=fixture(['sales_price','repairs','option_waiver']);review(f.ui);
 assert.match(f.ui.text,/\$500,000.00/);assert.match(f.ui.text,/Buyer Two QA/);assert.match(f.ui.text,/Seller Two QA/);assert.match(f.ui.text,/Agreed repairs — café 李/);assert.doesNotMatch(f.ui.text,/New closing date|Paragraph 12B settlement expenses|New Buyer Approval/);
 assert.equal(f.saved(),0);await f.ui.button('Save amendment draft').props.onPress();f.ui.render();assert.equal(f.saved(),1);assert.match(f.ui.text,/Amendment draft saved/);assert.match(f.ui.text,/before requesting signatures/);f.ui.unmount();
});

test('checkbox dependencies are visibly disabled and cannot override the canonical option choice',()=>{
 const f=fixture(['option_extension']);f.ui.button('Continue').props.onPress();f.ui.render();
 const waiver=choice(f.ui,'Waive the unrestricted option-period termination right');assert.equal(waiver.props.disabled,true);assert.equal(waiver.props.accessibilityState.disabled,true);waiver.props.onPress();assert.equal(f.model.getValues()['amendmentChange:option_waiver'],false);f.ui.unmount();
});

test('typing stays stable and white, and deselected change answers remain without entering review',()=>{
 const f=fixture();f.ui.button('Continue').props.onPress();f.ui.render();f.ui.button('Continue').props.onPress();f.ui.render();
 const label='Repairs and treatments Seller will complete',key=f.ui.input(label).key;
 for(const value of ['Q','QA','QA café 李']){f.ui.input(label).props.onChangeText(value);f.ui.render();assert.equal(f.ui.input(label).key,key);assert.equal(f.ui.input(label).props.style.color,'#ffffff');}
 f.ui.button('Back').props.onPress();f.ui.render();choice(f.ui,'Add or change Seller repairs or treatments').props.onPress();f.ui.render();assert.equal(f.model.getValues().repairsText,'QA café 李');assert.equal(f.model.getSteps().some(s=>s.id==='repairs'),false);f.ui.unmount();
});

test('invalid final data returns to its question without saving; uncertain save stays recoverable and blocks another write',async()=>{
 const f=fixture();review(f.ui);f.model.set('repairsText','');await f.ui.button('Save amendment draft').props.onPress();f.ui.render();assert.ok(f.ui.input('Repairs and treatments Seller will complete'));assert.match(f.ui.text,/Complete the highlighted entries/);assert.equal(f.saved(),0);f.ui.unmount();
 const lost=fixture(['repairs'],{save:async()=>{throw Error('PRIVATE');}});review(lost.ui);await lost.ui.button('Save amendment draft').props.onPress();lost.ui.render();assert.equal(lost.saved(),1);assert.ok(lost.ui.button('Check saved document'));assert.equal(lost.ui.button('Save amendment draft').props.disabled,true);await lost.ui.button('Save amendment draft').props.onPress();assert.equal(lost.saved(),1);assert.doesNotMatch(lost.ui.text,/PRIVATE/);lost.ui.unmount();
});

test('dirty exit uses existing discard confirmation and stale callbacks cannot save',async()=>{
 const f=fixture();f.ui.input('Buyer 1 full name').props.onChangeText('Updated Buyer');f.ui.render();f.ui.button('Back to your workspace').props.onPress();assert.equal(f.ui.alerts.length,1);assert.equal(f.closed(),0);
 f.ui.alerts[0][2].find(x=>x.text==='Keep editing').onPress();review(f.ui);const save=f.ui.button('Save amendment draft').props.onPress;f.hide();await save();assert.equal(f.saved(),0);f.ui.unmount();
});

test('obsolete amendment leave choices cannot discard newer entries or reopen a closed interview',()=>{
 const f=fixture();f.ui.input('Buyer 1 full name').props.onChangeText('Retained Buyer');f.ui.render();
 f.ui.back();const old=f.ui.alerts[0];old[2][0].onPress();f.ui.back();
 old[2][1].onPress();assert.equal(f.closed(),0);old[2][0].onPress();
 f.ui.input('Buyer 1 full name').props.onChangeText('Unintended Buyer');f.ui.render();
 assert.equal(f.ui.input('Buyer 1 full name').props.value,'Retained Buyer');
 const leave=f.ui.alerts[1][2][1].onPress;leave();leave();assert.equal(f.closed(),1);
 assert.equal(f.saved(),0);f.ui.unmount();
});
