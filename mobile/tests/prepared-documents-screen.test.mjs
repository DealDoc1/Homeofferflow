import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import test from 'node:test';
import {STANDALONE_FORM_CODES} from '../src/api/standalone-form-drafts.mjs';
import { filterPreparedDocuments } from '../src/api/prepared-documents.mjs';
import { HOME_OFFER_FLOW_COLORS as colors } from '../src/theme/homeofferflow-colors.mjs';
const require = createRequire(import.meta.url); const React = require('react');
const { transformSync } = require('@babel/core'); const jsx = require('@babel/plugin-transform-react-jsx');
const source = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const code = transformSync(source.slice(source.indexOf('function PreparedDocumentsScreen('), source.indexOf('function AgentOnboardingButton(')) + '\nPreparedDocumentsScreen;', { babelrc: false, configFile: false, plugins: [[jsx, { runtime: 'classic' }]] }).code;
const styles = vm.runInNewContext(source.slice(source.indexOf('const styles = StyleSheet.create(')) + '\nstyles;', { colors, StyleSheet: { create: x => x, absoluteFillObject: {} } });
const document = { id: 'draft-1', formCode: 'TXR-1507', clientNames: ['李 Buyer'], status: 'Draft — not sent', pdfKind: 'draft' };
function render({ historySearch = null, amendmentAvailable = false, documents = [document], query = '', loading = false, error = '', page = { hasMore: false, nextOffset: null }, onLoadPage = async () => ({ documents: [], hasMore: false, nextOffset: null }), onOpenPdf = async () => {}, onReviewAgreement, onBack = () => {} } = {}) {
  const states = [documents, query, loading, error, page, null, '', '', historySearch]; let index = 0, refIndex = 0; const effects = []; const refs = []; const nodes = [];
  const Component = vm.runInNewContext(code, { React, colors, styles, filterPreparedDocuments, STANDALONE_FORM_CODES, useState: () => { const slot = index++; return [states[slot], value => { states[slot] = typeof value === 'function' ? value(states[slot]) : value; }]; }, useRef: value => { const slot=refIndex++; return refs[slot]||(refs[slot]={current:value}); }, useCallback: fn => fn, useEffect: fn => effects.push(fn), BackHandler: { addEventListener: () => ({ remove() {} }) }, ...Object.fromEntries(['SafeAreaView', 'View', 'Text', 'Pressable', 'TextInput', 'FlatList', 'ActivityIndicator'].map(x => [x, x])) });
  const visit = element => {
    if (!element || typeof element !== 'object') return;
    if (Array.isArray(element)) return element.forEach(visit);
    nodes.push(element); visit(element.props?.children);
    if (element.type === 'FlatList') {
      visit(element.props.ListHeaderComponent); visit(element.props.ListFooterComponent);
      if (!element.props.data.length) visit(element.props.ListEmptyComponent);
      element.props.data.forEach(item => visit(element.props.renderItem({ item })));
    }
  };
  const draw=()=>{index=0;refIndex=0;nodes.length=0;visit(Component({ onLoadPage, onOpenPdf, onReviewAgreement, onBack, amendmentAvailable }));};
  draw();
  return { states, effects, nodes, refs, rerender:draw, get text(){return nodes.filter(n => n.type === 'Text').flatMap(n => n.props.children).filter(n => typeof n === 'string').join(' ');}, button: label => nodes.find(n => n.type === 'Pressable' && n.props.accessibilityLabel === label) };
}

test('actual screen shows saved form/client/status with explicit native PDF action and Back', () => {
  let back = 0; let opened = 0;
  const ui = render({ onBack: () => back++, onOpenPdf: async () => opened++ });
  assert.match(ui.text, /TXR-1507/); assert.match(ui.text, /李 Buyer/); assert.match(ui.text, /Preview draft PDF/);
  assert.equal(opened, 0);
  ui.button('Back to your workspace').props.onPress(); assert.equal(back, 1);
});

test('loading and failed history do not claim there are no saved forms', () => {
  const loading = render({ documents: [], loading: true });
  assert.match(loading.text, /Loading your documents/); assert.doesNotMatch(loading.text, /No saved forms yet/);
  const failed = render({ documents: [], error: 'Connection unavailable' });
  assert.match(failed.text, /Documents didn’t load/); assert.doesNotMatch(failed.text, /No saved forms yet/);
});

