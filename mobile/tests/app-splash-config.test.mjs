import assert from 'node:assert/strict';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const appConfigPath = fileURLToPath(new URL('../app.json', import.meta.url));
const packagePath = fileURLToPath(new URL('../package.json', import.meta.url));
const lockPath = fileURLToPath(new URL('../package-lock.json', import.meta.url));
const splashImagePath = fileURLToPath(new URL('../assets/homeofferflow-app-icon.png', import.meta.url));
const appConfig = JSON.parse(await readFile(appConfigPath, 'utf8')).expo;
const packageConfig = JSON.parse(await readFile(packagePath, 'utf8'));
const lockConfig = JSON.parse(await readFile(lockPath, 'utf8'));

test('native launch screen uses the website navy in both device color modes', async () => {
  const splashEntry = appConfig.plugins.find(entry => Array.isArray(entry) && entry[0] === 'expo-splash-screen');
  assert.ok(splashEntry, 'Expo splash-screen plugin is configured');

  const [, splash] = splashEntry;
  assert.equal(splash.backgroundColor, colors.paper);
  assert.equal(splash.image, './assets/homeofferflow-app-icon.png');
  assert.equal(splash.imageWidth, 160);
  assert.equal(splash.resizeMode, 'contain');
  assert.deepEqual(splash.dark, {
    backgroundColor: colors.paper,
    image: './assets/homeofferflow-app-icon.png'
  });

  const image = await readFile(splashImagePath);
  assert.equal(image.toString('ascii', 1, 4), 'PNG');
  assert.equal(image.readUInt32BE(16), 512);
  assert.equal(image.readUInt32BE(20), 512);
});

test('splash-screen package and lock entry stay on the Expo SDK 58 compatible release', () => {
  assert.equal(packageConfig.dependencies['expo-splash-screen'], '58.0.15');
  assert.equal(lockConfig.packages['node_modules/expo-splash-screen'].version, '58.0.15');
  assert.equal(lockConfig.packages[''].dependencies['expo-splash-screen'], '58.0.15');
  assert.equal(packageConfig.dependencies['expo-system-ui'], '~58.0.7');
  assert.equal(lockConfig.packages['node_modules/expo-system-ui'].version, '58.0.7');
  assert.equal(lockConfig.packages[''].dependencies['expo-system-ui'], '~58.0.7');
});
