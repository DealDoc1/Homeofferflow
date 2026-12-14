import {AMENDMENT_ANSWER_KEYS,copyAmendmentDraftAnswers,canonicalAmendmentDraftAnswers} from '../amendment/amendment-draft-answers.mjs';
import {WEB_CONSUMER_FORMS} from '../consumer/web-consumer-questions.generated.mjs';
import {sellerMoneyValid,sellerMoneyCanonical,sellerRateValid,sellerMonthsValid} from '../consumer/seller-financing-values.mjs';
import {parseCalendarDate} from '../data/calendar-date.mjs';
import {accountChangedError, fetchWithSessionRecovery, sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {standaloneDraftId} from '../data/standalone-draft-id.mjs';
export const STANDALONE_FORM_CODES = Object.freeze(['TXR-1506', 'TXR-1508', 'TREC-62-0', 'TREC-38-8', 'TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914']);
const terminationReasons = new Set(WEB_CONSUMER_FORMS['TREC-38-8'].fields.filter(field => field.choiceValue).map(field => field.choiceValue));
const bothParty=code=>['TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914'].includes(code);
const environmentalReviews=new Set(WEB_CONSUMER_FORMS['TXR-1917'].fields.filter(field=>field.choiceValue).map(field=>field.choiceValue));
const fixtureOptions=new Set(WEB_CONSUMER_FORMS['TXR-1954'].fields.filter(field=>field.name.startsWith('leasedFixtureTypes:')).map(field=>field.choiceValue));
const creditOptions=new Set(WEB_CONSUMER_FORMS['TXR-1919'].fields.filter(field=>field.choiceValue).map(field=>field.choiceValue));
const sellerCreditOptions=new Set(WEB_CONSUMER_FORMS['TXR-1914'].fields.filter(field=>field.choiceValue).map(field=>field.choiceValue));
const fields = {'TREC-39-11':AMENDMENT_ANSWER_KEYS,'TXR-1914':['propertyAddress', 'buyerNames', 'sellerNames', 'creditDays', 'creditDocuments', 'creditOther', 'noteAmount', 'interestRate', 'paymentPlan', 'onePaymentDueAfterMonths', 'onePaymentInterestTiming', 'installmentAmount', 'installmentInterestStyle', 'installmentBeginsAfterMonths', 'payoffAfterMonths', 'interestOnlyMonths', 'propertyTransfer', 'casualtyInsurance', 'escrow', 'thirdPartyServicer', 'escrowCostPaidBy', 'sellerFinancingReviewAcknowledgment', 'signerEmails'],'TXR-1919':['propertyAddress', 'buyerNames', 'sellerNames', 'creditDays', 'creditDocuments', 'creditOther', 'varianceAdjustment', 'varianceTerminationThreshold', 'loanAssumptionReviewAcknowledgment', 'signerEmails', 'firstLoanEnabled', 'firstLoanLender', 'firstLoanBalance', 'firstLoanPayment', 'firstAssumptionFeeCap', 'firstInterestRateCap', 'secondLoanEnabled', 'secondLoanLender', 'secondLoanBalance', 'secondLoanPayment', 'secondAssumptionFeeCap', 'secondInterestRateCap'],'TXR-1953':['propertyAddress','buyerNames','sellerNames','leaseStatus','deliveryChoice','deliveryDays','oralLeaseNotice','explanation','residentialLeaseReviewAcknowledgment','signerEmails'],'TXR-1954':['propertyAddress','buyerNames','sellerNames','leasedFixtureTypes','leasedFixturesOther','assumedFixtureLeases','assumedFixtureLeasesOther','buyerFirstCost','removalChoice','deliveryChoice','oralFixtureLeaseNotice','fixtureLeaseReviewAcknowledgment','signerEmails'],'TXR-1917':['propertyAddress','buyerNames','sellerNames','reviewTypes','terminationDays','environmentalReviewAcknowledgment','signerEmails'],'TXR-1948':['propertyAddress','buyerNames','sellerNames','appraisalChoice','partialValue','additionalDays','additionalValue','appraisalReviewAcknowledgment','signerEmails'],'TXR-1905':['propertyAddress','buyerNames','sellerNames','reservationChoice','undividedInterest','surfaceRights','mineralReviewAcknowledgment','signerEmails'],'TREC-38-8': ['propertyAddress', 'buyerNames', 'sellerNames', 'terminationReasons', 'otherTerminationBasis', 'terminationAcknowledgment'], 'TREC-62-0': ['propertyAddress', 'buyerNames', 'sellerNames', 'deliveryDate', 'sellerNoticeAcknowledgment'], 'TXR-1506': ['consumerRole', 'additionalNotice', 'noticeAcknowledgment', 'signerPlan'],
  'TXR-1508': ['propertyAddress', 'otherBrokerAgreement', 'unrepresentedAcknowledgment', 'signerPlan']};
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value);
const text = (value, limit) => typeof value === 'string' && [...value].length <= limit;
const fail = (message, code = 'standalone_unconfirmed') => Object.assign(Error(message), {code, customerSafe: true});
const unavailable = () => fail('The document could not be confirmed. Check the same saved-document reference before trying again.');
const invalid = () => fail('Review the client names, document answers, acknowledgements and source.', 'standalone_answers_invalid');
const unsupported = () => fail('This app cannot confirm document saving. Check your saved forms before another attempt.', 'standalone_server_version');
const version = value => {if (value?.nativeStandaloneDraftVersion !== 1) throw unsupported();};