test('unmatched loaded search keeps older-history loading available', async () => {
  const calls = [];
  const ui = render({ query: 'missing client', page: { hasMore: true, nextOffset: 100 }, onLoadPage: async offset => { calls.push(offset); return { documents: [{ ...document, id: 'older' }], hasMore: false, nextOffset: null }; } });
  assert.match(ui.text, /No matching loaded documents/);
  await ui.button('Load older saved documents').props.onPress();
  assert.deepEqual(calls, [100]); assert.equal(ui.states[0].length, 2);
});

test('native PDF taps hold a single lock until the actual preview resolves', async () => {
  let opened = 0; let finish;
  const done = new Promise(resolve => { finish = resolve; });
  const ui = render({ onOpenPdf: async item => { assert.equal(item.id, document.id); opened++; await done; } });
  const button = ui.nodes.find(n => n.type === 'Pressable' && n.props.accessibilityLabel.startsWith('Preview draft PDF'));
  const first = button.props.onPress(); const duplicate = button.props.onPress();
  assert.equal(opened, 1); finish(); await Promise.all([first, duplicate]); assert.equal(ui.states[5], null);
});

test('closing the screen discards its in-flight history response', async () => {
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  const ui = render({ documents: [], loading: true, onLoadPage: () => pending });
  const cleanup = ui.effects[0](); cleanup();
  finish({ documents: [document], hasMore: false, nextOffset: null });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ui.states[0].length, 0);
});

test('pagination failure keeps previously loaded documents and its retry offset', async () => {
  const ui = render({ page: { hasMore: true, nextOffset: 100 }, onLoadPage: async () => { throw new Error('Older documents unavailable'); } });
  await ui.button('Load older saved documents').props.onPress();
  assert.equal(ui.states[0][0].id, document.id); assert.equal(ui.states[4].nextOffset, 100);
  assert.equal(ui.states[3], 'Older documents unavailable');
});

test('saved sale and lease listings offer native review and keep review/PDF entry single-flight', async () => {
 for(const formCode of ['TXR-1101','TXR-1102']){
  let count=0,release;const pending=new Promise(resolve=>release=resolve),item={...document,formCode};
  const ui=render({documents:[item],onReviewAgreement:async row=>{assert.equal(row.id,item.id);count++;await pending;return true;}});
  const action=ui.button(`Review agreement for ${formCode}, 李 Buyer`);assert.ok(action);
  const first=action.props.onPress();action.props.onPress();assert.equal(count,1);
  const pdf=ui.nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel.startsWith('Preview draft PDF'));await pdf.props.onPress();assert.equal(count,1);release();await first;assert.equal(ui.states[5],null);
 }
 for(const formCode of STANDALONE_FORM_CODES){const other=render({documents:[{...document,formCode}],onReviewAgreement:async()=>true});assert.ok(other.button(`Review document for ${formCode}, 李 Buyer`));}
 const unknown=render({documents:[{...document,formCode:'UNKNOWN'}],onReviewAgreement:async()=>true});assert.equal(unknown.nodes.some(n=>n.type==='Pressable'&&/^Review (document|agreement)/.test(n.props.accessibilityLabel||'')),false);
});

test('draft and completed forms expose explicit Print/Share and sent forms expose neither',async()=>{for(const pdfKind of ['draft','completed']){const calls=[],item={...document,pdfKind};const ui=render({documents:[item],onOpenPdf:async(row,options)=>{calls.push({row,options});return {dialogOpened:true,action:options.action};}});const kind=pdfKind==='completed'?'signed':'draft';for(const action of ['Print','Share']){await ui.button(`${action} ${kind} PDF for TXR-1507, 李 Buyer`).props.onPress();assert.equal(calls.at(-1).options.action,action.toLowerCase());assert.equal(calls.at(-1).row,item);assert.equal(calls.at(-1).options.isScreenCurrent(),true);assert.match(ui.states[7],action==='Print'?/Print dialog opened/:/Share options opened/);assert.doesNotMatch(ui.states[7],/successfully printed|sent|delivered/);}}const unavailable=render({documents:[{...document,pdfKind:null}]});assert.equal(unavailable.nodes.filter(n=>n.type==='Pressable'&&/^(Print|Share) /.test(n.props.accessibilityLabel||'')).length,0);});
test('Print/Share and preview share one lane and Back immediately invalidates a pending dialog',async()=>{let finish,current;const done=new Promise(r=>{finish=r;}),calls=[];const ui=render({onOpenPdf:async(row,options)=>{calls.push(options.action);current=options.isScreenCurrent;await done;return {dialogOpened:true,action:options.action};}});const first=ui.button('Print draft PDF for TXR-1507, 李 Buyer').props.onPress();await ui.button('Share draft PDF for TXR-1507, 李 Buyer').props.onPress();assert.deepEqual(calls,['print']);ui.button('Back to your workspace').props.onPress();assert.equal(current(),false);finish();await first;assert.equal(ui.states[7],'');await ui.button('Share draft PDF for TXR-1507, 李 Buyer').props.onPress();assert.deepEqual(calls,['print']);});
test('device errors preserve the row and never show a successful print/share message',async()=>{const ui=render({onOpenPdf:async()=>{throw Error('Printing unavailable');}});await ui.button('Print draft PDF for TXR-1507, 李 Buyer').props.onPress();assert.equal(ui.states[6],'Printing unavailable');assert.equal(ui.states[7],'');assert.equal(ui.states[0][0],document);});


