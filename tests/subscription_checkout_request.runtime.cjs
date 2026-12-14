const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const assert=require('node:assert/strict');
const ROOT=path.join(__dirname,'..');
const helper=fs.readFileSync(path.join(ROOT,'assets/subscription-checkout-request.js'),'utf8');
const intent='11111111-1111-4111-8111-111111111111';
const url='https://checkout.stripe.com/c/pay/cs_fixture#fid_fragment';
const conflict={error:'Please resume your original plan selection.',checkoutRecovery:{version:1,intentId:intent,canReplace:true}};
const response=(status,data)=>({status,ok:status>=200&&status<300,json:async()=>data});
function harness(replies=[response(200,{url})],confirm=()=>true){
  const calls=[],prompts=[];
  const window={confirm:message=>{prompts.push(message);return confirm(message);}};
  vm.runInNewContext(helper,{window,URL});
  const options={payload:{plan:'agent',billing:'annual'},isCurrent:()=>true,
    send:async payload=>{calls.push(payload);const value=replies.shift();if(value instanceof Error)throw value;return value;}};
  return {window,calls,prompts,options,run:()=>window.hofRequestSubscriptionCheckout(options)};
}

test('ordinary success makes one request and keeps valid Stripe fragment URLs',async()=>{
  const h=harness();assert.equal((await h.run()).url,url);assert.equal(h.calls.length,1);assert.equal(h.prompts.length,0);
});
test('only explicit confirmation submits exact pending intent and unchanged selected plan',async()=>{
  const h=harness([response(409,conflict),response(200,{url})]);
  h.options.payload.replacePendingCheckout=true;h.options.payload.pendingCheckoutIntentId='inherited';
  await h.run();assert.equal(h.prompts.length,1);assert.match(h.prompts[0],/Close that checkout/);
  assert.deepEqual(JSON.parse(JSON.stringify(h.calls)),[{plan:'agent',billing:'annual'},
    {plan:'agent',billing:'annual',replacePendingCheckout:true,pendingCheckoutIntentId:intent}]);
});
test('declining keeps previous checkout open and sends no replacement request',async()=>{
  const h=harness([response(409,conflict)],()=>false);
  assert.equal((await h.run()).cancelled,true);assert.equal(h.calls.length,1);
});
test('only exact supported 409 recovery evidence can open confirmation',async()=>{
  for(const checkoutRecovery of [null,{},[],{...conflict.checkoutRecovery,version:true},{...conflict.checkoutRecovery,canReplace:'true'},
    {...conflict.checkoutRecovery,intentId:'https://unsafe.invalid'},{...conflict.checkoutRecovery,intentId:'00000000-0000-0000-0000-000000000000'},
    {...conflict.checkoutRecovery,unreviewed:true}]){
    const h=harness([response(409,{error:'Try again',checkoutRecovery})]);await assert.rejects(h.run());
    assert.equal(h.prompts.length,0);assert.equal(h.calls.length,1);
  }
  const h=harness([response(503,conflict)]);await assert.rejects(h.run());assert.equal(h.prompts.length,0);
});
test('network loss and a second conflict never cause automatic POST replay or another prompt',async()=>{
  for(const replies of [[new Error('private transport')],[response(409,conflict),response(409,conflict)],
    [response(409,conflict),new Error('private transport')]]){
    const h=harness(replies);await assert.rejects(h.run());assert.ok(h.calls.length<=2);assert.ok(h.prompts.length<=1);
  }
});
test('account changes or aborted consent cannot dispatch replacement',async()=>{
  for(const outcome of ['account','abort']){
    let current=true;const controller=new AbortController();
    const h=harness([response(409,conflict)],async()=>{
      await Promise.resolve();if(outcome==='account')current=false;else controller.abort();return true;
    });
    h.options.isCurrent=()=>current;h.options.signal=controller.signal;
    await assert.rejects(h.run());assert.equal(h.calls.length,1);
  }
  const h=harness();h.options.isCurrent=()=>false;await assert.rejects(h.run());assert.equal(h.calls.length,0);
});
test('selection is copied before confirmation and arbitrary truthy consent is refused',async()=>{
  const h=harness([response(409,conflict),response(200,{url})],()=>{h.options.payload.billing='monthly';return true;});
  await h.run();assert.equal(h.calls[1].billing,'annual');
  const denied=harness([response(409,conflict)],()=> 'true');assert.equal((await denied.run()).cancelled,true);
});
test('unsafe or malformed success cannot redirect',async()=>{
  for(const value of ['http://checkout.stripe.com/pay','https://evil.example/pay','https://user:pass@checkout.stripe.com/pay',
    'https://checkout.stripe.com:444/pay','https://checkout.stripe.com/pay\nprivate',null]){
    const h=harness([response(200,{url:value})]);await assert.rejects(h.run());
  }
});

