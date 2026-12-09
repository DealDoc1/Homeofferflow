const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');
const begin = source.indexOf('  function listingPackageReview(');
const end = source.indexOf('  function preparedCandidateCodes(', begin);
const context = vm.createContext({ esc: value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])) });
vm.runInContext(`${source.slice(begin, end)};this.review = listingPackageReview;`, context);
test('listing review distinguishes actual included documents from separate work and escapes saved answers', () => {
  const html = context.review({ listingPacket: { included: ['Listing', 'IABS'], pending: ['Seller disclosure'],
    otherDocuments: '<img src=x onerror=alert(1)>', remainingActions: ['Deliver reports'] } });
  assert.match(html, /Included with this listing/);
  assert.match(html, /Not included; prepare separately/);
  assert.match(html, /Remaining delivery steps/);
  assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /<img/);
  assert.equal(context.review({}), '');
});
test('listing form handoffs populate only new drafts with the correct named client inputs', () => {
  for (const [asset, code, names] of [['txr1101-interview.js', 'TXR-1101', ['seller_one', 'seller_two']],
    ['txr1102-interview.js', 'TXR-1102', ['landlord_one', 'landlord_two']]]) {
    const script = fs.readFileSync(path.join(__dirname, '../assets', asset), 'utf8');
    assert.ok(script.includes(`if (!saved) root.hofApplyCustomPackageClientNames?.(form, '${code}', ['${names.join("', '")}'])`));
  }
});
