import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {bootstrapNativeAgentAccount} from '../src/data/native-account-bootstrap.mjs';
import {loadAgentWorkspace} from '../src/data/agent-workspace.mjs';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {getProfessionalProfileSetup} from '../src/data/professional-profile-setup.mjs';

const owner='11111111-1111-4111-8111-111111111111';
function fixture(options={}){
 const calls=[],state={row:options.existing??null,inserts:0,verified:0};
 const sdk=createClient('https://fictional-data.example.test','fictional-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(input,init)=>{
  const url=new URL(input),body=init.body?JSON.parse(init.body):null;calls.push({url,method:init.method,body});
  if(init.method==='POST'){
    assert.equal(url.pathname,'/rest/v1/hof_profiles');state.inserts++;
    assert.deepEqual(Object.keys(body).sort(),['email','id','updated_at']);assert.equal(body.id,owner);assert.equal(body.email,'verified@example.test');
    if(options.reject)return Response.json({message:'PRIVATE policy'}, {status:403});
    if(!state.row)state.row={id:body.id,email:body.email,role:'agent'};
    if(options.lost)throw Error('PRIVATE lost insertion response');
    return options.conflict?Response.json({code:'23505'},{status:409}):new Response(null,{status:201});
  }
  if(url.pathname==='/rest/v1/hof_profiles'){
    assert.equal(url.searchParams.get('id'),'eq.'+owner);assert.equal(url.searchParams.get('select'),'id,email,role');
    return Response.json(state.row?[options.foreign?{...state.row,id:'foreign'}:state.row]:[]);
  }
  return Response.json([]);
 }}});
 const client={from:sdk.from.bind(sdk),auth:{getSession:async()=>({data:{session:{access_token:'fictional-token',user:{id:owner}}}}),getUser:async()=>{
  state.verified++;if(options.verifyGate)await options.verifyGate;
  return {data:{user:{id:options.verifyForeign?'foreign':owner,email:'verified@example.test',email_confirmed_at:options.unverified?null:'2026-12-10T00:00:00Z',user_metadata:{role:'owner'}}},error:options.verifyError?Error('PRIVATE'):null};
 }}};
 return{client,calls,state,fetchImpl:async()=>Response.json({ok:true,subscription:null})};
}
test('first-login insert uses verified identity, server defaults and same-owner readback through the real query SDK',async()=>{
 const f=fixture();const row=await bootstrapNativeAgentAccount(f.client,owner);assert.equal(row.role,'agent');assert.equal(f.state.verified,1);assert.equal(f.state.inserts,1);
 assert.equal(f.calls[0].method,'POST');assert.equal(f.calls[1].method,'GET');assert.equal(f.calls[0].body.role,undefined);assert.equal(f.calls[0].body.brokerage_id,undefined);assert.equal(f.calls[0].body.is_brokerage_admin,undefined);
});
test('lost insert reply or a concurrent existing row recovers by same-owner read without role update or second insert',async()=>{
 for(const options of [{lost:true},{conflict:true,existing:{id:owner,email:'existing@example.test',role:'brokerage_admin'}}]){
  const f=fixture(options),row=await bootstrapNativeAgentAccount(f.client,owner);assert.equal(row.id,owner);assert.equal(f.state.inserts,1);
  assert.equal(f.calls.some(c=>['PATCH','DELETE'].includes(c.method)),false);if(options.existing)assert.equal(row.role,'brokerage_admin');
 }
});
test('unverified/foreign auth identity and failed readback never provision or trust another account',async()=>{
 for(const options of [{unverified:true},{verifyForeign:true},{verifyError:true}]){
  const f=fixture(options);await assert.rejects(bootstrapNativeAgentAccount(f.client,owner),/finish setting up/);assert.equal(f.state.inserts,0);
 }
 for(const options of [{reject:true},{foreign:true}]){
  const f=fixture(options);await assert.rejects(bootstrapNativeAgentAccount(f.client,owner),/finish setting up/);assert.equal(f.state.inserts,1);
 }
});
test('a stalled identity check cannot insert after the caller aborts',async()=>{
 let release;const gate=new Promise(r=>release=r),f=fixture({verifyGate:gate}),abort=new AbortController();
 const pending=bootstrapNativeAgentAccount(f.client,owner,{signal:abort.signal});abort.abort();release();await assert.rejects(pending,/finish setting up/);assert.equal(f.state.inserts,0);
});
test('actual workspace first login reaches empty native professional setup, then subsequent refresh is read-only',async()=>{
 const f=fixture();const result=await loadAgentWorkspace(f.client,owner,{includeOffers:false,fetchImpl:f.fetchImpl});
 assert.deepEqual(result.account,{userId:owner,email:'verified@example.test',role:'agent',newAccount:true});assert.deepEqual(result.profile,{});assert.equal(f.state.inserts,1);
 const refreshed=await loadAgentWorkspace(f.client,owner,{includeOffers:false,fetchImpl:f.fetchImpl});assert.equal(refreshed.account.newAccount,undefined);assert.equal(f.state.inserts,1);assert.equal(f.state.verified,1);
});
test('actual workspace deadline prevents a late verified identity response from provisioning an account',async()=>{
 let release;const gate=new Promise(r=>release=r),f=fixture({verifyGate:gate});
 await assert.rejects(loadAgentWorkspace(f.client,owner,{includeOffers:false,fetchImpl:f.fetchImpl,timeoutMs:5}),error=>error.code==='workspace_read_timeout');
 release();await new Promise(r=>setImmediate(r));assert.equal(f.state.inserts,0);
});
test('existing unsupported role remains refused without Auth verification or any mutation',async()=>{
 const f=fixture({existing:{id:owner,email:'existing@example.test',role:'investor'}});
 await assert.rejects(loadAgentWorkspace(f.client,owner,{includeOffers:false,fetchImpl:f.fetchImpl}),/available to agent accounts/);assert.equal(f.state.inserts,0);assert.equal(f.state.verified,0);
});
test('actual app onboarding callback opens native registration without calling a URL opener',()=>{
 const source=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
 const callback=source.slice(source.indexOf('  const openAgentOnboardingPage ='),source.indexOf('  const registrationModal='));const events=[];
 const context={useCallback:fn=>fn,setDemoMode:value=>events.push(['demo',value]),setRegistrationOpen:value=>events.push(['registration',value]),Linking:{openURL(){throw Error('must not open browser');}}};
 vm.runInNewContext(callback+'\nopenAgentOnboardingPage();',context);assert.deepEqual(events,[['demo',false],['registration',true]]);
});
test('actual workspace entry opens profile setup only once for an incomplete newly provisioned account',()=>{
 const source=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
 const start=source.indexOf("  const [tab, setTab] = useState('offers');",source.indexOf('function WorkspaceScreen('));
 const effect=source.slice(start,source.indexOf('  const [offerReview',start));
 for(const workspace of [{account:{userId:owner,email:'verified@example.test'},profile:{}},
   {account:{userId:owner,email:'verified@example.test',newAccount:true},profile:{}},
   {account:{userId:owner,email:'verified@example.test',newAccount:true},profile:{agent_name:'QA Agent',agent_email:'verified@example.test',license_number:'123456',agent_phone:'2145550100'}}]){
  const views=[],ref={current:null},context={workspace,getProfessionalProfileSetup,useState:()=>['offers',tab=>views.push(tab)],useRef:()=>ref,useEffect:fn=>fn()};
  vm.runInNewContext(effect,context);vm.runInNewContext('{'+effect+'}',context);
  assert.deepEqual(views,workspace.account.newAccount&& !getProfessionalProfileSetup(workspace.profile,workspace.account.email).complete?['profile']:[]);
 }
});
