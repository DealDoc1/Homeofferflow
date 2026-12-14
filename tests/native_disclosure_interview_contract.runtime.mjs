import {createDisclosureInterviewModel} from '../mobile/src/disclosure/disclosure-interview-model.mjs';
import {WEB_DISCLOSURE_GROUPS} from '../mobile/src/disclosure/web-disclosure-questions.generated.mjs';
const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', cases = [];
for (const water of [false, true]) {
  const model = createDisclosureInterviewModel({userId, waterAvailable: true});
  model.set('propertyAddress', '2 Fictional QA Road'); model.set('sellerOne', 'José QA 李'); model.set('sellerTwo', 'Second Seller QA');
  model.set('includeWaterRights', water);
  for (const field of Object.values(WEB_DISCLOSURE_GROUPS).flat().flatMap(group => group.fields)) {
    if (field.kind === 'water' && !water) continue;
    model.set(field.name, field.options ? field.options.find(option => option.value !== '')?.value || ''
      : /water_well_count_/.test(field.name) ? '2' : 'Seller supplied QA facts — 李');
  }
  model.set('seller.notes', '李'.repeat(3000));
  const {includeWaterRights, ...answers} = model.collect();
  cases.push({water, answers}); model.dispose();
}
console.log(JSON.stringify(cases));
