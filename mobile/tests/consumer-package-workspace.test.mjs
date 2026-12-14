import test from 'node:test';
import assert from 'node:assert/strict';
import {consumerFormFixture, consumerValues} from './helpers/consumer-form-fixture.mjs';
import {packageFormFixture} from './helpers/package-form-fixture.mjs';
import {packageFormWorkspaceHost} from './helpers/package-form-workspace-host.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
import {consumerInterviewHost} from './helpers/consumer-interview-host.mjs';
import {createConsumerWorkspace} from '../src/consumer/consumer-workspace.mjs';
const flush = async ui => {for (let i=0;i<5;i++) await ui.flush();};
test('both consumer forms open inside native package workflow with saved clients and no invented acknowledgements/statuses',async()=>{
  for(const code of ['TXR-1506','TXR-1508']){
    const consumer=consumerFormFixture(),f=packageFormFixture(code,{consumerRuntime:consumer.runtime}),parent=packageFormWorkspaceHost(f);
    await parent.model.load();await parent.model.prepare(code,parent.preparation().props.onPrepare);parent.render();assert.equal(parent.form().type,'ConsumerWorkspace');
    const child=representationWorkspaceHost(parent.form().props,{factory:createConsumerWorkspace});await flush(child);const props=child.interview().props,m=props.model;
    assert.equal(m.getValues()[code==='TXR-1506'?'consumerOne':'customerOne'],'QA Client 李');
    assert.equal(m.getValues()[code==='TXR-1506'?'noticeAcknowledgment':'unrepresentedAcknowledgment'],false);
    if(code==='TXR-1506')assert.equal(m.getValues().consumerRole,'buyer');else{assert.equal(m.getValues().propertyAddress,'2 Fictional QA Road');assert.equal(m.getValues().otherBroker1,'');}
    for(const [name,value]of Object.entries(consumerValues[code]))if(!['consumerOne','customerOne','propertyAddress'].includes(name))m.set(name,value);
    const form=consumerInterviewHost(props);for(let i=0;i<8&&form.button('Continue');i++){form.button('Continue').props.onPress();form.render();}
    await form.button('Prepare document').props.onPress();form.render();await form.button('Return to document package').props.onPress();parent.render();
    assert.ok(parent.preparation());assert.equal(parent.model.isCurrent(),true);assert.equal(consumer.rows.size,1);assert.equal(consumer.values.size,1);
    assert.equal(consumer.requests.filter(row=>row.body&&/send|signing/.test(row.body.action)).length,0);
    form.unmount();child.unmount();parent.unmount();
  }
});
test('a previous consumer save is recovered through native workspace before another form can be created',async()=>{
  const consumer=consumerFormFixture(),session=consumer.session(),m=await consumer.interview(session,'TXR-1506');await session.save(m.collect());session.dispose();
  const f=packageFormFixture('TXR-1506',{consumerRuntime:consumer.runtime}),parent=packageFormWorkspaceHost(f);await parent.model.load();
  await parent.model.prepare('TXR-1506',parent.preparation().props.onPrepare);parent.render();
  const child=representationWorkspaceHost(parent.form().props,{factory:createConsumerWorkspace});await flush(child);
  assert.equal(child.interview(),undefined);assert.ok(child.button('Return to document package'));await child.button('Return to document package').props.onPress();await flush(child);parent.render();
  assert.ok(parent.preparation());assert.equal(consumer.rows.size,1);assert.equal(consumer.requests.filter(row=>row.body?.action.startsWith('create_')).length,1);
  child.unmount();parent.unmount();
});
