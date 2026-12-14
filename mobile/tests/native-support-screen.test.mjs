import test from'node:test';
import assert from'node:assert/strict';
import{supportFixture,supportKey}from'./helpers/native-support-fixture.mjs';
import{supportHost}from'./helpers/native-support-host.mjs';
import{WEB_SUPPORT_FIELDS as fields}from'../src/support/web-support-fields.generated.mjs';
import{HOME_OFFER_FLOW_COLORS as colors}from'../src/theme/homeofferflow-colors.mjs';
const sends=f=>f.requests.filter(r=>r.body.action==='submit_native_feedback');
test('actual screen opens read-only, keeps white typed inputs, then saves explicitly and shows only owned receipt',async()=>{
 const f=supportFixture(),m=f.session(),ui=supportHost(m);await ui.flush();assert.equal(sends(f).length,0);assert.equal(f.ids(),0);assert.ok(ui.button('Change issue type'));assert.equal(ui.choice('Issue type','Other'),undefined);assert.match(ui.text,/Get help or request a form/);const input=ui.input('What happened?');assert.equal(input.props.style[0].color,colors.ink);let text='';for(const char of 'Fictional note'){text+=char;ui.input('What happened?').props.onChangeText(text);ui.render();assert.equal(ui.input('What happened?').props.value,text);}
 await ui.button('Submit support request').props.onPress();ui.render();assert.match(ui.text,/Your support request is saved/);assert.match(ui.text,/follow-up/);assert.equal(ui.input('What happened?'),undefined);assert.ok(ui.button('Start another support request'));assert.equal(sends(f).length,1);assert.doesNotMatch(ui.text,/Fictional note/);
});
test('missing form workflow requires transaction and form name, preserving the canonical message formatter',async()=>{
 const f=supportFixture(),ui=supportHost(f.session());await ui.flush();ui.button('Change issue type').props.onPress();ui.render();ui.choice('Issue type','Missing addendum or form').props.onPress();ui.render();ui.input('What happened?').props.onChangeText('Need this workflow');await ui.button('Submit support request').props.onPress();ui.render();assert.match(ui.text,/Choose the transaction type/);assert.equal(sends(f).length,0);
 ui.choice('What type of transaction is this for?','Purchase').props.onPress();ui.render();ui.input('Which form or document do you need?').props.onChangeText('TXR-1919');await ui.button('Submit support request').props.onPress();ui.render();assert.equal(sends(f)[0].body.nativeMessage,'Form request: TXR-1919\nTransaction: Purchase\nNeeded for: Need this workflow');
});
test('AI calibration uses all existing conditional fields and requires explicit anonymization',async()=>{
 const f=supportFixture(),ui=supportHost(f.session());await ui.flush();ui.button('Change issue type').props.onPress();ui.render();ui.choice('Issue type','AI offer review calibration').props.onPress();ui.render();ui.input('What happened?').props.onChangeText('Fictional reviewer summary');await ui.button('Submit support request').props.onPress();ui.render();assert.match(ui.text,/anonymized/);assert.equal(sends(f).length,0);
 ui.choice('Calibration scenario',fields.scenarios[0].label).props.onPress();ui.render();ui.checkbox().props.onPress();ui.render();for(const field of fields.structured){if(field.options.length)ui.choice(field.label,field.options[0].label).props.onPress();else ui.input(field.label).props.onChangeText('None');ui.render();}await ui.button('Submit support request').props.onPress();ui.render();assert.equal(sends(f)[0].body.anonymized,true);assert.equal(sends(f)[0].body.calibrationScenario,'AI-CAL-01');assert.match(sends(f)[0].body.nativeMessage,/Reviewer disposition: keep/);assert.equal(sends(f).length,1);
});
test('unconfirmed submission disables editing/another submit and checks the same saved request',async()=>{
 const f=supportFixture(),ui=supportHost(f.session());await ui.flush();ui.input('What happened?').props.onChangeText('Fictional');f.flags.lost=true;await ui.button('Submit support request').props.onPress();ui.render();assert.ok(ui.button('Check existing request'));assert.equal(ui.button('Submit support request'),undefined);assert.equal(ui.input('What happened?').props.editable,false);await ui.button('Check existing request').props.onPress();ui.render();assert.match(ui.text,/No replacement request was submitted/);assert.equal(sends(f).length,1);assert.equal(f.values.size,0);
});
test('close and Android dismiss confirm unsaved text while retaining pending UUID; busy state cannot dismiss',async()=>{
 const f=supportFixture();let closed=0;const m=f.session(),ui=supportHost(m,{onClose:()=>{closed++;m.dispose();}});await ui.flush();ui.input('What happened?').props.onChangeText('Unsaved note');ui.closeRequestRef.current();assert.equal(ui.alerts.length,1);assert.equal(closed,0);ui.alerts[0][2][0].onPress();f.flags.lost=true;await ui.button('Submit support request').props.onPress();ui.render();ui.closeRequestRef.current();assert.equal(ui.alerts.length,2);ui.alerts[1][2][1].onPress();assert.equal(closed,1);assert.ok(f.values.get(supportKey));assert.equal(m.getSnapshot().form,null);
 const g=supportFixture(),model=g.session(),other=supportHost(model,{onClose:()=>closed++});await other.flush();model.change('message','Fictional');let release;g.flags.sendGate=new Promise(r=>release=r);const work=model.submit();other.render();other.closeRequestRef.current();assert.equal(closed,1);release();await work;
});
test('stale account events hide private text and unmount disposes without dropping pending recovery; effect replay is safe',async()=>{
 const f=supportFixture(),m=f.session(),ui=supportHost(m);ui.replay();await ui.flush();ui.input('What happened?').props.onChangeText('Fictional private note');const submit=ui.button('Submit support request');f.setCurrent(false);await submit.props.onPress();ui.render();assert.equal(ui.nodes.length,0);assert.equal(sends(f).length,0);ui.unmount();await Promise.resolve();assert.equal(m.getSnapshot().form,null);
 const old=supportFixture();old.flags.version=undefined;const blocked=supportHost(old.session());await blocked.flush();assert.match(blocked.text,/not available in this app version/);assert.ok(blocked.button('Reload support'));assert.equal(blocked.input('What happened?'),undefined);assert.equal(sends(old).length,0);
});

test('read-only loading can close immediately; an unexpected auth-account change erases private form data',async()=>{
 const f=supportFixture();let release,closed=0;f.flags.catalogGate=new Promise(r=>release=r);const m=f.session(),ui=supportHost(m,{onClose:()=>{closed++;m.dispose();}});ui.render();ui.closeRequestRef.current();assert.equal(closed,1);release();await ui.flush();assert.equal(ui.nodes.length,0);assert.equal(sends(f).length,0);
 const g=supportFixture(),model=g.session(),other=supportHost(model);await other.flush();other.input('What happened?').props.onChangeText('Fictional private note');g.setOwner('33333333-3333-4333-8333-333333333333');await other.button('Submit support request').props.onPress();other.render();assert.equal(other.nodes.length,0);assert.equal(model.getSnapshot().form,null);assert.equal(sends(g).length,0);
});