async function request(client, userId, path, body, {fetchImpl = fetch, isCurrent = () => true, timeoutMs = 20000} = {}) {
  if (!client?.auth || !uuid(userId)) throw sessionExpiredError();
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw TypeError('A positive document timeout is required.');
  const encoded = body ? JSON.stringify(body) : null;
  if (encoded?.length > 64000) throw invalid();
  const controller = new AbortController(), deadlineAt = Date.now() + timeoutMs; let timer;
  const check = async () => {
    if (!isCurrent()) throw accountChangedError();
    if (controller.signal.aborted || Date.now() >= deadlineAt) throw unavailable();
    const result = await client.auth.getSession();
    if (!isCurrent()) throw accountChangedError();
    if (result.error || !result.data?.session?.access_token) throw sessionExpiredError();
    if (result.data.session.user?.id !== userId) throw accountChangedError();
    return result.data.session.access_token;
  };
  try {return await Promise.race([(async () => {
    const token = await check();
    const response = await fetchWithSessionRecovery({fetchImpl, url: HOME_OFFER_FLOW_ORIGIN + path, accessToken: token, auth: client.auth,
      expectedUserId: userId, signal: controller.signal, deadlineAt, request: {method: body ? 'POST' : 'GET', credentials: 'omit', redirect: 'error',
        headers: {Accept: 'application/json', ...(body ? {'Content-Type': 'application/json'} : {})}, ...(body ? {body: encoded} : {})}});
    if (response.status === 401) throw sessionExpiredError();
    await check(); const raw = await response.text(); await check();
    if (raw.length > 524288) throw unavailable();
    let value; try {value = JSON.parse(raw);} catch (_) {throw unavailable();}
    if (response.status === 400) throw body?.action === 'get_native_standalone_draft' ? unsupported() : invalid();
    if (response.status === 409) throw fail('This reference already saved a different document. Open it before continuing.', 'standalone_reference_conflict');
    if (!response.ok || !plain(value)) throw unavailable();
    return value;
  })(), new Promise((_, reject) => {timer = setTimeout(() => {controller.abort(); reject(unavailable());}, timeoutMs);})]);}
  catch (failure) {if (['account_changed', 'session_expired', 'session_refresh_timeout', 'standalone_answers_invalid', 'standalone_reference_conflict', 'standalone_server_version'].includes(failure?.code)) throw failure; throw unavailable();}
  finally {clearTimeout(timer); controller.abort();}
}

