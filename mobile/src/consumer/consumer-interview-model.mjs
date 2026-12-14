import {parseCalendarDate} from '../data/calendar-date.mjs';
import {WEB_CONSUMER_FORMS, applyWebConsumerConditions} from './web-consumer-questions.generated.mjs';
import {validatedGoogleAddressParts} from '../representation/native-client-address.mjs';
import {sellerMoneyValid,sellerMoneyCanonical,sellerRateValid,sellerMonthsValid} from './seller-financing-values.mjs';
const bothParty=code=>['TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914'].includes(code);
const clone = value => JSON.parse(JSON.stringify(value));
const terminationReasonFields = WEB_CONSUMER_FORMS['TREC-38-8'].fields.filter(field => field.choiceValue);
const environmentalReviewFields=WEB_CONSUMER_FORMS['TXR-1917'].fields.filter(field=>field.choiceValue);
const fixtureChoices=prefix=>WEB_CONSUMER_FORMS['TXR-1954'].fields.filter(field=>field.name.startsWith(prefix+':'));
const creditChoices=(code='TXR-1919')=>WEB_CONSUMER_FORMS[code].fields.filter(field=>field.choiceValue);
const loanFields=side=>['LoanEnabled','LoanLender','LoanBalance','LoanPayment','AssumptionFeeCap','InterestRateCap'].map(key=>side+key);
const groups = {'TXR-1917': [['parties','Property and parties',['propertyAddress','buyerOne','buyerTwo','sellerOne','sellerTwo']],['contacts','Signing contacts',['buyerOneEmail','buyerTwoEmail','sellerOneEmail','sellerTwoEmail']],['reviews','Requested reviews',[...environmentalReviewFields.map(field=>field.name),'terminationDays']],['confirmation','Review confirmation',['environmentalReviewAcknowledgment']]],'TXR-1948': [['parties','Property and parties',['propertyAddress','buyerOne','buyerTwo','sellerOne','sellerTwo']],['contacts','Signing contacts',['buyerOneEmail','buyerTwoEmail','sellerOneEmail','sellerTwoEmail']],['appraisal','Appraisal choice',['appraisalChoice','partialValue','additionalDays','additionalValue']],['confirmation','Review confirmation',['appraisalReviewAcknowledgment']]],'TXR-1905': [['parties','Property and parties',['propertyAddress','buyerOne','buyerTwo','sellerOne','sellerTwo']],['contacts','Signing contacts',['buyerOneEmail','buyerTwoEmail','sellerOneEmail','sellerTwoEmail']],['reservation','Mineral reservation',['reservationChoice','undividedInterest']],['surface','Surface rights and review',['surfaceRights','mineralReviewAcknowledgment']]],'TREC-38-8': [['parties', 'Property and parties', ['propertyAddress', 'buyerOne', 'buyerTwo', 'sellerOne', 'sellerTwo']],
  ['basis', 'Why is the Buyer terminating?', [...terminationReasonFields.map(field => field.name), 'otherTerminationBasis']],
  ['confirmation', 'Notice confirmation', ['terminationAcknowledgment']]], 'TREC-62-0': [['parties', 'Property and parties', ['propertyAddress', 'buyerOne', 'buyerTwo', 'sellerOne', 'sellerTwo']],
  ['notice', 'Delivery and confirmation', ['deliveryDate', 'sellerNoticeAcknowledgment']]], 'TXR-1506': [['clients', 'Consumer information', ['consumerOne', 'consumerTwo', 'consumerRole']],
  ['notice', 'Notice and acknowledgement', ['additionalNotice', 'signerPlan', 'noticeAcknowledgment']]],
  'TXR-1508': [['clients', 'Customer information', ['customerOne', 'customerTwo']],
    ['showing', 'Property and representation status', ['propertyAddress', 'otherBroker1', 'otherBroker2']],
    ['limits', 'Showing limits and acknowledgement', ['signerPlan', 'unrepresentedAcknowledgment']]]};
