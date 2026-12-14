import test from 'node:test';
import assert from 'node:assert/strict';
import {createContractReviewScreen} from '../src/contract-review/contract-review-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
function model(fileName){
 let active=true;const listeners=new Set(),calls=[];
 const state={phase:'reviewed',busy:false,fileName,maxPdfBytes:20971520,review:null};
 return {calls,isCurrent:()=>active,getSnapshot:()=>({...state}),subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  load(){calls.push('load');},choose(){calls.push('choose');},dispose(){calls.push('dispose');active=false;},
  emit(patch){Object.assign(state,patch);for(const fn of listeners)fn({...state});}};
}
test('replacing a review session renders only the new session snapshot immediately',()=>{
 const first=model('Previous private contract.pdf'),next=model('Current contract.pdf');
 const ui=listingInterviewHost({model:first,onClose(){}},{factory:createContractReviewScreen});
 assert.match(ui.text,/Previous private contract/);
 ui.render({model:next});
 assert.doesNotMatch(ui.text,/Previous private contract/);assert.match(ui.text,/Current contract/);
 first.emit({fileName:'Late private result.pdf'});ui.render();
 assert.doesNotMatch(ui.text,/Late private result/);ui.unmount();
});
test('an old close prompt cannot freeze controls or close a replacement review',async()=>{
 const first=model('Previous.pdf'),next=model('Current.pdf');let closed=0;
 const ui=listingInterviewHost({model:first,onClose(){closed++;}},{factory:createContractReviewScreen});
 ui.button('Back to your workspace').props.onPress();const old=ui.alerts[0];
 ui.render({model:next});await ui.flush();
 ui.button('Choose another PDF').props.onPress();assert.ok(next.calls.includes('choose'));
 ui.button('Back to your workspace').props.onPress();assert.equal(ui.alerts.length,2);
 old[2][1].onPress();assert.equal(closed,0);assert.equal(next.isCurrent(),true);
 ui.alerts[1][2][1].onPress();assert.equal(closed,1);assert.equal(next.isCurrent(),false);ui.unmount();
});
test('settled prompts are single-use and cannot cancel a newer close decision',()=>{
 const current=model('Contract.pdf');let closed=0;
 const ui=listingInterviewHost({model:current,onClose(){closed++;}},{factory:createContractReviewScreen});
 ui.back();const old=ui.alerts[0];old[2][0].onPress();ui.back();
 assert.equal(ui.alerts.length,2);old[2][1].onPress();assert.equal(closed,0);
 // An obsolete cancel callback must not reopen controls behind the active prompt.
 old[2][0].onPress();ui.button('Choose another PDF').props.onPress();
 assert.equal(current.calls.includes('choose'),false);
 ui.alerts[1][2][1].onPress();ui.alerts[1][2][1].onPress();assert.equal(closed,1);ui.unmount();
});
test('unmounted prompt and captured controls cannot act on a closed review',()=>{
 const current=model('Contract.pdf');let closed=0;
 const ui=listingInterviewHost({model:current,onClose(){closed++;}},{factory:createContractReviewScreen});
 const choose=ui.button('Choose another PDF').props.onPress;ui.back();const prompt=ui.alerts[0];ui.unmount();
 choose();prompt[2][1].onPress();assert.equal(closed,0);assert.equal(current.calls.includes('choose'),false);
});
