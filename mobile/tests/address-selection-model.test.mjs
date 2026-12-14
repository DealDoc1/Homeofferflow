import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfferInterviewModel} from '../src/interview/offer-interview-model.mjs';
const part=(type,long,short=long)=>({types:[type],long_name:long,short_name:short});
const components=[part('street_number','100'),part('route','QA Way'),part('subpremise','2B'),part('locality','Sherman'),part('administrative_area_level_1','Texas','TX'),part('administrative_area_level_2','Grayson County'),part('postal_code','75090'),part('postal_code_suffix','1234')];
const selected={placeId:'qa',formattedAddress:'100 QA Way Unit 2B, Sherman, TX 75090-1234, USA',components};
test('property selection atomically fills all shared website address parts, units and ZIP+4',()=>{
 const model=createOfferInterviewModel();model.setAddressSelection('propAddress',selected);const values=model.getAnswers();assert.deepEqual(Object.fromEntries(['propAddress','propCity','propState','propCounty','propZip'].map(key=>[key,values[key]])),{propAddress:'100 QA Way #2B',propCity:'Sherman',propState:'TX',propCounty:'Grayson',propZip:'75090-1234'});assert.equal(model.collect().address,'100 QA Way #2B');
});
test('rural and incomplete selections retain their full address and clear stale companion values',()=>{
 const model=createOfferInterviewModel();model.setAddressSelection('propAddress',selected);model.setAddressSelection('propAddress',{formattedAddress:'Rural Route 5, QA Ranch',components:[]});const values=model.getAnswers();assert.equal(values.propAddress,'Rural Route 5, QA Ranch');assert.deepEqual(['propCity','propState','propCounty','propZip'].map(key=>values[key]),['','','','']);
});
test('mailing fields use website formatting and generic address fields keep the selected complete address',()=>{
 const model=createOfferInterviewModel();model.setAddressSelection('buyerMailAddr',selected);assert.equal(model.getAnswers().buyerMailAddr,'100 QA Way #2B, Sherman, TX 75090-1234');for(const id of ['escrowAddress','salePropertyAddr','sellerMailAddr']){model.setAddressSelection(id,selected);assert.equal(model.getAnswers()[id],selected.formattedAddress);}model.setAddressSelection('buyerMailAddr',{formattedAddress:'QA Rural Route',components:[]});assert.equal(model.getAnswers().buyerMailAddr,'QA Rural Route');
});
test('shared city fallback and Unicode normalization match the website source parser',()=>{
 const model=createOfferInterviewModel();model.setAddressSelection('propAddress',{formattedAddress:'QA',components:[part('route','Calle Niño'),part('postal_town','São QA'),part('administrative_area_level_2','QA COUNTY'),part('administrative_area_level_1','Texas','TX')]});const values=model.getAnswers();assert.equal(values.propAddress,'Calle Niño');assert.equal(values.propCity,'São QA');assert.equal(values.propCounty,'QA');
});
test('invalid selection or an unrelated field cannot partially update the interview',()=>{
 const model=createOfferInterviewModel();model.setAddressSelection('propAddress',selected);const before=model.getAnswers();for(const [id,value]of [['buyer1First',selected],['propAddress',{...selected,components:[{long_name:'bad',short_name:'bad',types:'route'}]}],['propAddress',{formattedAddress:'',components:[]}],['propAddress',{...selected,formattedAddress:'a'.repeat(1201)}]])assert.throws(()=>model.setAddressSelection(id,value));assert.deepEqual(model.getAnswers(),before);
});