function pageHarness(page,{confirm=true,changeAccount=false}={}){
  const source=fs.readFileSync(path.join(ROOT,page),'utf8');
  const calls=[],statuses=[],redirects=[],events=[];
  const owner='22222222-2222-4222-8222-222222222222';
  const button={disabled:false},terms={checked:true};
  const state={session:{user:{id:owner},access_token:'fictional-token'},sessionEpoch:1,inviteStatus:'ready'};
  const window={__hofAccountProfileEpoch:1,__hofSubscriptionCheckoutInFlight:false,
    confirm:()=>{if(changeAccount){state.sessionEpoch++;window.__hofAccountProfileEpoch++;}return confirm;},
    location:{assign:value=>redirects.push(value)},hofCustomerActionError:error=>error.message};
  Object.defineProperty(window.location,'href',{set:value=>redirects.push(value)});
  vm.runInNewContext(helper,{window,URL});
  const replies=[response(409,conflict),response(200,{url})];
  const context={window,URL,state,AbortController,setTimeout,clearTimeout,
    document:{getElementById:()=>null},console:{error:()=>{}},
    fetch:async(endpoint,options)=>{calls.push({endpoint,...options});return replies.shift();},
    hofAuth:{session:{user:{id:owner,email:'agent@example.test'},access_token:'fictional-token'}},
    sessionStorage:{setItem(){},removeItem(){}},subscriptionCheckoutRedirected:false,
    SUBSCRIPTION_CHECKOUT_SOURCE_KEY:'fictional-source',subscriptionCheckoutSource:value=>value,
    ensureCurrentLegalAcceptanceForSubscription:async()=>true,
    setSubscriptionActionBusy:()=>{},setSubscriptionActionStatus:value=>statuses.push(value),
    logOfferEvent:(...args)=>events.push(args),$:id=>id==='terms'?terms:button,
    setBusy:(target,busy)=>{target.disabled=busy;},showStatus:value=>statuses.push(value),
    recordLegalAcceptance:async()=>{},recordCheckoutFunnelEvent:async()=>{},customerErrorMessage:error=>error.message};
  const marker=page==='index.html'?'  async function startSubscriptionCheckout(':'      async function startCheckout()';
  const next=page==='index.html'?'  function checkSubscriptionReturn()':'      async function confirmActivatedWorkspace()';
  const extracted=source.slice(source.indexOf(marker),source.indexOf(next,source.indexOf(marker)));
  assert.ok(extracted.startsWith(marker));vm.createContext(context);vm.runInContext(extracted,context);
  return {calls,statuses,redirects,button,window,run:()=>page==='index.html'?context.startSubscriptionCheckout('agent','annual','subscription_card'):context.startCheckout()};
}
for(const page of ['index.html','ondemand.html']){
  test(`${page} actual checkout action sends confirmed intent with original account token and selection`,async()=>{
    const h=pageHarness(page);await h.run();assert.equal(h.calls.length,2);assert.deepEqual(h.redirects,[url]);
    const first=JSON.parse(h.calls[0].body),second=JSON.parse(h.calls[1].body);
    assert.equal(first.replacePendingCheckout,undefined);assert.equal(second.replacePendingCheckout,true);
    assert.equal(second.pendingCheckoutIntentId,intent);assert.equal(second.billing,page==='index.html'?'annual':'monthly');
    assert.equal(h.calls[1].headers.Authorization,'Bearer fictional-token');
    assert.equal(h.calls[1].endpoint,'/api/create-subscription-checkout');
  });
  test(`${page} declining restores controls, keeps previous checkout and does not redirect`,async()=>{
    const h=pageHarness(page,{confirm:false});await h.run();assert.equal(h.calls.length,1);assert.deepEqual(h.redirects,[]);
    assert.ok(h.statuses.includes('Your previous checkout is still open.'));
    if(page==='index.html')assert.equal(h.window.__hofSubscriptionCheckoutInFlight,false);else assert.equal(h.button.disabled,false);
  });
  test(`${page} account change during confirmation suppresses second request and stale result`,async()=>{
    const h=pageHarness(page,{changeAccount:true});await h.run();assert.equal(h.calls.length,1);assert.deepEqual(h.redirects,[]);
    assert.ok(!h.statuses.includes('Your previous checkout is still open.'));
  });
}