export function copyStandaloneAnswers(formCode, answers) {
  if(formCode==='TREC-39-11')return copyAmendmentDraftAnswers(answers);
  if (!Object.hasOwn(fields, formCode) || !plain(answers) || Object.keys(answers).sort().join(',') !== ['clientNames', ...fields[formCode]].sort().join(',')
      || !Array.isArray(answers.clientNames) || !answers.clientNames.length || answers.clientNames.length > (bothParty(formCode) ? 4 : 2)
      || answers.clientNames.some(name => !text(name, 2048))) throw invalid();
  const copy = {clientNames: [...answers.clientNames]};
  for (const key of fields[formCode]) {
    const value = answers[key];
    if (key.endsWith('Acknowledgment')||['firstLoanEnabled','secondLoanEnabled'].includes(key)) {if (typeof value !== 'boolean') throw invalid(); copy[key] = value;}
    else if (['otherBrokerAgreement', 'buyerNames', 'sellerNames'].includes(key)) {
      if (!Array.isArray(value) || value.length > 2 || value.some(entry => !text(entry, key === 'otherBrokerAgreement' ? 100 : 2048))) throw invalid(); copy[key] = [...value];
    } else if (key === 'signerEmails') {
      if(!Array.isArray(value)||value.length<2||value.length>4||value.some(entry=>!text(entry,254)))throw invalid();copy[key]=[...value];
    } else if(['leasedFixtureTypes','assumedFixtureLeases','creditDocuments'].includes(key)){
      if(!Array.isArray(value)||!value.length||value.length>5||value.some(entry=>!text(entry,100)))throw invalid();copy[key]=[...value];
    } else if(key==='reviewTypes'){
      if(!Array.isArray(value)||!value.length||value.length>3||value.some(entry=>!text(entry,100)))throw invalid();copy[key]=[...value];
    } else if (key === 'terminationReasons') {
      if (!Array.isArray(value) || !value.length || value.length > 8 || value.some(entry => !text(entry, 100))) throw invalid(); copy[key] = [...value];
    } else {if (!text(value, key === 'signerPlan' || key === 'consumerRole' ? 100 : 4096)) throw invalid(); copy[key] = value;}
  }
  return copy;
}

export function buildStandaloneCreate(input) {
  if (!plain(input) || Object.keys(input).sort().join(',') !== 'answers,formCode,requestId,sourceId,sourceRevision'
      || !uuid(input.sourceId) || !uuid(input.requestId) || !text(input.sourceRevision, 100) || !input.sourceRevision.trim()) throw invalid();
  const {clientNames, ...answers} = copyStandaloneAnswers(input.formCode, input.answers);
  return {action: 'create_native_standalone_draft', nativeStandaloneDraftVersion: 1, formCode: input.formCode,
    formSourceId: input.sourceId.toLowerCase(), expectedSourceRevision: input.sourceRevision, requestId: input.requestId.toLowerCase(), clientNames, answers};
}