groups['TXR-1954']=[['parties','Property and parties',['propertyAddress','buyerOne','buyerTwo','sellerOne','sellerTwo']],
  ['contacts','Signing contacts',['buyerOneEmail','buyerTwoEmail','sellerOneEmail','sellerTwoEmail']],
  ['fixtures','Leased fixtures', [...fixtureChoices('leasedFixtureTypes').map(f=>f.name),'leasedFixturesOther']],
  ['assumption','Fixture leases Buyer assumes',[...fixtureChoices('assumedFixtureLeases').map(f=>f.name),'assumedFixtureLeasesOther','buyerFirstCost','removalChoice']],
  ['delivery','Lease delivery and review',['deliveryChoice','oralFixtureLeaseNotice','fixtureLeaseReviewAcknowledgment']]];
groups['TXR-1953']=[['parties','Property and parties',['propertyAddress','buyerOne','buyerTwo','sellerOne','sellerTwo']],
  ['contacts','Signing contacts',['buyerOneEmail','buyerTwoEmail','sellerOneEmail','sellerTwoEmail']],
  ['leases','Residential lease terms',['leaseStatus','deliveryChoice','deliveryDays','oralLeaseNotice','explanation']],
  ['confirmation','Review confirmation',['residentialLeaseReviewAcknowledgment']]];
groups['TXR-1919']=[['parties','Property and parties',['propertyAddress','buyerOne','buyerTwo','sellerOne','sellerTwo']],
  ['contacts','Signing contacts',['buyerOneEmail','buyerTwoEmail','sellerOneEmail','sellerTwoEmail']],
  ['credit','Credit documentation',['creditDays',...creditChoices().map(f=>f.name),'creditOther']],
  ['first','First-lien loan',loanFields('first')],['second','Second-lien loan',loanFields('second')],
  ['variance','Loan-balance variance',['varianceAdjustment','varianceTerminationThreshold']],
  ['confirmation','Review confirmation',['loanAssumptionReviewAcknowledgment']]];
groups['TXR-1914']=[['parties','Property and parties',['propertyAddress','buyerOne','buyerTwo','sellerOne','sellerTwo']],
  ['contacts','Signing contacts',['buyerOneEmail','buyerTwoEmail','sellerOneEmail','sellerTwoEmail']],
  ['credit','Credit documentation',['creditDays',...creditChoices('TXR-1914').map(f=>f.name),'creditOther']],
  ['note','Promissory-note terms',['noteAmount','interestRate']],
  ['payment','Payment plan',['paymentPlan','onePaymentDueAfterMonths','onePaymentInterestTiming','interestOnlyMonths','installmentAmount','installmentInterestStyle','installmentBeginsAfterMonths','payoffAfterMonths']],
  ['protections','Transfer, insurance and escrow',['propertyTransfer','casualtyInsurance','escrow','thirdPartyServicer','escrowCostPaidBy']],
  ['confirmation','Review confirmation',['sellerFinancingReviewAcknowledgment']]];
