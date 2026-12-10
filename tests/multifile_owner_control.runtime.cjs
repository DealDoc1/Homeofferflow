// Executes only the actual owner-control handler against fictional DOM/fetch.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8');
const a=html.indexOf('  async function runPurchaseSigningTest('),b=html.indexOf('  async function loadAdminDashboard(',a);
const source=html.slice(a,b)+'\nrunPurchaseSigningTest;';
async function run(phase,{send=false,reject=false,failed=false}={}){
 const status={textContent:''},button={textContent:send?'Send one separate-file test':'Check separate-file test',disabled:send},sendButton=send?button:{disabled:true};const calls=[];
 const fn=vm.runInNewContext(source,{document:{getElementById:id=>id==='adminMultifilePackageSigningTestStatus'?status:id==='adminMultifilePackageSigningTestSend'?sendButton:null},
  hofAuth:{session:{access_token:'FICTIONAL'}},fetch:async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});if(reject)throw Error('PRIVATE');return{ok:!failed,json:async()=>failed?{error:'PRIVATE_KEY https://private-signing-link'}:{signingTest:{phase,message:'Fixed synthetic test state.'}}};}});
 await fn(send,button,'multifile-package');
 assert.deepStrictEqual(calls,[{url:'/api/admin-dashboard',body:{action:send?'send_multifile_package_signing_test':'check_multifile_package_signing_test'}}]);
 assert(!/PRIVATE|private-signing-link/.test(status.textContent));return{status,sendButton,button};
}
(async()=>{
 const start=html.indexOf('<button id="adminMultifilePackageSigningTestSend"');assert(start>html.indexOf("${['andrewchri@gmail.com', 'andrew@ondemanddfw.com'].includes"));assert(html.slice(start,html.indexOf('</button>',start)).includes('disabled>'));
 assert.strictEqual((await run('not_started')).sendButton.disabled,false);
 for(const phase of ['started','draft_unverified','send_started','unconfirmed','created','draft_created'])assert.strictEqual((await run(phase)).sendButton.disabled,true);
 assert.strictEqual((await run('created',{send:true})).sendButton.disabled,true);
 assert.strictEqual((await run('',{reject:true})).sendButton.disabled,true);
 assert.strictEqual((await run('',{failed:true})).sendButton.disabled,true);
 console.log('Owner-only initial/check/send/uncertain control states pass; zero provider calls.');
})().catch(error=>{console.error(error);process.exitCode=1;});
