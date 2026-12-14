import {DISCLOSURE_INTRODUCTION, WEB_DISCLOSURE_GROUPS, disclosureDetailRelevant} from './web-disclosure-questions.generated.mjs';
import {validatedGoogleAddressParts} from '../representation/native-client-address.mjs';
const clone = value => JSON.parse(JSON.stringify(value));
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const partyFields = [
  ['propertyAddress', 'Property address', 400, true], ['sellerOne', 'Seller 1 full name', 180, true],
  ['sellerTwo', 'Seller 2 full name (optional)', 180, false], ['buyerOne', 'Buyer 1 full name (optional)', 180, false],
  ['buyerTwo', 'Buyer 2 full name (optional)', 180, false],
].map(([name, label, maxLength, required]) => ({name, label, maxLength, required, type: 'text', initialValue: '', help: ''}));
export function createDisclosureInterviewModel({userId, waterAvailable = false, initialValues = {}}) {
  if (!uuid(userId) || typeof waterAvailable !== 'boolean' || !initialValues || typeof initialValues !== 'object' || Array.isArray(initialValues)) throw TypeError('Open an owned disclosure interview.');
  const groups = clone(WEB_DISCLOSURE_GROUPS);
  const include = {name: 'includeWaterRights', label: 'Include the water-rights disclosure (TREC-61-0)', type: 'checkbox', initialValue: false, required: false,
    help: 'Include only when appropriate for this property. Sellers must review their own answers before signing.'};
  const metadata = [...partyFields, ...(waterAvailable ? [include] : [])];
  const fields = [...metadata, ...Object.values(groups).flatMap(list => list.flatMap(group => group.fields))];
  if (Object.keys(initialValues).some(key => !fields.some(field => field.name === key))) throw TypeError('Use named disclosure answers.');
  let active = true, values = Object.fromEntries(fields.map(field => [field.name, Object.hasOwn(initialValues, field.name) ? initialValues[field.name] : field.initialValue]));
  const check = () => {if (!active) throw Error('This disclosure interview is closed.');};
  const typed = (field, value) => field.type === 'checkbox' ? typeof value === 'boolean' : typeof value === 'string' && [...value].length <= 8192;
  if (fields.some(field => !typed(field, values[field.name]))) throw TypeError('Use the named disclosure answer types.');
  const answers = kind => Object.fromEntries(fields.filter(field => field.kind === kind).map(field => [field.responseKey, values[field.name]]));
  const evaluated = () => {
    check(); const seller = answers('seller'), water = answers('water');
    return fields.map(field => {
      const value = values[field.name], relevant = field.kind ? disclosureDetailRelevant(field.kind, field.responseKey, seller, water) : null;
      const retained = relevant === false && value.trim() !== '';
      return {...field, value, visible: (!field.kind || field.kind !== 'water' || values.includeWaterRights === true) && (relevant !== false || retained),
        help: retained ? 'Saved details are kept. Review or clear them if they no longer apply.' : field.help};
    });
  };
  const steps = () => {
    const all = evaluated(); const named = names => all.filter(field => field.visible && names.includes(field.name));
    const result = [{id: 'property', title: 'Property and parties', fields: named(metadata.map(field => field.name))}];
    for (const kind of ['seller', ...(values.includeWaterRights === true ? ['water'] : [])]) {
      for (const group of groups[kind]) {
        const visible = named(group.fields.map(field => field.name));
        // Small native pages preserve the website's grouping and question order.
        for (let offset = 0; offset < visible.length; offset += 12) {
          result.push({id: group.id + '-' + offset, title: group.title + (visible.length > 12 ? ` (${Math.floor(offset / 12) + 1})` : ''),
            help: group.help, fields: visible.slice(offset, offset + 12)});
        }
      }
    }
    return [...result, {id: 'review', title: 'Review disclosure answers', fields: []}];
  };
  const validate = id => {
    const step = steps().find(row => row.id === id); if (!step) throw Error('Choose an available disclosure step.');
    const errors = {};
    for (const field of step.fields) {
      if (field.type === 'checkbox') continue;
      if (field.required && !field.value.trim()) errors[field.name] = `Complete ${field.label.toLowerCase()}.`;
      else if ([...field.value].length > field.maxLength) errors[field.name] = `Keep this answer within ${field.maxLength} characters.`;
      else if (field.options && !field.options.some(option => option.value === field.value)) errors[field.name] = 'Choose one of the options shown on the form.';
      else if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(field.value)) errors[field.name] = 'Remove the unsupported control character.';
      if (field.kind === 'water' && ['water_well_count_total', 'water_well_count_in_use', 'water_well_count_capped'].includes(field.responseKey)
          && field.value && !/^[0-9]{1,4}$/.test(field.value)) errors[field.name] = 'Enter a whole number from 0 to 9,999 or leave it blank.';
    }
    return errors;
  };
  const validateAll = () => {for (const step of steps()) {const errors = validate(step.id); if (Object.keys(errors).length) return {stepId: step.id, errors};} return null;};
  const baseline = JSON.stringify(values);
  return Object.freeze({userId, formCode: 'TREC-55-1', title: 'Seller’s disclosure', introduction: DISCLOSURE_INTRODUCTION,
    getSteps: steps, getFields: () => evaluated().filter(field => field.visible), getValues() {check(); return clone(values);},
    isDirty() {check(); return JSON.stringify(values) !== baseline;}, validate, validateAll,
    set(name, value) {check(); const field = fields.find(field => field.name === name); if (!field || !typed(field, value)) throw TypeError('Use the named disclosure answer type.'); values[name] = value;},
    setAddressSelection(selection) {check(); validatedGoogleAddressParts(selection);
      if ([...selection.formattedAddress].length > 400 || /[\u0000-\u001f]/.test(selection.formattedAddress)) throw Error('Review the complete property address.');
      values.propertyAddress = selection.formattedAddress;},
    collect() {
      const invalid = validateAll(); if (invalid) throw Object.assign(Error('Review the disclosure entries.'), {validation: invalid});
      const collected = kind => Object.fromEntries(Object.entries(answers(kind)).filter(([, value]) => value !== ''));
      const names = prefix => [values[prefix + 'One'], values[prefix + 'Two']].map(name => name.trim()).filter(Boolean);
      return {propertyAddress: values.propertyAddress, sellerNames: names('seller'), buyerNames: names('buyer'),
        responseData: collected('seller'), waterRightsData: values.includeWaterRights === true ? collected('water') : {}, includeWaterRights: values.includeWaterRights === true};
    },
    dispose() {active = false; values = {};},
  });
}
