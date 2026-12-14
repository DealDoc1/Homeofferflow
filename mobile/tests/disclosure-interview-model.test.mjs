import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createDisclosureInterviewModel} from '../src/disclosure/disclosure-interview-model.mjs';
import {WEB_DISCLOSURE_GROUPS, disclosureDetailRelevant} from '../src/disclosure/web-disclosure-questions.generated.mjs';
import {owner} from './helpers/representation-fixtures.mjs';
const make = options => createDisclosureInterviewModel({userId: owner, waterAvailable: true, ...options});
const valid = model => {model.set('propertyAddress', '2 Fictional QA Road'); model.set('sellerOne', 'QA José 李'); return model;};
const shown = model => model.getFields().map(field => field.name);

test('every canonical control is covered once with exact website choices and no invented defaults', () => {
  const model = make(); const values = model.getValues();
  const fields = Object.values(WEB_DISCLOSURE_GROUPS).flatMap(groups => groups.flatMap(group => group.fields));
  assert.ok(fields.length > 150);
  for (const field of fields) {assert.equal(values[field.name], ''); if (field.options) assert.equal(field.options[0].value, '');}
  assert.equal(model.getValues().includeWaterRights, false); assert.equal(model.isDirty(), false);
  assert.equal(WEB_DISCLOSURE_GROUPS.seller[0].fields[0].options.some(option => option.value === 'U'), false);
  model.set('includeWaterRights', true);
  for (const field of fields) {
    // Fill every field once to prove hidden retained details stay reachable.
    if (field.options) model.set(field.name, field.options.find(option => option.value !== '')?.value || '');
    else model.set(field.name, '1');
  }
  const names = model.getSteps().flatMap(step => step.fields.map(field => field.name));
  assert.equal(names.length, new Set(names).size); for (const field of fields) assert.ok(names.includes(field.name), field.name);
  assert.ok(model.getSteps().every(step => step.fields.length <= 12));
});
test('website conditional rules and retained explanations are used for all canonical fields', () => {
  const model = make(); model.set('includeWaterRights', true);
  assert.equal(shown(model).includes('seller.known_defects_explanation'), false);
  model.set('seller.defect_roof', 'Y'); assert.ok(shown(model).includes('seller.known_defects_explanation'));
  model.set('seller.known_defects_explanation', 'Seller reported a roof repair'); model.set('seller.defect_roof', 'N');
  const retained = model.getFields().find(field => field.name === 'seller.known_defects_explanation'); assert.match(retained.help, /kept/);
  model.set('seller.known_defects_explanation', ''); assert.equal(shown(model).includes('seller.known_defects_explanation'), false);
  for (const state of ['', 'Y', 'N', 'U']) {
    for (const group of Object.values(WEB_DISCLOSURE_GROUPS).flat()) {
      const all = Object.values(WEB_DISCLOSURE_GROUPS).flat().flatMap(group => group.fields);
      const seller = {}, water = {};
      for (const field of all) if (field.options?.some(option => option.value === state)) {
        model.set(field.name, state); (field.kind === 'seller' ? seller : water)[field.responseKey] = state;
      }
      const actual = new Set(shown(model));
      for (const field of group.fields) {
        const values = model.getValues();
        const stored = kind => Object.fromEntries(all.filter(row => row.kind === kind).map(row => [row.responseKey, values[row.name]]));
        const relevant = disclosureDetailRelevant(field.kind, field.responseKey, stored('seller'), stored('water'));
        assert.equal(actual.has(field.name), relevant !== false || model.getValues()[field.name].trim() !== '', field.name);
      }
    }
  }
});
test('water form is explicit; well ownership, flood extent and unknown branches match the website', () => {
  const model = valid(make()); assert.equal(shown(model).some(name => name.startsWith('water.')), false);
  model.set('includeWaterRights', true); model.set('water.water_wells_known', 'Y'); assert.ok(shown(model).includes('water.well_ownership'));
  model.set('water.well_ownership', 'other'); assert.ok(shown(model).includes('water.well_description'));
  model.set('water.well_description', 'Shared well'); model.set('includeWaterRights', false);
  assert.deepEqual(model.collect().waterRightsData, {}); model.set('includeWaterRights', true);
  assert.equal(model.collect().waterRightsData.well_description, 'Shared well');
  model.set('seller.in_floodway', 'Y'); assert.ok(shown(model).includes('seller.in_floodway_extent'));
  model.set('seller.in_floodway_extent', 'partly'); model.set('seller.in_floodway', 'N');
  assert.ok(shown(model).includes('seller.in_floodway_extent')); assert.equal(model.collect().responseData.in_floodway_extent, 'partly');
  model.set('seller.working_smoke_detectors', 'U'); assert.ok(shown(model).includes('seller.smoke_detector_explanation'));
  const unavailable = make({waterAvailable: false}); assert.throws(() => unavailable.set('includeWaterRights', true));
});
test('required parties, enums, whole well counts and Unicode explanation bounds validate without guessing', () => {
  const model = make(); assert.equal(model.validateAll().stepId, 'property'); valid(model);
  assert.equal(model.validateAll(), null); model.set('includeWaterRights', true); model.set('water.water_wells_known', 'Y');
  for (const value of ['-1', '1.5', '１２', '10000']) {model.set('water.water_well_count_total', value); assert.ok(model.validateAll());}
  model.set('water.water_well_count_total', '2'); model.set('seller.notes', '李'.repeat(3001)); assert.ok(model.validateAll());
  model.set('seller.notes', '李'.repeat(3000)); assert.equal(model.validateAll(), null);
  model.set('seller.range', 'invented'); assert.ok(model.validateAll()); model.set('seller.range', 'U'); assert.equal(model.collect().responseData.range, 'U');
  assert.throws(() => model.set('sellerReviewAttested', true)); assert.throws(() => model.set('seller.range', {}));
});
test('full Google address and both named parties collect with unfilled questions omitted', () => {
  const model = valid(make()); model.set('sellerTwo', 'QA Seller Two'); model.set('buyerOne', 'QA Buyer');
  model.setAddressSelection({formattedAddress: '2 Full Fictional QA Road, Plano TX 75024', components: []});
  assert.deepEqual(model.collect(), {propertyAddress: '2 Full Fictional QA Road, Plano TX 75024', sellerNames: ['QA José 李', 'QA Seller Two'], buyerNames: ['QA Buyer'], responseData: {}, waterRightsData: {}, includeWaterRights: false});
  const values = model.getValues(); values.sellerOne = 'foreign'; assert.equal(model.getValues().sellerOne, 'QA José 李');
  model.dispose(); assert.throws(() => model.getValues()); assert.throws(() => model.collect());
});
test('generated canonical questions and exact function remain synchronized', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  execFileSync(process.env.HOF_PYTHON || 'python3', ['scripts/build_native_disclosure_questions.py', '--check'], {cwd: root});
});
