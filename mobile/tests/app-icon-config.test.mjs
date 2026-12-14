import assert from 'node:assert/strict';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const configPath = fileURLToPath(new URL('../app.json', import.meta.url));
const nativeIconPath = fileURLToPath(new URL('../assets/homeofferflow-app-icon.png', import.meta.url));
const webIconPath = fileURLToPath(new URL('../../assets/homeofferflow-app-icon-512.png', import.meta.url));
const config = JSON.parse(await readFile(configPath, 'utf8')).expo;

test('native stores use the existing HomeOfferFlow icon without asset drift', async () => {
  assert.equal(config.backgroundColor, colors.paper);
  assert.equal(config.icon, './assets/homeofferflow-app-icon.png');
  assert.equal(config.android.adaptiveIcon.foregroundImage, config.icon);
  assert.equal(config.android.adaptiveIcon.backgroundColor, colors.paper);

  const [nativeIcon, webIcon] = await Promise.all([readFile(nativeIconPath), readFile(webIconPath)]);
  assert.deepEqual(nativeIcon, webIcon);
  assert.equal(nativeIcon.toString('ascii', 1, 4), 'PNG');
  assert.equal(nativeIcon.readUInt32BE(16), 512);
  assert.equal(nativeIcon.readUInt32BE(20), 512);
});
