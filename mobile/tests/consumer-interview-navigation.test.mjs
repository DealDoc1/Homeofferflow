import test from 'node:test';
import assert from 'node:assert/strict';
import {createConsumerInterviewModel} from '../src/consumer/consumer-interview-model.mjs';
import {createConsumerInterviewScreen} from '../src/consumer/consumer-interview-screen.mjs';
import {createDisclosureInterviewModel} from '../src/disclosure/disclosure-interview-model.mjs';
import {createDisclosureInterviewScreen} from '../src/disclosure/disclosure-interview-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
import {consumerValues,owner,sourceId,requestId} from './helpers/consumer-form-fixture.mjs';

function fixture(disclosure=false){
 const model=disclosure?createDisclosureInterviewModel({userId:owner,waterAvailable:true}):createConsumerInterviewModel({userId:owner,formCode:'TXR-1506'});
 if(disclosure){model.set('propertyAddress','2 Fictional QA Road');model.set('sellerOne','QA José 李');}
 else for(const [key,value] of Object.entries(consumerValues['TXR-1506']))model.set(key,value);
 let current=true,dismissed=0,saves=0;const scrolled=[];
 const factory=ui=>(disclosure?createDisclosureInterviewScreen:createConsumerInterviewScreen)({...ui,Keyboard:{dismiss(){dismissed++;}}});
 const ui=listingInterviewHost({model,userId:owner,sourceId,sourceRevision:'qa-navigation',isCurrent:()=>current,
  onSave:async()=>{saves++;return {requestId,agreement:{id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',userId:owner,formCode:model.formCode,sourceId,sourceRevision:'qa-navigation',clientNames:['QA José 李']}};},
  onRecover:async()=>({kind:'not_found'}),onClose(){}},{factory});
 ui.nodes.find(n=>n.type==='ScrollView').props.ref.current={scrollTo:options=>scrolled.push(options)};
 return {ui,model,scrolled,dismissed:()=>dismissed,saves:()=>saves,hide:()=>{current=false;}};
}

for(const disclosure of [false,true])test(`${disclosure?'seller disclosure':'consumer notice'} moves new steps and back navigation to the top without resetting typing`,()=>{
 const f=fixture(disclosure),ui=f.ui;
 ui.button('Continue').props.onPress();ui.render();
 assert.deepEqual(f.scrolled,[{y:0,animated:false}]);
 const before=f.dismissed();ui.render();assert.equal(f.scrolled.length,1);assert.equal(f.dismissed(),before);
 ui.button('Back').props.onPress();ui.render();assert.equal(f.scrolled.length,2);
 const input=ui.input(disclosure?'Seller 1 full name':'Consumer 1 full name'),key=input.key;
 for(const value of ['Q','QA','QA José 李']){ui.input(input.props.accessibilityLabel).props.onChangeText(value);ui.render();assert.equal(ui.input(input.props.accessibilityLabel).key,key);}
 assert.equal(f.scrolled.length,2,'typing cannot move the viewport or dismiss the active keyboard');
 assert.equal(f.saves(),0);ui.unmount();
});

test('validation failures dismiss the keyboard without advancing or writing a document',()=>{
 const f=fixture(),ui=f.ui;ui.input('Consumer 1 full name').props.onChangeText('');ui.render();
 const before=f.dismissed();ui.button('Continue').props.onPress();ui.render();
 assert.ok(f.dismissed()>before);assert.equal(f.scrolled.length,0);assert.match(ui.text,/Complete consumer/i);assert.equal(f.saves(),0);ui.unmount();
});

test('same-source context replacement and confirmed save reset the viewport; stale callbacks do nothing',async()=>{
 const f=fixture(),ui=f.ui;ui.render({sourceRevision:'qa-navigation-2'});assert.equal(f.scrolled.length,1);
 // Use the original source revision for the fixed fictional saved receipt.
 ui.render({sourceRevision:'qa-navigation'});
 for(let i=0;i<12&&ui.button('Continue');i++){ui.button('Continue').props.onPress();ui.render();}
 const before=f.scrolled.length;await ui.button('Prepare document').props.onPress();ui.render();
 assert.equal(f.saves(),1);assert.equal(f.scrolled.length,before+1);assert.match(ui.text,/Saved document/);
 const close=ui.button('Back to your workspace').props.onPress,count=f.dismissed();f.hide();close();ui.render();assert.equal(f.dismissed(),count);
 ui.unmount();
});
