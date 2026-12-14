import test from 'node:test';
import assert from 'node:assert/strict';
import {packageHistoryFixture} from './helpers/package-history-fixture.mjs';
import {createPackageHistoryScreen} from '../src/packages/package-history-screen.mjs';
import {createNativePackageBindings} from '../src/packages/native-package-bindings.mjs';
import {packageDetailsHost} from './helpers/package-client-details-host.mjs';

const host = (f, props = {}) => packageDetailsHost(f.model, props, createPackageHistoryScreen);
test('native history loads every page once and token search matches Unicode, clients, forms and status without network per character', async () => {
  const f = packageHistoryFixture(); assert.equal(await f.model.load(), true);
  assert.equal(f.model.getSnapshot().packages.length, 10); await f.model.loadMore(); await f.model.loadMore();
  assert.equal(f.model.getSnapshot().packages.length, 25); assert.equal(f.model.getSnapshot().hasMore, false);
  assert.equal(await f.model.loadMore(), false); assert.equal(f.requests.length, 3);
  for (const query of ['李', 'QA José', 'TXR-1507', 'signed', 'fictional QA']) {f.model.setQuery(query); assert.ok(f.model.getSnapshot().visible.length);}
  f.model.setQuery('unmatched'); assert.deepEqual(f.model.getSnapshot().visible, []); assert.equal(f.requests.length, 3); f.session.dispose();
});

test('opening a stale list row reloads current package state and routes tracked/reserved/sent/terminal packets only to delivery', async () => {
  for (const changes of [{deliveryTracked: true}, {deliveryReserved: true}, {sent: true}, {status: 'signed'}, {status: 'void'}, {status: 'failed'}]) {
    const f = packageHistoryFixture(); await f.model.load(); const row = f.model.getSnapshot().packages[0];
    Object.assign(f.data.drafts[row.id], {status: 'draft', sent: false, deliveryTracked: false, deliveryReserved: false, version: 2, ...changes});
    let opened; assert.equal(await f.model.open(row.id, value => {opened = value;}), true);
    assert.equal(opened.package.version, 2); assert.equal(opened.kind, changes.status === 'failed' ? 'preparation' : 'delivery');
    assert.equal(f.requests.at(-1).action, 'get_native_document_package_draft'); assert.deepEqual(f.storageCalls, []); f.session.dispose();
  }
});