export function projectStandaloneDraft(raw, {userId, agreementId, formCode, sourceId, sourceRevision} = {}) {
  if (!plain(raw) || raw.id !== agreementId || !uuid(agreementId) || raw.userId !== userId || !uuid(userId) || !Object.hasOwn(fields, raw.formCode)
      || formCode && raw.formCode !== formCode || !uuid(raw.sourceId) || sourceId && raw.sourceId !== sourceId
      || !text(raw.sourceRevision, 100) || !raw.sourceRevision.trim() || sourceRevision && raw.sourceRevision !== sourceRevision
      || !['draft', 'failed', 'sent', 'signed', 'void'].includes(raw.status) || typeof raw.deliveryReserved !== 'boolean'
      || typeof raw.version !== 'string' || raw.version.length > 128 || !/(Z|[+-]\d\d:\d\d)$/.test(raw.version) || !Number.isFinite(Date.parse(raw.version))
      || raw.creationFingerprint !== null && (typeof raw.creationFingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(raw.creationFingerprint))
      || raw.documentId !== null && (typeof raw.documentId !== 'string' || !/^[A-Za-z0-9_-]{1,180}$/.test(raw.documentId))
      || ['sent', 'signed'].includes(raw.status) && !raw.documentId
      || raw.signingStatus !== null && !text(raw.signingStatus, 100)) throw unavailable();
  if (!plain(raw.answers) || Object.keys(raw.answers).sort().join(',') !== [...fields[raw.formCode]].sort().join(',')) throw unavailable();
  let copied; try {copied = copyStandaloneAnswers(raw.formCode, {clientNames: raw.clientNames, ...raw.answers});} catch (_) {throw unavailable();}
  const {clientNames, ...answers} = copied;
  if(raw.formCode==='TREC-39-11'){try{canonicalAmendmentDraftAnswers(copied);}catch{throw unavailable();}}
  if (clientNames.some(name => !name.trim() || [...name].length > 180) || raw.formCode === 'TXR-1506' &&
      (!['buyer', 'tenant', 'seller', 'landlord', 'other'].includes(answers.consumerRole) || !text(answers.additionalNotice, 1000)
        || answers.noticeAcknowledgment !== true || !['consumers_and_associate', 'consumers_and_broker'].includes(answers.signerPlan))
      || raw.formCode === 'TXR-1508' && (!answers.propertyAddress.trim() || !text(answers.propertyAddress, 400)
        || answers.unrepresentedAcknowledgment !== true || answers.otherBrokerAgreement.length !== clientNames.length
        || answers.otherBrokerAgreement.some(value => !['yes', 'no'].includes(value)) || !['associate_and_clients', 'broker_and_clients'].includes(answers.signerPlan))) throw unavailable();
  if (raw.formCode === 'TREC-62-0' && (!text(answers.propertyAddress, 400) || !answers.propertyAddress.trim()
      || !parseCalendarDate(answers.deliveryDate) || answers.sellerNoticeAcknowledgment !== true
      || JSON.stringify(clientNames) !== JSON.stringify(answers.sellerNames) || !answers.buyerNames.length || !answers.sellerNames.length
      || [...answers.buyerNames, ...answers.sellerNames].some(name => !name.trim() || [...name].length > 180)
      || new Set([...answers.buyerNames, ...answers.sellerNames].map(name => name.toLocaleLowerCase())).size !== answers.buyerNames.length + answers.sellerNames.length)) throw unavailable();
  if (raw.formCode === 'TREC-38-8' && (!text(answers.propertyAddress, 400) || !answers.propertyAddress.trim()
      || answers.terminationAcknowledgment !== true || !text(answers.otherTerminationBasis, 1200)
      || answers.terminationReasons.some(reason => !terminationReasons.has(reason)) || new Set(answers.terminationReasons).size !== answers.terminationReasons.length
      || answers.terminationReasons.includes('other') && !answers.otherTerminationBasis.trim()
      || !answers.terminationReasons.includes('other') && answers.otherTerminationBasis !== ''
      || JSON.stringify(clientNames) !== JSON.stringify(answers.buyerNames) || !answers.buyerNames.length || !answers.sellerNames.length
      || [...answers.buyerNames, ...answers.sellerNames].some(name => !name.trim() || [...name].length > 180)
      || new Set([...answers.buyerNames, ...answers.sellerNames].map(name => name.toLocaleLowerCase())).size !== answers.buyerNames.length + answers.sellerNames.length)) throw unavailable();
  if (raw.formCode === 'TXR-1905' && (!text(answers.propertyAddress,400)||!answers.propertyAddress.trim()
      ||answers.mineralReviewAcknowledgment!==true||!['all','undivided_interest'].includes(answers.reservationChoice)||!['waived','not_waived'].includes(answers.surfaceRights)
      ||(answers.reservationChoice==='all'?answers.undividedInterest!=='':(!/^\d{1,3}(?:\.\d{1,3})?$/.test(answers.undividedInterest)||Number(answers.undividedInterest)>100))
      ||answers.signerEmails.length!==clientNames.length||answers.signerEmails.some(email=>email!==email.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||new Set(answers.signerEmails).size!==answers.signerEmails.length
      ||JSON.stringify(clientNames)!==JSON.stringify([...answers.buyerNames,...answers.sellerNames])||!answers.buyerNames.length||!answers.sellerNames.length
      ||[...answers.buyerNames,...answers.sellerNames].some(name=>!name.trim()||[...name].length>180)
      ||new Set(clientNames.map(name=>name.toLocaleLowerCase())).size!==clientNames.length))throw unavailable();
  if(raw.formCode==='TXR-1948'&&(!text(answers.propertyAddress,400)||!answers.propertyAddress.trim()||answers.appraisalReviewAcknowledgment!==true
      ||!['waiver','partial_waiver','additional_right'].includes(answers.appraisalChoice)
      ||(answers.appraisalChoice==='partial_waiver'?!/^\d{1,9}(?:\.\d{1,2})?$/.test(answers.partialValue):answers.partialValue!=='')
      ||(answers.appraisalChoice==='additional_right'?(!/^\d{1,3}$/.test(answers.additionalDays)||Number(answers.additionalDays)<1||!/^\d{1,9}(?:\.\d{1,2})?$/.test(answers.additionalValue)):(answers.additionalDays!==''||answers.additionalValue!==''))
      ||answers.signerEmails.length!==clientNames.length||answers.signerEmails.some(email=>email!==email.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||new Set(answers.signerEmails).size!==answers.signerEmails.length
      ||JSON.stringify(clientNames)!==JSON.stringify([...answers.buyerNames,...answers.sellerNames])||!answers.buyerNames.length||!answers.sellerNames.length
      ||[...answers.buyerNames,...answers.sellerNames].some(name=>!name.trim()||[...name].length>180)||new Set(clientNames.map(name=>name.toLocaleLowerCase())).size!==clientNames.length))throw unavailable();
  if(raw.formCode==='TXR-1917'&&(!text(answers.propertyAddress,400)||!answers.propertyAddress.trim()||answers.environmentalReviewAcknowledgment!==true
      ||answers.reviewTypes.some(value=>!environmentalReviews.has(value))||new Set(answers.reviewTypes).size!==answers.reviewTypes.length
      ||!/^\d{1,3}$/.test(answers.terminationDays)||Number(answers.terminationDays)<1
      ||answers.signerEmails.length!==clientNames.length||answers.signerEmails.some(email=>email!==email.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||new Set(answers.signerEmails).size!==answers.signerEmails.length
      ||JSON.stringify(clientNames)!==JSON.stringify([...answers.buyerNames,...answers.sellerNames])||!answers.buyerNames.length||!answers.sellerNames.length
      ||[...answers.buyerNames,...answers.sellerNames].some(name=>!name.trim()||[...name].length>180)||new Set(clientNames.map(name=>name.toLocaleLowerCase())).size!==clientNames.length))throw unavailable();
  if(raw.formCode==='TXR-1954'&&(!text(answers.propertyAddress,400)||!answers.propertyAddress.trim()||answers.fixtureLeaseReviewAcknowledgment!==true
      ||[answers.leasedFixtureTypes,answers.assumedFixtureLeases].some(list=>list.some(value=>!fixtureOptions.has(value))||new Set(list).size!==list.length)
      ||!text(answers.leasedFixturesOther,180)||!text(answers.assumedFixtureLeasesOther,180)||!text(answers.oralFixtureLeaseNotice,500)
      ||(answers.leasedFixtureTypes.includes('other')?!answers.leasedFixturesOther.trim():answers.leasedFixturesOther!=='')
      ||(answers.assumedFixtureLeases.includes('other')?!answers.assumedFixtureLeasesOther.trim():answers.assumedFixtureLeasesOther!=='')
      ||(answers.buyerFirstCost!==''&&!/^\d{1,9}(?:\.\d{1,2})?$/.test(answers.buyerFirstCost))
      ||!['will','will_not'].includes(answers.removalChoice)||!['received','not_received','oral_notice'].includes(answers.deliveryChoice)
      ||(answers.deliveryChoice==='oral_notice'?!answers.oralFixtureLeaseNotice.trim():answers.oralFixtureLeaseNotice!=='')
      ||answers.signerEmails.length!==clientNames.length||answers.signerEmails.some(email=>email!==email.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||new Set(answers.signerEmails).size!==answers.signerEmails.length
      ||JSON.stringify(clientNames)!==JSON.stringify([...answers.buyerNames,...answers.sellerNames])||!answers.buyerNames.length||!answers.sellerNames.length
      ||[...answers.buyerNames,...answers.sellerNames].some(name=>!name.trim()||[...name].length>180)||new Set(clientNames.map(name=>name.toLocaleLowerCase())).size!==clientNames.length))throw unavailable();
  if(raw.formCode==='TXR-1953'&&(!text(answers.propertyAddress,400)||!answers.propertyAddress.trim()||answers.residentialLeaseReviewAcknowledgment!==true
      ||!['termination','assignment'].includes(answers.leaseStatus)||!text(answers.explanation,1200)||!text(answers.oralLeaseNotice,500)
      ||(answers.leaseStatus==='termination'?(answers.deliveryChoice!==''||answers.deliveryDays!==''||answers.oralLeaseNotice!==''):
          (!['received','not_received','oral_notice'].includes(answers.deliveryChoice)
            ||(answers.deliveryChoice==='not_received'?(!/^\d{1,3}$/.test(answers.deliveryDays)||Number(answers.deliveryDays)<1):answers.deliveryDays!=='')
            ||(answers.deliveryChoice==='oral_notice'?!answers.oralLeaseNotice.trim():answers.oralLeaseNotice!=='')))
      ||answers.signerEmails.length!==clientNames.length||answers.signerEmails.some(email=>email!==email.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||new Set(answers.signerEmails).size!==answers.signerEmails.length
      ||JSON.stringify(clientNames)!==JSON.stringify([...answers.buyerNames,...answers.sellerNames])||!answers.buyerNames.length||!answers.sellerNames.length
      ||[...answers.buyerNames,...answers.sellerNames].some(name=>!name.trim()||[...name].length>180)||new Set(clientNames.map(name=>name.toLocaleLowerCase())).size!==clientNames.length))throw unavailable();
  if(raw.formCode==='TXR-1919'){
    if(!text(answers.propertyAddress,400)||!answers.propertyAddress.trim()||answers.loanAssumptionReviewAcknowledgment!==true
        ||!/^\d{1,3}$/.test(answers.creditDays)||Number(answers.creditDays)<1
        ||answers.creditDocuments.some(value=>!creditOptions.has(value))||new Set(answers.creditDocuments).size!==answers.creditDocuments.length
        ||!text(answers.creditOther,180)||(answers.creditDocuments.includes('other')?!answers.creditOther.trim():answers.creditOther!=='')
        ||!answers.firstLoanEnabled&&!answers.secondLoanEnabled||!['cash','sales_price'].includes(answers.varianceAdjustment)
        ||!/^\d{1,9}(?:\.\d{1,2})?$/.test(answers.varianceTerminationThreshold)
        ||answers.signerEmails.length!==clientNames.length||answers.signerEmails.some(email=>email!==email.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||new Set(answers.signerEmails).size!==answers.signerEmails.length
        ||JSON.stringify(clientNames)!==JSON.stringify([...answers.buyerNames,...answers.sellerNames])||!answers.buyerNames.length||!answers.sellerNames.length
        ||[...answers.buyerNames,...answers.sellerNames].some(name=>!name.trim()||[...name].length>180)||new Set(clientNames.map(name=>name.toLocaleLowerCase())).size!==clientNames.length)throw unavailable();
    for(const side of ['first','second']){
      const enabled=answers[side+'LoanEnabled'];
      for(const suffix of ['LoanLender','LoanBalance','LoanPayment','AssumptionFeeCap','InterestRateCap']){
        const value=answers[side+suffix];
        if(!enabled){if(value!=='')throw unavailable();continue;}
        if(suffix==='LoanLender'){if(!text(value,180)||!value.trim())throw unavailable();}
        else if(suffix==='InterestRateCap'){if(!/^\d{1,3}(?:\.\d{1,3})?$/.test(value)||Number(value)>100)throw unavailable();}
        else if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(value))throw unavailable();
      }
    }
  }
  if(raw.formCode==='TXR-1914'){
    const months=(value,zero=false)=>sellerMonthsValid(value,zero)&&String(Number(value))===value;
    const money=value=>sellerMoneyValid(value)&&sellerMoneyCanonical(value)===value;
    if(!text(answers.propertyAddress,400)||!answers.propertyAddress.trim()||answers.sellerFinancingReviewAcknowledgment!==true
        ||!months(answers.creditDays)||answers.creditDocuments.some(value=>!sellerCreditOptions.has(value))||new Set(answers.creditDocuments).size!==answers.creditDocuments.length
        ||!text(answers.creditOther,180)||(answers.creditDocuments.includes('other')?!answers.creditOther.trim():answers.creditOther!=='')
        ||!money(answers.noteAmount)||!sellerRateValid(answers.interestRate)||!['one_payment','monthly_installments','interest_only_then_installments'].includes(answers.paymentPlan)
        ||!['consent_not_required','consent_required'].includes(answers.propertyTransfer)||!['required','not_required'].includes(answers.casualtyInsurance)
        ||!['required','not_required'].includes(answers.escrow)
        ||(answers.escrow==='required'?(!['will','will_not'].includes(answers.thirdPartyServicer)||!['buyer','seller'].includes(answers.escrowCostPaidBy)):(answers.thirdPartyServicer!==''||answers.escrowCostPaidBy!==''))
        ||answers.signerEmails.length!==clientNames.length||answers.signerEmails.some(email=>email!==email.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||new Set(answers.signerEmails).size!==answers.signerEmails.length
        ||JSON.stringify(clientNames)!==JSON.stringify([...answers.buyerNames,...answers.sellerNames])||!answers.buyerNames.length||!answers.sellerNames.length
        ||[...answers.buyerNames,...answers.sellerNames].some(name=>!name.trim()||[...name].length>180)||new Set(clientNames.map(name=>name.toLocaleLowerCase())).size!==clientNames.length)throw unavailable();
    if(answers.paymentPlan==='one_payment'){
      if(!months(answers.onePaymentDueAfterMonths,true)||!['maturity','monthly','quarterly'].includes(answers.onePaymentInterestTiming)
          ||['installmentAmount','installmentInterestStyle','installmentBeginsAfterMonths','payoffAfterMonths','interestOnlyMonths'].some(key=>answers[key]!==''))throw unavailable();
    }else if(answers.onePaymentDueAfterMonths!==''||answers.onePaymentInterestTiming!==''||!money(answers.installmentAmount)
        ||!['including_interest','plus_interest'].includes(answers.installmentInterestStyle)||!months(answers.installmentBeginsAfterMonths,true)||!months(answers.payoffAfterMonths)
        ||(answers.paymentPlan==='interest_only_then_installments'?!months(answers.interestOnlyMonths):answers.interestOnlyMonths!==''))throw unavailable();
  }
  return {id: raw.id, userId, formCode: raw.formCode, sourceId: raw.sourceId, sourceRevision: raw.sourceRevision,
    clientNames, answers, version: raw.version, status: raw.status, signingStatus: raw.signingStatus,
    documentId: raw.documentId, creationFingerprint: raw.creationFingerprint, deliveryReserved: raw.deliveryReserved, canEdit: raw.canEdit===true && ['draft','failed'].includes(raw.status) && !raw.documentId && !raw.deliveryReserved};
}

export async function loadStandaloneCatalog(client, userId, {includeAmendmentDrafts=false,...options}={}) {
  const value = await request(client, userId, '/api/admin-dashboard?scope=approved_brokerage_sources', null, options); version(value);
  if(includeAmendmentDrafts&&value.nativeAmendmentDraftVersion!==1)throw unsupported();
  if (!Array.isArray(value.sources) || value.sources.length > 500) throw unavailable();
  const seen = new Set(), sources = [];
  for (const row of value.sources) {
    if (!Object.hasOwn(fields, row?.form_code)||row.form_code==='TREC-39-11'&&!includeAmendmentDrafts) continue;
    if (!uuid(row.id) || row.status !== 'approved' || row.authorization_attested !== true || !text(row.source_revision, 100) || !row.source_revision.trim() || seen.has(row.form_code)) throw unavailable();
    seen.add(row.form_code); sources.push({id: row.id, formCode: row.form_code, revision: row.source_revision});
  }
  return sources;
}

export async function saveStandaloneDraft(client, userId, input, {uuidV5, ...options} = {}) {
  const body = buildStandaloneCreate(input), agreementId = standaloneDraftId(userId, body.requestId, uuidV5);
  const sources = await loadStandaloneCatalog(client, userId, {...options,includeAmendmentDrafts:body.formCode==='TREC-39-11'});
  if (!sources.some(row => row.id === body.formSourceId && row.formCode === body.formCode && row.revision === body.expectedSourceRevision)) throw fail('The document source changed. Refresh it before saving.', 'standalone_source_changed');
  const value = await request(client, userId, '/api/admin-dashboard', body, options); version(value);
  const saved = projectStandaloneDraft(value.agreement, {userId, agreementId, formCode: body.formCode, sourceId: body.formSourceId, sourceRevision: body.expectedSourceRevision});
  if (!saved.creationFingerprint) throw unavailable(); return saved;
}

export async function loadStandaloneDraft(client, userId, agreementId, options) {
  if (!uuid(agreementId)) throw invalid(); agreementId = agreementId.toLowerCase();
  const value = await request(client, userId, '/api/admin-dashboard', {action: 'get_native_standalone_draft', nativeStandaloneDraftVersion: 1, agreementId}, options); version(value);
  return value.agreement === null ? null : projectStandaloneDraft(value.agreement, {userId, agreementId});
}

export async function updateStandaloneDraft(client,userId,agreement,input,options){
 const saved=projectStandaloneDraft(agreement,{userId,agreementId:agreement?.id});
 if(!saved.canEdit)throw fail('This document cannot be edited after signing is reserved.','standalone_edit_unavailable');
 const {clientNames,...answers}=copyStandaloneAnswers(saved.formCode,input);
 if(saved.formCode==='TREC-39-11'){const sources=await loadStandaloneCatalog(client,userId,{...options,includeAmendmentDrafts:true});if(!sources.some(row=>row.id===saved.sourceId&&row.formCode===saved.formCode&&row.revision===saved.sourceRevision))throw fail('The approved amendment source changed. Reopen the saved document.','standalone_source_changed');}
 const value=await request(client,userId,'/api/admin-dashboard',{action:'update_native_standalone_draft',nativeStandaloneDraftVersion:1,agreementId:saved.id,expectedVersion:saved.version,clientNames,answers},options);version(value);
 const result=projectStandaloneDraft(value.agreement,{userId,agreementId:saved.id,formCode:saved.formCode,sourceId:saved.sourceId,sourceRevision:saved.sourceRevision});
 if(result.version===saved.version||!result.canEdit||result.creationFingerprint!==saved.creationFingerprint)throw unavailable();
 return result;
}
