import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const appSource = await readFile(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');

test('native start-offer action suppresses duplicate native interviews and announces progress', () => {
  assert.match(appSource, /const startOfferLockRef = useRef\(false\);/);
  assert.match(appSource, /const openOfferStarter = \(\) => runSingleFlightAction\(startOfferLockRef, async \(\) => \{[\s\S]*?await onStartOffer\(\);[\s\S]*?setStartingOffer\(false\);/);
  assert.match(appSource, /accessibilityLabel=\{startingOffer \? 'Opening offer interview' : 'Start a full offer in HomeOfferFlow'\}/);
  assert.match(appSource, /accessibilityState=\{\{ disabled: startingOffer, busy: startingOffer \}\} disabled=\{startingOffer\} onPress=\{openOfferStarter\}/);
  assert.match(appSource, /accessibilityLiveRegion="polite" style=\{styles\.startOfferSecondaryText\}>\{startingOffer \? 'Opening…' : 'Start an offer'\}/);
});
