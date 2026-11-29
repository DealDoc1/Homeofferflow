const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const source=html.match(/<script id="hof-standalone-agreement-signing-v1">([\s\S]*?)<\/script>/)[1];
function setup(){
 const controls=new Map(),requests=[],packet={pageCount:14,included:['Lease listing agreement','Rental flood disclosure'],pending:['IABS'],remainingActions:['Tenant receipt and signature remain separate.']};
 let submit;
 const control=key=>{if(!controls.has(key))controls.set(key,{innerHTML:'',textContent:'',disabled:false,addEventListener(){},querySelector:control});return controls.get(key);};
 const form=control('#hofStandaloneSendForm');form.addEventListener=(event,fn)=>{if(event==='submit')submit=fn;};
 const modal={isConnected:true,innerHTML:'',querySelector:control,addEventListener(){},remove(){this.isConnected=false;}};
 const root={hofAuth:{session:{user:{id:'actor'},access_token:'fixture-token'}},setTimeout(){}};
 const document={readyState:'loading',addEventListener(){},getElementById:()=>null,createElement:()=>modal,body:{appendChild(){}}};
 const recipients=[{id:'1',name:'QA Landlord',label:'Landlord 1',email:'landlord@example.test',emailEditable:true},{id:'associate',name:'QA Agent',label:'Associate signer (your account)',email:'agent@example.test',emailEditable:false}];
 const context={window:root,document,AbortController,console:{error(){}},setTimeout:()=>1,clearTimeout(){},FormData:class{get(key){return key==='clientEmail1'?'landlord@example.test':'';}},
  fetch:async(url,options)=>{requests.push({url,options});return options?.method?{ok:false,status:400,json:async()=>({error:'Fixture does not send',deliveryUnconfirmed:true})}:{ok:true,status:200,json:async()=>({recipients,packet,packetFingerprint:'a'.repeat(64)})};}};
 vm.runInNewContext(source.replace('  const previous = root.renderAccountDashboard;','  root.openTestSend = openSendDialog;\n  const previous = root.renderAccountDashboard;'),context);
 return {root,controls,requests,modal,open:()=>root.openTestSend({id:'saved-lease',form_code:'TXR-1102'},async()=>{}),submit:()=>submit({preventDefault(){},currentTarget:form})};
}
test('actual lease send dialog renders included, pending and remaining work before enabling send',async()=>{
 const x=setup();await x.open();
 assert.match(x.modal.innerHTML,/Send lease listing packet for signature/);
 assert.match(x.controls.get('#hofStandalonePacketSummary').innerHTML,/Still required separately/);
 assert.match(x.controls.get('#hofStandalonePacketSummary').innerHTML,/Tenant receipt/);
 assert.equal(x.controls.get('button[type="submit"]').disabled,false);
 assert.match(x.controls.get('#hofStandaloneSigningRecipients').innerHTML,/readonly/);
});
test('actual lease submit includes reviewed packet fingerprint and exact professional contact',async()=>{
 const x=setup();await x.open();await x.submit();
 const body=JSON.parse(x.requests[1].options.body);
 assert.equal(body.confirmedPacketFingerprint,'a'.repeat(64));assert.equal(body.confirmedRecipients[1].email,'agent@example.test');assert.deepEqual(body.clientEmails,['landlord@example.test']);
});
