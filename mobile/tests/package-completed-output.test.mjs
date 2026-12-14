import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativePackageRuntime} from '../src/packages/native-package-runtime.mjs';
import {createPackageDeliveryScreen} from '../src/packages/package-delivery-screen.mjs';
import {completedPackageFixture} from './helpers/completed-package-fixture.mjs';
import {deliveryOwner} from './helpers/package-delivery-fixture.mjs';
import {packageDetailsHost} from './helpers/package-client-details-host.mjs';
const downloads = f => f.requests.filter(row => row.action === 'download_native_document_package_pdf');

test('signed package viewer/Print/Share use original bytes and truthful device-dialog messages with no send', async () => {
  const f = completedPackageFixture(); await f.model.load(); assert.equal(f.model.getSnapshot().canOpenCompleted, true);
  for (const action of ['preview', 'print', 'share']) {
    assert.equal(await f.model.openCompleted(action), true); assert.deepEqual(f.viewed.at(-1), new Uint8Array(Buffer.from(f.data.pdf, 'base64')));
    assert.ok(f.buffers.every(row => row.every(value => value === 0)));
    if (action === 'print') assert.match(f.model.getSnapshot().outputMessage, /Check your device or printer/);
    if (action === 'share') assert.match(f.model.getSnapshot().outputMessage, /Confirm any save or delivery/);
  }
  assert.equal(downloads(f).length, 3); assert.equal(f.requests.filter(row => /send|recover_native/.test(row.action)).length, 0); await f.model.dispose();
});

test('Draft/Sent/unknown/ended states cannot open signed output and changed saved snapshot blocks the viewer', async () => {
  for (const attempt of ['draft', 'saved', 'unknown', 'void']) {
    const f = completedPackageFixture(); f.flags.attempt = attempt; await f.model.load();
    assert.equal(f.model.getSnapshot().canOpenCompleted, false); assert.equal(await f.model.openCompleted(), false); assert.equal(downloads(f).length, 0);
  }
  const f = completedPackageFixture(); await f.model.load(); f.flags.onRequest = body => {
    if (body.action === 'download_native_document_package_pdf') f.scenarios.signed.package.version++;
  };
  assert.equal(await f.model.openCompleted(), false); assert.equal(f.viewed.length, 0); assert.ok(f.buffers.every(row => row.every(value => value === 0)));
});

test('PDF-not-ready or unavailable native output preserves signed state and supports an explicit check without invitations', async () => {
  const f = completedPackageFixture(); await f.model.load(); f.flags.downloadFails = true;
  assert.equal(await f.model.openCompleted('print'), false); assert.equal(f.model.getSnapshot().phase, 'signed'); assert.match(f.model.getSnapshot().error, /Check status/);
  f.flags.downloadFails = false; f.flags.previewFails = true; assert.equal(await f.model.openCompleted('share'), false);
  assert.equal(f.model.getSnapshot().phase, 'signed'); assert.doesNotMatch(f.model.getSnapshot().error, /PRIVATE/);
  f.flags.previewFails = false; await f.model.checkStatus(); assert.equal(await f.model.openCompleted('print'), true); await f.model.dispose();
});

test('native signed screen offers all output actions and keeps them disabled during one pending request', async () => {
  const f = completedPackageFixture(), ui = packageDetailsHost(f.model, {onComplete() {}}, createPackageDeliveryScreen); await ui.flush();
  assert.ok(ui.button('Open signed package')); assert.ok(ui.button('Print signed package')); assert.ok(ui.button('Share signed package'));
  let release; f.flags.onRequest = body => body.action === 'download_native_document_package_pdf' ? new Promise(resolve => {release = resolve;}) : undefined;
  const pending = ui.button('Print signed package').props.onPress(); await new Promise(resolve => setImmediate(resolve)); ui.render();
  for (const label of ['Open signed package', 'Print signed package', 'Share signed package', 'Close']) assert.equal(ui.button(label).props.disabled, true);
  assert.equal(await f.model.openCompleted('share'), false); release(); await pending; ui.render(); assert.match(ui.text, /Check your device or printer/);
  assert.equal(downloads(f).length, 1); ui.unmount(); await f.model.dispose();
});

test('runtime restores signed output by package UUID and idempotent disposal clears its private preview exactly once', async () => {
  const f = completedPackageFixture(), runtime = createNativePackageRuntime({...f, uuid: {v4() {throw Error('No create');}}});
  const session = runtime.createSession({userId: deliveryOwner, isCurrent: () => f.flags.current}), model = session.createDelivery({packageId: f.data.attempt.packageId});
  await model.load(); assert.equal(await model.openCompleted(), true); const before = f.views.filter(row => row === 'clear').length;
  await model.dispose(); await model.dispose(); session.dispose(); assert.equal(f.views.filter(row => row === 'clear').length, before + 1);
  assert.equal(model.getSnapshot().attempt, null);
});

test('account disposal during download prevents private preview and clears late bytes', async () => {
  const f = completedPackageFixture(); await f.model.load(); let release;
  f.flags.onRequest = body => body.action === 'download_native_document_package_pdf' ? new Promise(resolve => {release = resolve;}) : undefined;
  const pending = f.model.openCompleted(); await new Promise(resolve => setImmediate(resolve)); f.flags.current = false; await f.model.dispose(); release();
  assert.equal(await pending, false); assert.equal(f.viewed.length, 0); assert.equal(f.model.getSnapshot().attempt, null); assert.ok(f.buffers.every(row => row.every(value => value === 0)));
});