export function createConsumerInterviewModel({userId, formCode, initialValues = {}}) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId || '') || !Object.hasOwn(WEB_CONSUMER_FORMS, formCode)) throw Error('Open an owned consumer-form interview.');
  const schema = clone(WEB_CONSUMER_FORMS[formCode]);
  if(bothParty(formCode))for(const role of ['buyer','seller'])for(const index of ['One','Two'])schema.fields.push({name:role+index+'Email',type:'email',label:(role==='buyer'?'Buyer':'Seller')+' '+(index==='One'?'1':'2')+' signing email',required:index==='One',maxLength:254,placeholder:'Signing email',containers:[],initialValue:''});
  const covered = groups[formCode].flatMap(row => row[2]);
  if (!initialValues || typeof initialValues !== 'object' || Array.isArray(initialValues) || Object.keys(initialValues).some(name => !schema.fields.some(field => field.name === name))) throw TypeError('Use named consumer answers.');
  if (schema.fields.some(field => Object.hasOwn(initialValues, field.name) && (field.type === 'checkbox' ? typeof initialValues[field.name] !== 'boolean' : typeof initialValues[field.name] !== 'string'))) throw TypeError('Consumer entries must use their named text or checkbox types.');
  if (schema.fields.some(field => !covered.includes(field.name))) throw Error('A consumer question needs a native step.');
  let active = true, values = Object.fromEntries(schema.fields.map(field => [field.name, Object.hasOwn(initialValues, field.name) ? initialValues[field.name] : field.initialValue]));
  const check = () => {if (!active) throw Error('This consumer interview is closed.');};
  function evaluate() {
    check();
    const controls = new Map(schema.fields.map(field => [field.name, {value: values[field.name], required: field.required, get checked() {return this.value === true;}}]));
    const containers = new Map(Object.entries(schema.containers).map(([id, state]) => [id, {style: {display: state.hidden && !state.hiddenAttribute ? 'none' : ''}, hidden: !!state.hiddenAttribute,
      querySelector(selector) {const field = schema.fields.find(field => field.containers.includes(id) && field.type === selector);
        if (!field) throw Error('A canonical container condition needs an adapter.'); return controls.get(field.name);}}]));
    applyWebConsumerConditions(formCode, {modal: {querySelectorAll(selector) {
      const name=selector.match(/^\[name="([^"]+)"\]$/)?.[1];
      if(name&&controls.has(name))return [controls.get(name)];
      throw Error('A canonical consumer condition needs an adapter.');
    }, querySelector(selector) {
      const name = selector.match(/^\[name="([^"]+)"\]$/)?.[1];
      const choice = selector.match(/^\[value="([^"]+)"\]$/)?.[1];
      if (choice) {const field = schema.fields.find(field => field.choiceValue === choice); if (field) return controls.get(field.name);}
      if (name && controls.has(name)) return controls.get(name);
      if (selector.startsWith('#') && containers.has(selector.slice(1))) return containers.get(selector.slice(1));
      throw Error('A canonical consumer condition needs an adapter.');
    }}});
    if(bothParty(formCode))for(const role of ['buyer','seller']){const control=controls.get(role+'TwoEmail');control.required=!!values[role+'Two'].trim();if(!control.required)control.value='';}
    if(formCode==='TXR-1954')for(const [key,choice]of [['leasedFixturesOther','leasedFixtureTypes:other'],['assumedFixtureLeasesOther','assumedFixtureLeases:other']])controls.get(key).required=values[choice]===true;
    for (const [name, control] of controls) values[name] = control.value;
    return schema.fields.map(field => ({...field, value: values[field.name], required: controls.get(field.name).required,
      visible: (!bothParty(formCode)||!['buyerTwoEmail','sellerTwoEmail'].includes(field.name)||!!values[field.name.replace('Email','')].trim()) && (formCode!=='TXR-1954'||!['leasedFixturesOther','assumedFixtureLeasesOther'].includes(field.name)||values[(field.name==='leasedFixturesOther'?'leasedFixtureTypes':'assumedFixtureLeases')+':other']===true) && !field.containers.some(id => containers.get(id)?.hidden || containers.get(id)?.style.display === 'none')}));
  }
  const steps = () => {const fields = evaluate(); return [...groups[formCode].map(([id, title, names]) => ({id, title,
    fields: fields.filter(field => field.visible && names.includes(field.name))})), {id: 'review', title: 'Review document answers', fields: []}];};
  const validate = id => {
    const step = steps().find(step => step.id === id); if (!step) throw Error('Choose an available interview step.');
    const errors = {};
    for (const field of step.fields) {
      if (field.type === 'checkbox') {if (field.required && field.value !== true) errors[field.name] = 'Confirm the acknowledgement before preparing this document.'; continue;}
      if (typeof field.value !== 'string' || field.required && !field.value.trim()) errors[field.name] = `Complete ${field.label.toLowerCase()}.`;
      else if(field.type==='email'&&field.value&& !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field.value.trim())) errors[field.name]='Enter a valid signing email.';
      else if (field.type === 'date' && !parseCalendarDate(field.value)) errors[field.name] = 'Choose the actual delivery date.';
      else if (field.maxLength && [...field.value].length > field.maxLength) errors[field.name] = `Keep this answer within ${field.maxLength} characters.`;
      else if (field.options && field.value && !field.options.some(option => option.value === field.value)) errors[field.name] = 'Choose an available option.';
    }
    if (['TREC-62-0', 'TREC-38-8', 'TXR-1905', 'TXR-1948', 'TXR-1917', 'TXR-1954', 'TXR-1953', 'TXR-1919', 'TXR-1914'].includes(formCode) && id === 'parties') {
      const seen = new Set();
      for (const name of ['buyerOne', 'buyerTwo', 'sellerOne', 'sellerTwo']) {
        const value = values[name].trim().toLocaleLowerCase();
        if (value && seen.has(value)) errors[name] = 'List each Buyer or Seller only once.';
        if (value) seen.add(value);
      }
    }
    if(bothParty(formCode)&&id==='contacts'){
      const seen=new Set();for(const field of step.fields){const email=values[field.name].trim().toLowerCase();if(email&&seen.has(email))errors[field.name]='Each signer needs a different email address.';seen.add(email);}
    }
    if(formCode==='TXR-1954'){
      const prefix=id==='fixtures'?'leasedFixtureTypes':id==='assumption'?'assumedFixtureLeases':null;
      if(prefix&&!fixtureChoices(prefix).some(field=>values[field.name]===true))errors[fixtureChoices(prefix)[0].name]='Choose at least one fixture lease.';
      if(id==='assumption'&&values.buyerFirstCost.trim()&&!/^\d{1,9}(?:\.\d{1,2})?$/.test(values.buyerFirstCost.trim().replaceAll(',','')))errors.buyerFirstCost='Enter a dollar amount with no more than two decimals.';
    }
    if(formCode==='TXR-1953'&&id==='leases'&&values.leaseStatus==='assignment'&&values.deliveryChoice==='not_received'
        &&(!/^\d{1,3}$/.test(values.deliveryDays.trim())||Number(values.deliveryDays)<1))errors.deliveryDays='Enter a positive whole number of days, up to three digits.';
    if(formCode==='TXR-1919'){
      if(id==='credit'){
        if(!/^\d{1,3}$/.test(values.creditDays.trim())||Number(values.creditDays)<1)errors.creditDays='Enter a positive whole number of days, up to three digits.';
        if(!creditChoices().some(f=>values[f.name]===true))errors[creditChoices()[0].name]='Choose at least one credit-documentation item.';
      }
      if(id==='second'&&!values.firstLoanEnabled&&!values.secondLoanEnabled)errors.secondLoanEnabled='Choose at least one loan to be assumed.';
      for(const field of step.fields){
        if(field.name==='varianceTerminationThreshold'||/(LoanBalance|LoanPayment|AssumptionFeeCap)$/.test(field.name)){
          if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(values[field.name].trim().replaceAll(',','')))errors[field.name]='Enter a dollar amount with no more than two decimals.';
        }
        if(field.name.endsWith('InterestRateCap')){
          const rate=values[field.name].trim().replaceAll('%','');
          if(!/^\d{1,3}(?:\.\d{1,3})?$/.test(rate)||Number(rate)>100)errors[field.name]='Enter a percentage no greater than 100, with up to three decimals.';
        }
      }
    }
    if(formCode==='TXR-1914'){
      if(id==='credit'&&!creditChoices(formCode).some(f=>values[f.name]===true))errors[creditChoices(formCode)[0].name]='Choose at least one credit-documentation item.';
      for(const field of step.fields){
        if(['creditDays','onePaymentDueAfterMonths','interestOnlyMonths','installmentBeginsAfterMonths','payoffAfterMonths'].includes(field.name)
            &&!sellerMonthsValid(values[field.name],['onePaymentDueAfterMonths','installmentBeginsAfterMonths'].includes(field.name)))errors[field.name]='Enter the agreed whole-number period, up to 999.';
        if(['noteAmount','installmentAmount'].includes(field.name)&&!sellerMoneyValid(values[field.name]))errors[field.name]='Enter a positive dollar amount with no more than two decimals.';
        if(field.name==='interestRate'&&!sellerRateValid(values.interestRate))errors.interestRate='Enter a percentage from 0 to 100, with up to four decimals.';
      }
    }
    if (formCode === 'TXR-1905' && id === 'reservation' && values.reservationChoice === 'undivided_interest'
        && (!/^\d{1,3}(?:\.\d{1,3})?$/.test(values.undividedInterest.trim().replaceAll('%','')) || Number(values.undividedInterest.trim().replaceAll('%','')) > 100)) {
      errors.undividedInterest = 'Enter a mineral-interest percentage no greater than 100, with up to three decimal places.';
    }
    if(formCode==='TXR-1948'&&id==='appraisal'){
      for(const key of ['partialValue','additionalValue'])if(step.fields.some(f=>f.name===key)&&!/^\d{1,9}(?:\.\d{1,2})?$/.test(values[key].trim().replaceAll(',','')))errors[key]='Enter a dollar amount with no more than two decimals.';
      if(values.appraisalChoice==='additional_right'&&(!/^\d{1,3}$/.test(values.additionalDays.trim())||Number(values.additionalDays)<1))errors.additionalDays='Enter a positive whole number of days, up to three digits.';
    }
    if(formCode==='TXR-1917'&&id==='reviews'){
      if(!environmentalReviewFields.some(field=>values[field.name]===true))errors[environmentalReviewFields[0].name]='Choose at least one review requested by the parties.';
      if(!/^\d{1,3}$/.test(values.terminationDays.trim())||Number(values.terminationDays)<1)errors.terminationDays='Enter a positive whole number of days, up to three digits.';
    }
    if (formCode === 'TREC-38-8' && id === 'basis' && !terminationReasonFields.some(field => values[field.name] === true)) {
      errors[terminationReasonFields[0].name] = 'Choose at least one contract provision stated by the Buyer.';
    }
    return errors;
  };
  const validateAll = () => {for (const step of steps()) {const errors = validate(step.id); if (Object.keys(errors).length) return {stepId: step.id, errors};} return null;};
  evaluate(); const baseline = JSON.stringify(values);
  return Object.freeze({userId, formCode, title: schema.title, introduction: schema.introduction, getSteps: steps,
    getFields: () => evaluate().filter(field => field.visible), getValues() {evaluate(); return clone(values);},
    isDirty() {evaluate(); return JSON.stringify(values) !== baseline;}, validate, validateAll,
    set(name, value) {
      check(); const field = schema.fields.find(field => field.name === name);
      if (!field) throw TypeError('Choose a named consumer answer.');
      const valid = field.type === 'checkbox' ? typeof value === 'boolean' : typeof value === 'string' && value.length <= 8192;
      if (!valid) throw TypeError('Choose a consumer answer with the correct type.');
      values[name] = value; evaluate();
    },
    setAddressSelection(selection) {
      check(); if (!['TXR-1508', 'TREC-62-0', 'TREC-38-8', 'TXR-1905', 'TXR-1948', 'TXR-1917', 'TXR-1954', 'TXR-1953', 'TXR-1919', 'TXR-1914'].includes(formCode)) throw Error('This form has no property address.');
      validatedGoogleAddressParts(selection);
      if ([...selection.formattedAddress].length > 400 || /[\u0000-\u001f]/.test(selection.formattedAddress)) throw Error('Review the complete property address.');
      values.propertyAddress = selection.formattedAddress; evaluate();
    },
    collect() {
      const invalid = validateAll(); if (invalid) throw Object.assign(Error('Review the required consumer-form entries.'), {validation: invalid});
      if(formCode==='TXR-1914'){
        const names=prefix=>[values[prefix+'One'],values[prefix+'Two']].map(name=>name.trim()).filter(Boolean);
        const buyerNames=names('buyer'),sellerNames=names('seller'),one=values.paymentPlan==='one_payment',escrow=values.escrow==='required';
        return{clientNames:[...buyerNames,...sellerNames],buyerNames,sellerNames,propertyAddress:values.propertyAddress,
          signerEmails:['buyerOne','buyerTwo','sellerOne','sellerTwo'].filter(key=>values[key].trim()).map(key=>values[key+'Email'].trim().toLowerCase()),
          creditDays:String(Number(values.creditDays)),creditDocuments:creditChoices(formCode).filter(f=>values[f.name]===true).map(f=>f.choiceValue),creditOther:values['creditDocument:other']?values.creditOther:'',
          noteAmount:sellerMoneyCanonical(values.noteAmount),interestRate:values.interestRate.trim(),paymentPlan:values.paymentPlan,
          onePaymentDueAfterMonths:one?String(Number(values.onePaymentDueAfterMonths)):'',onePaymentInterestTiming:one?values.onePaymentInterestTiming:'',
          installmentAmount:one?'':sellerMoneyCanonical(values.installmentAmount),installmentInterestStyle:one?'':values.installmentInterestStyle,
          installmentBeginsAfterMonths:one?'':String(Number(values.installmentBeginsAfterMonths)),payoffAfterMonths:one?'':String(Number(values.payoffAfterMonths)),
          interestOnlyMonths:values.paymentPlan==='interest_only_then_installments'?String(Number(values.interestOnlyMonths)):'',
          propertyTransfer:values.propertyTransfer,casualtyInsurance:values.casualtyInsurance,escrow:values.escrow,
          thirdPartyServicer:escrow?values.thirdPartyServicer:'',escrowCostPaidBy:escrow?values.escrowCostPaidBy:'',sellerFinancingReviewAcknowledgment:values.sellerFinancingReviewAcknowledgment};
      }
      if(formCode==='TXR-1919'){
        const names=prefix=>[values[prefix+'One'],values[prefix+'Two']].map(name=>name.trim()).filter(Boolean);
        const buyerNames=names('buyer'),sellerNames=names('seller');
        const result={clientNames:[...buyerNames,...sellerNames],buyerNames,sellerNames,propertyAddress:values.propertyAddress,
          signerEmails:['buyerOne','buyerTwo','sellerOne','sellerTwo'].filter(key=>values[key].trim()).map(key=>values[key+'Email'].trim().toLowerCase()),
          creditDays:values.creditDays.trim(),creditDocuments:creditChoices().filter(f=>values[f.name]===true).map(f=>f.choiceValue),
          creditOther:values['creditDocument:other']?values.creditOther:'',varianceAdjustment:values.varianceAdjustment,
          varianceTerminationThreshold:values.varianceTerminationThreshold.trim().replaceAll(',',''),loanAssumptionReviewAcknowledgment:values.loanAssumptionReviewAcknowledgment};
        for(const side of ['first','second']){
          const enabled=values[side+'LoanEnabled'];result[side+'LoanEnabled']=enabled;
          for(const suffix of ['LoanLender','LoanBalance','LoanPayment','AssumptionFeeCap','InterestRateCap'])result[side+suffix]=enabled?(suffix==='LoanLender'?values[side+suffix].trim():values[side+suffix].trim().replaceAll(suffix==='InterestRateCap'?'%':',','')):'';
        }
        return result;
      }
      if(formCode==='TXR-1953'){
        const names=prefix=>[values[prefix+'One'],values[prefix+'Two']].map(name=>name.trim()).filter(Boolean);
        const buyerNames=names('buyer'),sellerNames=names('seller'),assigned=values.leaseStatus==='assignment';
        return{clientNames:[...buyerNames,...sellerNames],buyerNames,sellerNames,propertyAddress:values.propertyAddress,
          signerEmails:['buyerOne','buyerTwo','sellerOne','sellerTwo'].filter(key=>values[key].trim()).map(key=>values[key+'Email'].trim().toLowerCase()),
          leaseStatus:values.leaseStatus,deliveryChoice:assigned?values.deliveryChoice:'',
          deliveryDays:assigned&&values.deliveryChoice==='not_received'?values.deliveryDays.trim():'',
          oralLeaseNotice:assigned&&values.deliveryChoice==='oral_notice'?values.oralLeaseNotice:'',
          explanation:values.explanation,residentialLeaseReviewAcknowledgment:values.residentialLeaseReviewAcknowledgment};
      }
      if(formCode==='TXR-1954'){
        const names=prefix=>[values[prefix+'One'],values[prefix+'Two']].map(name=>name.trim()).filter(Boolean);
        const buyerNames=names('buyer'),sellerNames=names('seller');
        return{clientNames:[...buyerNames,...sellerNames],buyerNames,sellerNames,propertyAddress:values.propertyAddress,
          signerEmails:['buyerOne','buyerTwo','sellerOne','sellerTwo'].filter(key=>values[key].trim()).map(key=>values[key+'Email'].trim().toLowerCase()),
          leasedFixtureTypes:fixtureChoices('leasedFixtureTypes').filter(f=>values[f.name]===true).map(f=>f.choiceValue),
          assumedFixtureLeases:fixtureChoices('assumedFixtureLeases').filter(f=>values[f.name]===true).map(f=>f.choiceValue),
          leasedFixturesOther:values['leasedFixtureTypes:other']?values.leasedFixturesOther:'',assumedFixtureLeasesOther:values['assumedFixtureLeases:other']?values.assumedFixtureLeasesOther:'',
          buyerFirstCost:values.buyerFirstCost.trim().replaceAll(',',''),removalChoice:values.removalChoice,deliveryChoice:values.deliveryChoice,
          oralFixtureLeaseNotice:values.deliveryChoice==='oral_notice'?values.oralFixtureLeaseNotice:'',fixtureLeaseReviewAcknowledgment:values.fixtureLeaseReviewAcknowledgment};
      }
      if(formCode==='TXR-1917'){
        const names=prefix=>[values[prefix+'One'],values[prefix+'Two']].map(name=>name.trim()).filter(Boolean);
        const buyerNames=names('buyer'),sellerNames=names('seller');
        return{clientNames:[...buyerNames,...sellerNames],buyerNames,sellerNames,propertyAddress:values.propertyAddress,
          signerEmails:['buyerOne','buyerTwo','sellerOne','sellerTwo'].filter(key=>values[key].trim()).map(key=>values[key+'Email'].trim().toLowerCase()),
          reviewTypes:environmentalReviewFields.filter(field=>values[field.name]===true).map(field=>field.choiceValue),terminationDays:values.terminationDays.trim(),environmentalReviewAcknowledgment:values.environmentalReviewAcknowledgment};
      }
      if(formCode==='TXR-1948'){
        const names=prefix=>[values[prefix+'One'],values[prefix+'Two']].map(name=>name.trim()).filter(Boolean);
        const buyerNames=names('buyer'),sellerNames=names('seller'),choice=values.appraisalChoice;
        return{clientNames:[...buyerNames,...sellerNames],buyerNames,sellerNames,propertyAddress:values.propertyAddress,
          signerEmails:['buyerOne','buyerTwo','sellerOne','sellerTwo'].filter(key=>values[key].trim()).map(key=>values[key+'Email'].trim().toLowerCase()),
          appraisalChoice:choice,partialValue:choice==='partial_waiver'?values.partialValue.trim().replaceAll(',',''):'',
          additionalDays:choice==='additional_right'?values.additionalDays.trim():'',additionalValue:choice==='additional_right'?values.additionalValue.trim().replaceAll(',',''):'',
          appraisalReviewAcknowledgment:values.appraisalReviewAcknowledgment};
      }
      if (formCode === 'TXR-1905') {
        const names = prefix => [values[prefix + 'One'], values[prefix + 'Two']].map(name => name.trim()).filter(Boolean);
        const buyerNames = names('buyer'), sellerNames = names('seller');
        return {clientNames:[...buyerNames,...sellerNames],buyerNames,sellerNames,propertyAddress:values.propertyAddress,
          signerEmails:['buyerOne','buyerTwo','sellerOne','sellerTwo'].filter(key=>values[key].trim()).map(key=>values[key+'Email'].trim().toLowerCase()),
          reservationChoice:values.reservationChoice,undividedInterest:values.undividedInterest.trim().replaceAll('%',''),
          surfaceRights:values.surfaceRights,mineralReviewAcknowledgment:values.mineralReviewAcknowledgment};
      }
      if (formCode === 'TREC-38-8') {
        const names = prefix => [values[prefix + 'One'], values[prefix + 'Two']].map(name => name.trim()).filter(Boolean);
        const terminationReasons = terminationReasonFields.filter(field => values[field.name] === true).map(field => field.choiceValue);
        return {clientNames: names('buyer'), buyerNames: names('buyer'), sellerNames: names('seller'), propertyAddress: values.propertyAddress,
          terminationReasons, otherTerminationBasis: terminationReasons.includes('other') ? values.otherTerminationBasis : '',
          terminationAcknowledgment: values.terminationAcknowledgment};
      }
      if (formCode === 'TREC-62-0') {
        const names = prefix => [values[prefix + 'One'], values[prefix + 'Two']].map(name => name.trim()).filter(Boolean);
        return {clientNames: names('seller'), sellerNames: names('seller'), buyerNames: names('buyer'), propertyAddress: values.propertyAddress,
          deliveryDate: values.deliveryDate, sellerNoticeAcknowledgment: values.sellerNoticeAcknowledgment};
      }
      const prefix = formCode === 'TXR-1506' ? 'consumer' : 'customer';
      const clientNames = [values[prefix + 'One'], values[prefix + 'Two']].map(name => name.trim()).filter(Boolean);
      return formCode === 'TXR-1506' ? {clientNames, consumerRole: values.consumerRole, additionalNotice: values.additionalNotice,
        noticeAcknowledgment: values.noticeAcknowledgment, signerPlan: values.signerPlan}
        : {clientNames, propertyAddress: values.propertyAddress, otherBrokerAgreement: [values.otherBroker1, ...(clientNames.length === 2 ? [values.otherBroker2] : [])],
          unrepresentedAcknowledgment: values.unrepresentedAcknowledgment, signerPlan: values.signerPlan};
    },
    dispose() {active = false; values = {};},
  });
}

