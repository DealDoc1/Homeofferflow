import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const appSource = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');

test('primary native screens and profile sections expose heading roles', () => {
  for (const styleName of ['signInTitle', 'profileName', 'iabsTitle', 'headerTitle', 'sectionTitle']) {
    const heading = new RegExp(`<Text(?: ref=\\{[^}]+\\})?(?: accessible)? accessibilityRole="header" style=\\{styles\\.${styleName}\\}`);
    assert.match(appSource, heading, `${styleName} should be navigable as a screen-reader heading`);
  }
});
