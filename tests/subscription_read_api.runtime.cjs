const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');
const html = fs.readFileSync(require('node:path').resolve(__dirname,'../index.html'),'utf8');
function between(a,b) {const start=html.indexOf(a); assert.ok(start>=0);const end=html.indexOf(b,start);assert.ok(end>start);return html.slice(start,end);}
const helper=between('  window.hofLoadAgentSubscription = async function','  function getBillingMonth(');
// Only the helper itself: historical roadmap may define other helpers next.
const helperSource=helper.slice(0,helper.indexOf('\n  };')+6);
const loader=between('  root.loadOrCreateSubscription = async function loadSubscription()','  const priorSubscriptionRender');
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function fixture(admin=false){
 const root={hofAuth:{session:{user:{id:'owner-a'},access_token:'token-a'},role:'agent'},isCurrentAdmin:()=>admin,__hofAccountProfileEpoch:1};
 let renders=0;root.renderSubscriptionCard=()=>renders++;
 const context={root,window:root,hofAuth:root.hofAuth,console:{warn(){}}};vm.createContext(context);vm.runInContext(loader,context);
 return {root,context,renders:()=>renders};
}
test('subscription API sends only the authenticated read action',async()=>{
 const f=fixture();let request;f.context.fetch=async(url,options)=>{request={url,options};return {ok:true,json:async()=>({ok:true,subscription:{status:'trialing',plan:'agent_starter',packet_limit:10}})};};
 vm.runInContext(helperSource,f.context);const row=await f.root.hofLoadAgentSubscription();
 assert.equal(row.status,'trialing');assert.equal(request.url,'/api/admin-dashboard');
 assert.equal(request.options.headers.Authorization,'Bearer token-a');assert.deepEqual(JSON.parse(request.options.body),{action:'load_agent_subscription'});
});
test('missing row is accepted; unavailable and malformed API responses reject',async()=>{
 const f=fixture();vm.runInContext(helperSource,f.context);
 for(const body of [{ok:true,subscription:null},{ok:true},{ok:false,subscription:{status:'active'}}]){
  f.context.fetch=async()=>({ok:true,json:async()=>body});
  if('subscription' in body&&body.ok)assert.equal(await f.root.hofLoadAgentSubscription(),null);
  else await assert.rejects(f.root.hofLoadAgentSubscription());
 }
 f.context.fetch=async()=>({ok:false,json:async()=>({error:'Unavailable'})});await assert.rejects(f.root.hofLoadAgentSubscription(),/Unavailable/);
 for(const subscription of ['active',[],{}, {status:'active',plan:'agent_starter',packet_limit:'10'}]){
  f.context.fetch=async()=>({ok:true,json:async()=>({ok:true,subscription})});await assert.rejects(f.root.hofLoadAgentSubscription());
 }
});
test('missing session token never sends a request',async()=>{
 const f=fixture();vm.runInContext(helperSource,f.context);delete f.root.hofAuth.session.access_token;f.context.fetch=()=>assert.fail('must not fetch');await assert.rejects(f.root.hofLoadAgentSubscription(),/Sign in again/);
});
test('missing or failed reads retain customer and platform-admin fallback rules',async()=>{
 for(const admin of [false,true])for(const fail of [false,true]){
  const f=fixture(admin);f.root.hofLoadAgentSubscription=async()=>{if(fail)throw Error('offline');return null;};
  const row=await f.root.loadOrCreateSubscription();assert.equal(row.status,admin?'free_admin':'inactive');assert.equal(f.renders(),1);
  assert.equal(f.root.hofAuth.subscriptionReadUnavailable,fail);
 }
});
test('late success or failure cannot replace another account subscription',async()=>{
 for(const fail of [false,true]){
  const f=fixture(),pending=deferred();f.root.hofLoadAgentSubscription=()=>pending.promise;
  const work=f.root.loadOrCreateSubscription();const next={status:'active',plan:'investor_pro'};
  f.root.hofAuth.session={user:{id:'owner-b'},access_token:'token-b'};f.root.hofAuth.subscription=next;f.root.__hofAccountProfileEpoch++;
  if(fail)pending.reject(Error('offline'));else pending.resolve({status:'past_due'});
  assert.equal(await work,null);assert.equal(f.root.hofAuth.subscription,next);assert.equal(f.renders(),0);
 }
});
test('newer refresh wins even for the same session',async()=>{
 const f=fixture(),old=deferred();let count=0;f.root.hofLoadAgentSubscription=()=>++count===1?old.promise:Promise.resolve({status:'active'});
 const first=f.root.loadOrCreateSubscription();await f.root.loadOrCreateSubscription();old.resolve({status:'canceled'});
 assert.equal(await first,null);assert.equal(f.root.hofAuth.subscription.status,'active');assert.equal(f.renders(),1);
});

test('unavailable card suppresses purchase prompts and offers an explicit status retry',async()=>{
 const f=fixture();const card={innerHTML:'old subscription'};
 f.context.document={getElementById:id=>id==='subscriptionUsageCard'?card:null};
 vm.runInContext(between('  const priorSubscriptionRender = root.renderSubscriptionCard;','  root.loadBrokerageFoundation = async function'),f.context);
 f.root.hofLoadAgentSubscription=async()=>{throw Error('PRIVATE transport')};
 await f.root.loadOrCreateSubscription();
 assert.match(card.innerHTML,/Subscription status unavailable/);assert.match(card.innerHTML,/Refresh status/);
 assert.match(card.innerHTML,/My Offers/);assert.doesNotMatch(card.innerHTML,/startSubscriptionCheckout|openBillingPortal|Beta|PRIVATE|Subscribe Monthly|OnDemand/);
 assert.equal(f.renders(),0,'unverified state never invokes the prior purchase/renewal renderer');
});

test('verified refresh clears an error and a late failed request cannot restore it',async()=>{
 const f=fixture();f.root.hofLoadAgentSubscription=async()=>{throw Error('offline')};
 await f.root.loadOrCreateSubscription();assert.equal(f.root.hofAuth.subscriptionReadUnavailable,true);
 const old=deferred();let count=0;
 f.root.hofLoadAgentSubscription=()=>++count===1?old.promise:Promise.resolve({status:'active',plan:'agent_starter',packet_limit:10});
 const first=f.root.loadOrCreateSubscription();await f.root.loadOrCreateSubscription();old.reject(Error('late offline'));
 assert.equal(await first,null);assert.equal(f.root.hofAuth.subscriptionReadUnavailable,false);
 assert.equal(f.root.hofAuth.subscription.status,'active');
});