// Hydrate only validated, owned saved answers; verify the complete round trip.
export function createSavedConsumerInterviewModel({agreement,userId}){
 if(agreement?.userId!==userId||agreement.canEdit!==true||agreement.documentId||agreement.deliveryReserved||!['draft','failed'].includes(agreement.status)||!Object.hasOwn(WEB_CONSUMER_FORMS,agreement.formCode))throw Error('Open an editable owned document.');
 const code=agreement.formCode,answers=agreement.answers,initialValues={};
 const choices={terminationReason:'terminationReasons',reviewType:'reviewTypes',creditDocument:'creditDocuments'};
 for(const field of WEB_CONSUMER_FORMS[code].fields){
  if(Object.hasOwn(answers,field.name)&&!Array.isArray(answers[field.name]))initialValues[field.name]=answers[field.name];
  if(field.choiceValue){const prefix=field.name.split(':')[0];initialValues[field.name]=(answers[choices[prefix]||prefix]||[]).includes(field.choiceValue);}
 }
 const names=(prefix,list)=>{initialValues[prefix+'One']=list?.[0]||'';initialValues[prefix+'Two']=list?.[1]||'';};
 if(['TREC-62-0','TREC-38-8'].includes(code)||bothParty(code)){names('buyer',answers.buyerNames);names('seller',answers.sellerNames);}
 else names(code==='TXR-1506'?'consumer':'customer',agreement.clientNames);
 if(code==='TXR-1508'){initialValues.otherBroker1=answers.otherBrokerAgreement[0];initialValues.otherBroker2=answers.otherBrokerAgreement[1]||'';}
 if(bothParty(code)){let index=0;for(const role of ['buyer','seller'])for(const suffix of ['One','Two'])initialValues[role+suffix+'Email']=initialValues[role+suffix]?answers.signerEmails[index++]:'';}
 const model=createConsumerInterviewModel({userId,formCode:code,initialValues});
 const ordered=value=>JSON.stringify(Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))));
 try{if(ordered(model.collect())!==ordered({...answers,clientNames:agreement.clientNames}))throw Error('The saved document terms changed.');return model;}
 catch(cause){model.dispose();throw cause;}
}
