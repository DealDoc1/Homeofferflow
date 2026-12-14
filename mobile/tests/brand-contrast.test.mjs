import assert from 'node:assert/strict';
import test from 'node:test';
import { HOME_OFFER_FLOW_COLORS as c } from '../src/theme/homeofferflow-colors.mjs';

function luminance(hex) {
  const linear = hex.slice(1).match(/../g).map(v => parseInt(v, 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}
function contrast(a, b) {
  const values = [luminance(a), luminance(b)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test('native text, search inputs and muted labels remain readable on navy surfaces', () => {
  for (const surface of [c.paper, c.card]) {
    for (const text of [c.ink, c.muted, c.accent]) {
      assert.ok(contrast(text, surface) >= 4.5, `${text} on ${surface} must meet normal-text contrast`);
    }
    assert.ok(contrast(c.line, surface) >= 3, 'input boundaries remain discernible');
  }
});

test('gold actions and semantic status badges have readable labels', () => {
  for (const [text, background] of [[c.accentText, c.accent], [c.accent, c.paleAccent],
    [c.green, c.paleGreen], [c.red, c.paleRed], [c.blue, c.paleBlue]]) {
    assert.ok(contrast(text, background) >= 4.5, `${text} on ${background} must meet normal-text contrast`);
  }
});
