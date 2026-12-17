const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const html = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('  function recordAgentLandingAuthStage(eventType)');
const end = html.indexOf('  async function signOutAccount()', start);
const source = html.slice(start, end);

function setup({ active = true, channel = 'organic' } = {}) {
  const store = new Map();
  if (active) store.set('hof_agent_landing_auth_funnel', '1');
  store.set('hof_agent_landing_channel', channel);
  const requests = [];
  const context = vm.createContext({
    window: {},
    sessionStorage: {
      getItem: key => store.has(key) ? store.get(key) : null,
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: key => store.delete(key),
    },
    fetch: (url, options) => {
      requests.push({ url, options });
      return Promise.resolve({ ok: true });
    },
    Set,
    String,
    JSON,
  });
  vm.runInContext(`${source}\nglobalThis.recordStage = recordAgentLandingAuthStage;`, context);
  return { record: context.recordStage, requests, store };
}

test('records each allowlisted sign-in stage once without identity data', () => {
  const x = setup();
  for (const eventType of [
    'agent_landing_auth_opened',
    'agent_landing_email_started',
    'agent_landing_magic_link_requested',
    'agent_landing_magic_link_failed',
  ]) {
    x.record(eventType);
    x.record(eventType);
  }
  assert.equal(x.requests.length, 4);
  const payloads = x.requests.map(request => JSON.parse(request.options.body));
  assert.deepEqual(payloads.map(payload => payload.event_type), [
    'agent_landing_auth_opened',
    'agent_landing_email_started',
    'agent_landing_magic_link_requested',
    'agent_landing_magic_link_failed',
  ]);
  for (const payload of payloads) {
    assert.equal(payload.request_type, 'agent_landing_event');
    assert.equal(payload.channel, 'organic');
    assert.deepEqual(Object.keys(payload).sort(), ['channel', 'event_type', 'request_type']);
  }
});

test('does not record outside an active public-agent handoff', () => {
  const x = setup({ active: false });
  x.record('agent_landing_auth_opened');
  assert.equal(x.requests.length, 0);
});

test('rejects unknown stages and normalizes an unknown channel', () => {
  const x = setup({ channel: 'email@example.test' });
  x.record('untrusted_stage');
  x.record('agent_landing_auth_opened');
  assert.equal(x.requests.length, 1);
  assert.equal(JSON.parse(x.requests[0].options.body).channel, 'unspecified');
});

test('a failed sign-in request clears pending native return and a successful retry records acceptance', async () => {
  const storage = new Map();
  const stages = [], statuses = [];
  const nativeReturn = 'native-return';
  let failed = true;
  const context = vm.createContext({
    document:{getElementById:() => ({value:'fictional@example.test', checkValidity:() => true})},
    hofAuth:{role:'agent'}, SUPABASE_REDIRECT_URL:'https://example.test/', NATIVE_OFFER_SIGN_IN_RETURN:nativeReturn,
    recordAgentLandingAuthStage:stage => stages.push(stage),
    setAuthStatus:message => statuses.push(message),
    ensureSupabaseClient:async () => ({auth:{signInWithOtp:async () => ({error:failed ? new Error('Fictional failure') : null})}}),
    rememberNativeOfferLinkForSignIn:async () => { storage.set(nativeReturn, 'fictional reference'); return 'fictional reference'; },
    localStorage:{getItem:key => storage.get(key), setItem:(key,value) => storage.set(key,value), removeItem:key => storage.delete(key)},
    sessionStorage:{removeItem() {}}, window:{}, console:{error() {}},
  });
  const send = vm.runInContext(html.slice(html.indexOf('  async function sendMagicLink()'), start) + '\nsendMagicLink', context);
  await send();
  assert.equal(storage.has(nativeReturn), false);
  assert.deepEqual(stages, ['agent_landing_email_started', 'agent_landing_magic_link_failed']);
  assert.match(statuses.at(-1), /try again/i);

  failed = false;
  await send();
  assert.equal(storage.get(nativeReturn), 'fictional reference');
  assert.deepEqual(stages.slice(2), ['agent_landing_email_started', 'agent_landing_magic_link_requested']);
  assert.match(statuses.at(-1), /check your email/i);
});

test('auth callback cleanup preserves page settings, anchors and browser state', () => {
  const marker = '  function cleanSupabaseAuthUrlNoise()';
  const next = 'function routeAfterMagicLinkIfNeeded(';
  const start = html.indexOf(marker);
  const state = { existing:true };
  const calls = [];
  const window = { location:{ href:'' }, history:{ state, replaceState:(...args) => calls.push(args) } };
  const clean = vm.runInNewContext(html.slice(start, html.indexOf(next, start)) + '\ncleanSupabaseAuthUrlNoise', {window, URL, URLSearchParams});
  window.location.href = 'https://fixture.test/?partner=1&code=fictional#pricing';
  clean();
  window.location.href = 'https://fixture.test/?partner=1#access_token=fictional&provider_token=fictional&type=magiclink';
  clean();
  window.location.href = 'https://fixture.test/?txr_qa=1#error_code=otp_expired&error_description=fictional';
  clean();
  window.location.href = 'https://fixture.test/?partner=1#pricing';
  clean();
  assert.deepEqual(calls, [
    [state, '', 'https://fixture.test/?partner=1#pricing'],
    [state, '', 'https://fixture.test/?partner=1'],
    [state, '', 'https://fixture.test/?txr_qa=1'],
  ]);
});

test('a successful link can route without local intent and discards a delayed route after an account switch', () => {
  const start = html.indexOf('function routeAfterMagicLinkIfNeeded(');
  const end = html.indexOf('  function trackEvent(', start);
  const calls = [], timers = [];
  const hofAuth = {session:{user:{id:'first',user_metadata:{role:'broker'}}}};
  const state = {data:{}};
  const context = vm.createContext({
    window:{location:{},hofNormalizeAccountRole:role=>role,hofOfferUserTypeForRole:()=> 'agent'},
    hofAuth, state, setAudience(){}, closeAuthModal(){}, cleanSupabaseAuthUrlNoise(){},
    localStorage:{getItem:()=>null,setItem(){},removeItem(){}},
    setTimeout:callback=>timers.push(callback),
    openAccountDashboard:options=>calls.push(options.tab)
  });
  const route = vm.runInContext(html.slice(start,end)+'\nrouteAfterMagicLinkIfNeeded',context);
  route();
  assert.equal(timers.length,0,'Ordinary visits leave the dashboard closed');
  route(true);
  assert.equal(state.data.userType,'agent');
  timers.shift()();
  assert.deepEqual(calls,['brokerage']);

  hofAuth.routedAfterLogin = false;
  route(true);
  hofAuth.session = {user:{id:'second'}};
  timers.shift()();
  assert.deepEqual(calls,['brokerage']);
});