test('missing/foreign package or rejected navigation cannot open a cached draft or trigger a create', async () => {
  for (const mutate of [(f, id) => {delete f.data.drafts[id];}, (f, id) => {f.data.drafts[id].ownerUserId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';}]) {
    const f = packageHistoryFixture(); await f.model.load(); const id = f.model.getSnapshot().packages[0].id; mutate(f, id); let opened = 0;
    assert.equal(await f.model.open(id, () => {opened++;}), false); assert.equal(opened, 0); assert.match(f.model.getSnapshot().error, /could not be opened/);
    assert.equal(f.requests.filter(row => /create|send|recover/.test(row.action)).length, 0); f.session.dispose();
  }
  const f = packageHistoryFixture(); await f.model.load(); assert.equal(await f.model.open(f.model.getSnapshot().packages[0].id, () => false), false); f.session.dispose();
});

test('failed refresh keeps rows, failed next page keeps cursor, and a later explicit retry resumes correctly', async () => {
  const f = packageHistoryFixture(); await f.model.load(); const before = f.model.getSnapshot(); f.flags.failPage = true;
  assert.equal(await f.model.loadMore(), false); assert.equal(f.model.getSnapshot().packages.length, 10); assert.deepEqual(f.model.getSnapshot().nextCursor, before.nextCursor);
  f.flags.failPage = false; await f.model.loadMore(); assert.equal(f.model.getSnapshot().packages.length, 20);
  f.flags.fail = true; assert.equal(await f.model.load(), false); assert.equal(f.model.getSnapshot().packages.length, 20); assert.equal(f.model.getSnapshot().stale, true);
  f.flags.fail = false; await f.model.load(); assert.equal(f.model.getSnapshot().packages.length, 10); assert.equal(f.model.getSnapshot().stale, false); f.session.dispose();
});

test('double open, refresh, page load and Back cannot overlap a current package lookup', async () => {
  const f = packageHistoryFixture(); await f.model.load(); let release; const id = f.model.getSnapshot().packages[0].id;
  f.flags.onRequest = body => body.action === 'get_native_document_package_draft' ? new Promise(resolve => {release = resolve;}) : undefined;
  let opened = 0; const first = f.model.open(id, () => {opened++;}); await new Promise(resolve => setImmediate(resolve));
  assert.equal(await f.model.open(id, () => {opened++;}), false); assert.equal(await f.model.load(), false); assert.equal(await f.model.loadMore(), false);
  release(); assert.equal(await first, true); assert.equal(opened, 1); f.session.dispose();
});

test('account epoch changes and disposal suppress rows and late navigation effects', async () => {
  const f = packageHistoryFixture(); await f.model.load(); let release, opened = false;
  f.flags.onRequest = body => body.action === 'get_native_document_package_draft' ? new Promise(resolve => {release = resolve;}) : undefined;
  const pending = f.model.open(f.model.getSnapshot().packages[0].id, () => {opened = true;}); await new Promise(resolve => setImmediate(resolve));
  f.flags.current = false; f.session.dispose(); release(); assert.equal(await pending, false); assert.equal(opened, false);
  assert.deepEqual(f.model.getSnapshot().packages, []); assert.deepEqual(f.model.getSnapshot().visible, []);
});

test('actual screen keeps search input mounted through multi-character edits and clearly labels loaded-only search', async () => {
  const f = packageHistoryFixture(), ui = host(f, {onOpen() {}}); await ui.flush();
  assert.match(ui.text, /Saved document packages/); assert.match(ui.text, /10 loaded/); assert.ok(ui.button('Load older packages'));
  const input = ui.input('Search loaded packages');
  for (const query of ['Q', 'QA', 'QA José', 'QA José 李']) {input.props.onChangeText(query); ui.render(); assert.equal(ui.input('Search loaded packages').props.value, query);}
  assert.equal(ui.input('Search loaded packages').type, input.type); assert.equal(f.requests.length, 1);
  input.props.onChangeText('unmatched'); ui.render(); assert.match(ui.text, /No matches in loaded packages/); assert.ok(ui.button('Load older packages'));
  ui.unmount(); f.session.dispose();
});

test('bound history factory owns its account lifetime, supports effect replay and stays read-only', async () => {
  const f = packageHistoryFixture(); let bindings;
  const model = f.model, ui = packageDetailsHost(model, {onOpen() {}}, props => {
    bindings = createNativePackageBindings({...props, client: f.client, secureStore: f.secureStore, uuid: {v4() {throw Error('No create');}}, apiOptions: f.apiOptions});
    return bindings.HistoryScreen;
  }); await ui.flush(); ui.replay(); await ui.flush(); assert.equal(model.isCurrent(), true);
  const bound = bindings.createHistory({userId: f.model.getSnapshot().packages[0].ownerUserId, isCurrent: () => true}); await bound.load();
  assert.equal(bound.getSnapshot().packages.length, 10); await bound.dispose(); assert.equal(bound.isCurrent(), false);
  assert.deepEqual(f.storageCalls, []); ui.unmount(); f.session.dispose();
});

test('empty history and unavailable history have distinct screens without false empty-success messages', async () => {
  const f = packageHistoryFixture(); f.data.pages[0] = {...f.data.pages[0], packages: [], hasMore: false, nextCursor: null};
  const empty = host(f, {onCreate() {}}); await empty.flush(); assert.match(empty.text, /No saved packages yet/);
  assert.ok(empty.button('Create document package')); assert.equal(empty.button('Load older packages'), undefined); empty.unmount(); f.session.dispose();
  const g = packageHistoryFixture(); g.flags.fail = true; const unavailable = host(g); await unavailable.flush();
  assert.match(unavailable.text, /could not be refreshed/); assert.doesNotMatch(unavailable.text, /No saved packages yet|PRIVATE/);
  assert.ok(unavailable.button('Refresh packages')); unavailable.unmount(); g.session.dispose();
});

test('screen Back stays disabled while an owned package lookup is in progress', async () => {
  const f = packageHistoryFixture(), ui = host(f, {onOpen() {}}); await ui.flush(); let release;
  f.flags.onRequest = body => body.action === 'get_native_document_package_draft' ? new Promise(resolve => {release = resolve;}) : undefined;
  const id = f.model.getSnapshot().packages[0].id, pending = f.model.open(id, () => true); await new Promise(resolve => setImmediate(resolve));
  ui.render(); ui.back(); assert.equal(ui.closed(), 0); assert.equal(ui.button('Back').props.disabled, true);
  release(); await pending; ui.render(); ui.back(); assert.equal(ui.closed(), 1); ui.unmount(); f.session.dispose();
});
