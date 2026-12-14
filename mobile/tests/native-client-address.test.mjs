import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createNativeClientAddress,clientAddressSelection} from '../src/representation/native-client-address.mjs';
import {createWebOfferRules} from '../src/interview/web-offer-rules.generated.mjs';
import {createNativeHost} from './helpers/native-host.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
const component=(type,long_name,short_name=long_name)=>({types:[type],long_name,short_name});
const selected={formattedAddress:'2 QA Road, Plano TX 75024',components:[component('street_number','2'),component('route','QA Road'),component('locality','Plano'),component('administrative_area_level_1','Texas','TX'),component('postal_code','75024')]};
test('client city/state/ZIP formatting agrees with the actual website helper and shared Google component parser',()=>{
 const expected=clientAddressSelection(selected),source=readFileSync(new URL('../../index.html',import.meta.url),'utf8'),fn=source.match(/function fillClientMailingAddressFields\(components\) \{[\s\S]*?\n  \}/)[0];let city;
 vm.runInNewContext(fn+'\nfillClientMailingAddressFields(components);',{components:selected.components,_googleAddressParts:createWebOfferRules({})._googleAddressParts,document:{querySelector:()=>({})},_setGoogleAddressFields:values=>city=values[0][1]});assert.equal(expected.cityStateZip,city);assert.equal(expected.street,'2 QA Road');
});
test('representation address wrapper reuses native autocomplete with white inputs and keeps manual entry',async()=>{const host=createNativeHost(),Component=createNativeClientAddress({React:host.React,colors,AddressInput:'AddressInput'}),changes=[],ui=host.frame(Component,{label:'Client mailing address',value:'',onChange:value=>changes.push(value),onResolved:value=>changes.push(value),contextKey:'a'});const input=ui.find('AddressInput');assert.equal(input.props.inputProps.style.color,colors.ink);assert.equal(await input.props.lookup.available(),false);input.props.onChangeText('Manual QA Road');assert.deepEqual(changes,['Manual QA Road']);input.props.onSelectAddress(selected);assert.equal(changes[1].cityStateZip,'Plano, TX 75024');});
test('lookup selection is confined to its current account/model field and cannot apply after disable/unmount',()=>{for(const change of ['context','disabled','unmount','account']){const host=createNativeHost(),Component=createNativeClientAddress({React:host.React,colors,AddressInput:'AddressInput'});let current=true,calls=0;const ui=host.frame(Component,{label:'Address',value:'',onChange:()=>calls++,onResolved:()=>calls++,contextKey:'a',lookup:{isCurrent:()=>current}}),input=ui.find('AddressInput');if(change==='context')ui.render({contextKey:'b'});if(change==='disabled')ui.render({disabled:true});if(change==='unmount')ui.unmount();if(change==='account')current=false;input.props.onSelectAddress(selected);input.props.onChangeText('STALE');assert.equal(calls,0);}});
test('malformed or oversized provider details are rejected before changing either client field',()=>{for(const selection of [{}, {...selected,components:[{types:[],long_name:{},short_name:''}]},{...selected,components:[],formattedAddress:'x'.repeat(301)}])assert.throws(()=>clientAddressSelection(selection));});