test('saved amendments gate native review on capability while keeping explicit PDF access',async()=>{
 const item={...document,formCode:'TREC-39-11'};let reviewed=0,pdfs=0;
 const options={documents:[item],onReviewAgreement:async row=>{assert.equal(row,item);reviewed++;},onOpenPdf:async()=>{pdfs++;}};
 const disabled=render(options);assert.equal(disabled.button('Review amendment for TREC-39-11, 李 Buyer'),undefined);assert.ok(disabled.nodes.some(n=>n.type==='Pressable'&&n.props.accessibilityLabel.startsWith('Preview draft PDF')));
 const enabled=render({...options,amendmentAvailable:true});await enabled.button('Review amendment for TREC-39-11, 李 Buyer').props.onPress();assert.equal(reviewed,1);assert.equal(pdfs,0);
});

test('explicit all-history search finds older rows and uses only its search cursor',async()=>{
 const calls=[];const older={...document,id:'older',clientNames:['Older QA']};
 const ui=render({query:'Older',onLoadPage:async(offset,options)=>{calls.push({offset,options});return{documents:[older],hasMore:offset===0,nextOffset:offset===0?100:null};}});
 await ui.button('Search all saved forms').props.onPress();ui.rerender();
 assert.match(ui.text,/Found 1 saved form/);assert.match(ui.text,/Older QA/);assert.equal(ui.button('Load older saved documents'),undefined);
 await ui.button('Load more saved form search results').props.onPress();ui.rerender();
 assert.deepEqual(calls.map(x=>x.offset),[0,100]);assert.ok(calls.every(x=>x.options.search==='Older'));assert.equal(ui.states[8].documents.length,1);assert.equal(ui.states[0][0],document);
});

test('typing a new query suppresses older pending search and preserves the recent list',async()=>{
 let release,calls=0;const ui=render({query:'Old',onLoadPage:()=>{calls++;return new Promise(r=>{release=r;});}});
 const pending=ui.button('Search all saved forms').props.onPress();await ui.button('Search all saved forms').props.onPress();assert.equal(calls,1);
 ui.nodes.find(x=>x.type==='TextInput').props.onChangeText('New');release({documents:[{...document,id:'old-query'}],hasMore:false,nextOffset:null});await pending;ui.rerender();
 assert.equal(ui.states[8],null);assert.equal(ui.states[1],'New');assert.equal(ui.states[0][0],document);assert.doesNotMatch(ui.text,/Found 1 saved form/);
});

test('Back and unmount discard pending all-history results without losing saved forms',async()=>{
 for(const leave of ['back','unmount']){
  let release;const ui=render({query:'QA',onLoadPage:()=>new Promise(r=>{release=r;})});
  const pending=ui.button('Search all saved forms').props.onPress();const finish=release,previous=ui.states[8];
  if(leave==='back')ui.button('Back to your workspace').props.onPress();else ui.effects[0]()();
  finish({documents:[document],hasMore:false,nextOffset:null});await pending;assert.equal(ui.states[8],previous);assert.equal(ui.states[0][0],document);
 }
});

test('failed search does not claim empty history and editing restores loaded filtering',async()=>{
 const ui=render({query:'QA',onLoadPage:async()=>{throw Error('Search unavailable');}});
 await ui.button('Search all saved forms').props.onPress();ui.rerender();assert.match(ui.text,/Search did not finish/);assert.match(ui.text,/Search unavailable/);assert.doesNotMatch(ui.text,/No matching saved forms|No saved forms yet/);
 ui.nodes.find(x=>x.type==='TextInput').props.onChangeText('');ui.rerender();assert.match(ui.text,/Showing 1 of 1 loaded documents/);assert.equal(ui.states[0][0],document);
});
