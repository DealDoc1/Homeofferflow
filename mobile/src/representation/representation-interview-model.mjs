import { WEB_REPRESENTATION_FORMS, applyWebRepresentationConditions } from './web-representation-questions.generated.mjs';
import {parseCalendarDate} from '../data/calendar-date.mjs';
import {createRepresentationPacketChoices} from './representation-packet-choices.mjs';
const clone = value => JSON.parse(JSON.stringify(value));
const fees = ['purchasePercentage', 'purchaseFlatFee', 'leaseOneMonthPercentage', 'leaseTotalRentsPercentage', 'leaseFlatFee'];
const groups = [['clients', 'Client information', ['clientOne', 'clientTwo', 'clientAddress', 'clientCityStateZip', 'clientPhone', 'clientEmail']], ['terms', 'Service area and dates', ['marketArea', 'termStart', 'termEnd']], ['services', 'Services', ['serviceLevel', 'showingFee']], ['compensation', 'Agreed compensation', [...fees, 'retainerAmount', 'retainerTreatment', 'protectionDays', 'paymentCounty']], ['signers', 'Intermediary and signer choices', ['intermediary', 'signerPlan']]];
export function createRepresentationInterviewModel({
  formCode,
  userId,
  initialValues = {},
  packetOptions = null
}) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId || '')) throw new Error('Sign in again before opening this agreement.');
  if (!Object.hasOwn(WEB_REPRESENTATION_FORMS, formCode)) throw new Error('Choose a supported representation agreement.');
  const schema = clone(WEB_REPRESENTATION_FORMS[formCode]);
  const packet = packetOptions ? createRepresentationPacketChoices(packetOptions) : null;
  let active = true,
    notices = [];
  const covered = new Set(groups.flatMap(group => group[2]));
  if (schema.fields.some(field => !covered.has(field.name))) throw Error('A representation question needs a native step.');
  let values = Object.fromEntries(schema.fields.map(field => [field.name, initialValues[field.name] === undefined ? field.initialValue : String(initialValues[field.name] ?? '')]));
  const check = () => {
    if (!active) throw new Error('This agreement interview is closed.');
  };
  function evaluate() {
    check();
    const controls = new Map(schema.fields.map(field => [field.name, {
      value: values[field.name],
      required: field.required,
      disabled: false
    }]));
    const containers = new Map(Object.entries(schema.containers).map(([id, value]) => [id, {
      style: {
        display: value.hidden ? 'none' : ''
      }
    }]));
    const fullLabels = new Map(schema.fields.filter(field => field.fullService).map(field => [field.name, {
      style: {
        display: ''
      },
      querySelectorAll: () => [controls.get(field.name)]
    }]));
    const modal = {
      querySelector(selector) {
        if (selector === 'input[name="serviceLevel"]:checked') return values.serviceLevel ? {
          value: values.serviceLevel
        } : null;
        if (selector.startsWith('#')) return containers.get(selector.slice(1));
        const name = selector.match(/\[name="([^"]+)"\]/)?.[1];
        if (!controls.has(name)) throw Error('Canonical question is unavailable.');
        return controls.get(name);
      },
      querySelectorAll(selector) {
        if (selector === '[data-txr1507-full-services]') return [...fullLabels.values()];
        throw Error('Canonical question group is unavailable.');
      }
    };
    applyWebRepresentationConditions(formCode, {
      modal
    });
    notices = (schema.notices || []).filter(notice => containers.get(notice.id)?.style.display !== 'none').map(notice => notice.text);
    const fields = schema.fields.map(field => {
      const control = controls.get(field.name);
      values[field.name] = control.value;
      return {
        ...clone(field),
        value: control.value,
        required: control.required,
        disabled: control.disabled,
        visible: !control.disabled && (!field.container || containers.get(field.container)?.style.display !== 'none') && (!field.fullService || fullLabels.get(field.name).style.display !== 'none')
      };
    });
    return fields;
  }
  function steps() {
    const fields = evaluate();
    return [...groups.map(([id, title, names]) => ({
      id,
      title,
      fields: names.map(name => fields.find(field => field.name === name)).filter(field => field?.visible)
    })).filter(step => step.fields.length), ...(packet ? [{id:'documents',title:'Packet documents',fields:packet.getFields()}] : []), {
      id: 'review',
      title: 'Review your entries',
      fields: []
    }];
  }
  const dateValid = value => parseCalendarDate(value) !== null;
  function validate(stepId) {
    if (stepId === 'documents' && packet) return packet.validate();
    const step = steps().find(step => step.id === stepId);
    if (!step) return {};
    const errors = {};
    for (const field of step.fields) {
      const value = field.value.trim();
      if (field.required && !value) errors[field.name] = `Complete ${field.label.toLowerCase()}.`;else if (value && field.options && !field.options.some(option => option.value === value)) errors[field.name] = `Choose an available option for ${field.label.toLowerCase()}.`;else if (field.maxLength && field.value.length > field.maxLength) errors[field.name] = `Keep ${field.label.toLowerCase()} within ${field.maxLength} characters.`;else if (value && field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors[field.name] = 'Enter a valid client email.';else if (value && field.type === 'date' && !dateValid(value)) errors[field.name] = 'Choose a valid date.';
    }
    return errors;
  }
  function invalidAll() {
    for (const step of steps()) {
      const errors = validate(step.id);
      if (Object.keys(errors).length) return {
        stepId: step.id,
        errors
      };
    }
    return null;
  }
  evaluate();
  const fingerprint = () => JSON.stringify({...values, ...(packet ? packet.getValues() : {})});
  const baseline = fingerprint();
  return Object.freeze({
    formCode,
    userId,
    title: schema.title,
    getSteps: steps,
    isDirty() {evaluate(); return fingerprint() !== baseline;},
    getFields: () => [...evaluate().filter(field => field.visible), ...(packet ? packet.getFields() : [])],
    setPacketOptions(options) {check();packet?.setOptions(options);},
    getNotices() {
      evaluate();
      return [...notices];
    },
    getValues() {
      evaluate();
      return {
        ...values,
        ...(packet ? packet.getValues() : {})
      };
    },
    set(name, value) {
      check();
      if (packet?.names.includes(name)) {packet.set(name,value);return;}
      if (!Object.hasOwn(values, name) || !['string', 'number'].includes(typeof value) || typeof value === 'number' && !Number.isFinite(value)) throw Error('Choose an available question and value.');
      values[name] = String(value);
      evaluate();
    },
    validate,
    validateAll: invalidAll,
    collect() {
      check();
      const invalid = invalidAll();
      if (invalid) throw Object.assign(new Error('Review the required agreement entries.'), {
        validation: invalid
      });
      const controls = new Map(evaluate().map(field => [field.name, field])),
        get = name => controls.has(name) && !controls.get(name).disabled ? controls.get(name).value : null;
      const answers = {
        clientNames: ['clientOne', 'clientTwo'].map(name => String(get(name) || '').trim()).filter(Boolean),
        compensation: Object.fromEntries(fees.map(name => [name, get(name)]))
      };
      for (const field of schema.fields) if (!['clientOne', 'clientTwo', ...fees].includes(field.name)) answers[field.name] = get(field.name);
      const documents = packet?.collect();
      if (documents) answers.documentPackage = documents;
      return answers;
    },
    dispose() {
      active = false;
      packet?.dispose();
      values = {};
      notices = [];
    }
  });
}
