// The Vercel static output and the serverless function inputs are separate.
const {execFileSync} = require('node:child_process');
const {copyFileSync, lstatSync, mkdirSync, rmSync} = require('node:fs');
const {dirname, extname, resolve} = require('node:path');

const root = resolve(__dirname, '..');
const output = resolve(root, '.vercel', 'static-site');
const publicFiles = new Set([
  'manifest.webmanifest',
  'robots.txt',
  'service-worker.js',
  'sitemap.xml',
  '20-19_0.pdf',
  'appraisal_addendum.pdf',
  'back_up_contract_addendum.pdf',
  'backup_contract_addendum_11-9.pdf',
  'buyer_temporary_residential_lease_16-7.pdf',
  'hoa_addendum.pdf',
  'hydrostatic_testing_48-1.pdf',
  'lead_based_paint_56-0.pdf',
  'non_realty_items_addendum.pdf',
  'sale_of_other_property_addendum.pdf',
  'seller_temporary_residential_lease_15-7.pdf',
  'third_party_financing_addendum.pdf',
]);
const assetExtensions = new Set(['.css', '.js', '.jpg', '.jpeg', '.png', '.svg', '.webp', '.woff2']);
const tracked = execFileSync('git', ['ls-files', '-z'], {cwd: root, encoding: 'utf8'}).split('\0');
const selected = tracked.filter(name =>
  /^[^/.][^/]*\.html$/.test(name)
  || publicFiles.has(name)
  || (name.startsWith('assets/') && assetExtensions.has(extname(name)))
);

for (const required of ['index.html', '404.html', 'service-worker.js']) {
  if (!selected.includes(required)) throw Error(`Public site is missing ${required}.`);
}
for (const name of selected) {
  const parts = name.split('/');
  if (parts.some(part => part.startsWith('.')) || !lstatSync(resolve(root, name)).isFile()) {
    throw Error(`Public build input must be a regular tracked file: ${name}`);
  }
}
rmSync(output, {recursive: true, force: true});
for (const name of selected) {
  const destination = resolve(output, name);
  mkdirSync(dirname(destination), {recursive: true});
  copyFileSync(resolve(root, name), destination);
}
console.log(`Staged ${selected.length} public website files.`);
