const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {test} = require('node:test');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('  window.startAgentWorkflow = function startAgentWorkflow(kind) {');
const end = html.indexOf('\n  }\n\n  const HOF_OFFER_WORKSPACE_PAGE_SIZE', start);
assert.ok(start >= 0 && end > start, 'Agent transaction launcher must be present');
const pickerStart = html.indexOf('  function agentTransactionChoiceKey()');
const pickerEnd = html.indexOf('  window.openAgentTransactionPicker =', pickerStart);
const source = html.slice(pickerStart, pickerEnd) + html.slice(start, end + '\n  }'.length);

function setup() {
  const calls = [];
  const timers = [];
  const storage = new Map();
  const elements = new Map();
  const choices = ['sale_listing', 'purchase', 'lease_listing', 'lease_representation'].map(workflow => ({
    dataset: {agentWorkflowChoice: workflow},
    setAttribute(name, value) { this[name] = value; },
  }));
  const document = {
    getElementById: id => elements.get(id) || null,
    querySelectorAll: selector => selector === '[data-agent-workflow-choice]' ? choices : [],
  };
  const window = {
    document,
    hofAuth: {session: {user: {id: 'agent-a'}}},
    navigator: {standalone: false},
    matchMedia: () => ({matches: false}),
    setTimeout: callback => { timers.push(callback); return timers.length; },
    logOfferEvent: (_id, event, status, message, data) => calls.push(['event', event, status, message, data]),
  };
  const context = vm.createContext({window, document, showAccountTab: tab => calls.push(['tab', tab]), sessionStorage: {
    setItem: (key, value) => storage.set(key, value),
    getItem: key => storage.get(key) || null,
  }});
  vm.runInContext(source, context);
  const flushOne = () => {
    assert.ok(timers.length, 'expected a scheduled workspace readiness check');
    timers.shift()();
  };
  return {window, calls, elements, choices, storage, flushOne, timers};
}

for (const [workflow, packageLabel] of [
  ['sale_listing', 'Sale listing workspace'],
  ['lease_listing', 'Lease listing workspace'],
]) test(`${workflow} workspace fallback records a real start only after the address question is ready`, () => {
  const page = setup();
  if (workflow === 'lease_listing') page.window.hofOpenAgentPackageInterview = () => false;

  page.window.startAgentWorkflow(workflow);
  assert.deepEqual(JSON.parse(JSON.stringify(page.calls)), [
    ['event', `agent_workflow_${workflow}_selected`, 'selected', 'Agent selected a transaction workflow from the workspace start.', {workflow}],
    ['tab', 'seller'],
  ]);
  assert.equal(page.storage.get('hof_agent_workflow_choice:agent-a'), workflow);
  assert.equal(page.window.hofAgentWorkflowContext, workflow);
  assert.equal(page.choices.find(choice => choice.dataset.agentWorkflowChoice === workflow)['aria-pressed'], 'true');

  // The workspace has not loaded yet, so it must not count as a completed handoff.
  page.flushOne();
  assert.equal(page.calls.filter(call => call[1] === 'agent_form_package_started').length, 0);

  const card = {scrollIntoView: options => { card.scrollOptions = options; }};
  const address = {focus: options => { address.focusOptions = options; }};
  page.elements.set('listingWorkspaceStartCard', card);
  page.elements.set('listingWorkspaceAddress', address);
  page.flushOne();

  assert.deepEqual(JSON.parse(JSON.stringify(card.scrollOptions)), {behavior: 'smooth', block: 'start'});
  assert.deepEqual(JSON.parse(JSON.stringify(address.focusOptions)), {preventScroll: true});
  assert.deepEqual(JSON.parse(JSON.stringify(page.calls.at(-1))), [
    'event', 'agent_form_package_direct_started', 'started', 'Agent opened the listing workspace directly after choosing the transaction.',
    {workflow},
  ]);
  assert.equal(page.calls.filter(call => call[1] === 'agent_form_package_started').length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(page.calls.at(-2))), [
    'event', 'agent_form_package_started', 'started', 'Agent opened the selected guided package workspace.',
    {workflow, package: packageLabel},
  ]);
});

for (const [workflow, expectedInterview] of [
  ['purchase', 'purchase'],
  ['lease_listing', 'lease_listing'],
]) {
  test(`${workflow} opens Question 2 without also falling through to a workspace`, () => {
    const page = setup();
    const opened = [];
    page.window.hofOpenAgentPackageInterview = kind => {
      opened.push(kind);
      return true;
    };

    page.window.startAgentWorkflow(workflow);

    assert.deepEqual(opened, [expectedInterview]);
    assert.equal(page.calls.filter(call => call[0] === 'tab').length, 0);
    assert.equal(page.window.hofAgentWorkflowContext, workflow);
    assert.equal(page.storage.get('hof_agent_workflow_choice:agent-a'), workflow);
  });
}

test('tenant representation skips the redundant package question and opens the agreement choice', () => {
  const page = setup();
  const opened = [];
  page.window.hofOpenAgentPackageInterview = (kind, options) => {
    opened.push([kind, options]);
    return true;
  };

  page.window.startAgentWorkflow('lease_representation');

  assert.deepEqual(JSON.parse(JSON.stringify(opened)), [[
    'lease_representation', {directPackage: 'representation'},
  ]]);
  assert.equal(page.calls.filter(call => call[0] === 'tab').length, 0);
  assert.equal(page.window.hofAgentWorkflowContext, 'lease_representation');
  assert.equal(page.storage.get('hof_agent_workflow_choice:agent-a'), 'lease_representation');
});

test('unknown transaction keys leave the current chooser untouched', () => {
  const page = setup();
  for (const key of ['', 'constructor', '__proto__', 'unsupported']) {
    page.window.startAgentWorkflow(key);
  }
  assert.deepEqual(page.calls, []);
  assert.equal(page.storage.size, 0);
  assert.equal(page.window.hofAgentWorkflowContext, undefined);
});

test('the saved path belongs to the current login and a stale Resume click is ignored', () => {
  const page = setup();
  const resume = {style: {}};
  page.elements.set('agentWorkflowStart', {});
  page.elements.set('agentWorkflowResume', resume);
  page.window.rememberAgentTransactionChoice('lease_representation');
  page.window.syncAgentTransactionPicker();
  assert.equal(resume.textContent, 'Resume Tenant representation');
  const staleClick = resume.onclick;
  page.window.hofAuth.session.user.id = 'agent-b';
  staleClick();
  assert.deepEqual(page.calls, []);
  page.window.syncAgentTransactionPicker();
  assert.equal(resume.style.display, 'none');
  assert.equal(resume.onclick, null);
  page.window.rememberAgentTransactionChoice('purchase');
  page.window.syncAgentTransactionPicker();
  assert.equal(resume.textContent, 'Resume Purchase');
  page.window.hofAuth.session.user.id = 'agent-a';
  page.window.syncAgentTransactionPicker();
  assert.equal(resume.textContent, 'Resume Tenant representation');
});
