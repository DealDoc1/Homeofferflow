import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {generatedRules,generatedControls,extractWebOfferRules} from '../../scripts/build_native_offer_rules.mjs';
import {createOfferInterviewModel} from '../src/interview/offer-interview-model.mjs';
import {WEB_OFFER_CONTROLS} from '../src/interview/web-offer-controls.generated.mjs';
import {WEB_OFFER_RULE_NAMES,WEB_OFFER_RULES_SHA256} from '../src/interview/web-offer-rules.generated.mjs';
const htmlPath=fileURLToPath(new URL('../../index.html',import.meta.url));
import { COMPLETE_AGENT_OFFER_ANSWERS as base } from './fixtures/offer-interview-answers.mjs';
const make=extra=>createOfferInterviewModel({answers:{...base,...extra}});

test('all generated rule bodies and all controls remain exactly synchronized with the website',()=>{
 const html=readFileSync(htmlPath,'utf8');
 assert.equal(readFileSync(new URL('../src/interview/web-offer-rules.generated.mjs',import.meta.url),'utf8'),generatedRules(html));
 assert.equal(readFileSync(new URL('../src/interview/web-offer-controls.generated.mjs',import.meta.url),'utf8'),generatedControls(htmlPath));
 assert.equal(extractWebOfferRules(html).hash,WEB_OFFER_RULES_SHA256);assert.equal(WEB_OFFER_RULE_NAMES.length,83);assert.equal(WEB_OFFER_CONTROLS.length,256);
 for(const id of ['assumptionFirstLender','sellerFinancingNoteAmount','sellerTemporaryLeaseTerminationDate','buyerTemporaryLeaseStartDate','waterDisclosureDays','hydrostaticRiskAllocation','environmentalTerminationDays'])assert.ok(WEB_OFFER_CONTROLS.some(f=>f.id===id),id);
});
test('agent model preserves property-first order and requires affirmative disclaimer acknowledgement',()=>{
 const m=createOfferInterviewModel();assert.deepEqual(m.steps.map(x=>x.id),['step0','step2','step1','step3','step5','step6','step7','step8','stepSuccess']);assert.equal(m.validateStep('step0').valid,false);m.setAnswer('termsAccepted',true);assert.equal(m.validateStep('step0').valid,true);assert.throws(()=>m.validateStep('not-a-step'));
});
test('complete ordinary cash interview validates each data step in memory without browser globals',()=>{
 const m=make();for(const step of ['step0','step2','step1','step3','step5','step6','step7'])assert.equal(m.validateStep(step).valid,true,JSON.stringify(m.validateStep(step)));
 const data=m.collect();assert.equal(data.buyer1,'QA Buyer');assert.equal(data.address,base.propAddress);assert.equal(data.price,500000.55);assert.equal(data.loanAmount,0);assert.equal(data.downPayment,500000.55);assert.equal(data.hasBuyerAgent,'yes');
});
test('required omissions focus the first relevant native field and email handling matches HTML email controls',()=>{
 const m=make({buyer1First:'',buyerEmail:'broken'});const invalid=m.validateStep('step1');assert.equal(invalid.valid,false);assert.equal(invalid.firstField,'buyer1First');assert.ok(invalid.invalidFields.includes('buyerEmail'));
 m.setAnswer('buyer1First','QA');m.setAnswer('buyerEmail',' buyer@example.test ');assert.equal(m.validateStep('step1').valid,true);assert.equal(m.collect().buyerEmail,'buyer@example.test');
});
test('new-mortgage and appraisal conditional requirements come from the existing website rules',()=>{
 const m=make({financing:'conventional',loanAmount:'400000.44',downPayment:'100000.11',loanYears:'30',interestRateCap:'6.5',interestFirstYears:'5',originationCap:'1',buyerApprovalDays:'14'});
 let result=m.validateStep('step3');assert.equal(result.valid,false);assert.match(result.message,/appraisal protection/);m.setAnswer('appraisalAddendum','none');assert.equal(m.validateStep('step3').valid,true);
 m.setAnswer('appraisalAddendum','additional');m.setAnswer('appraisalTerminateDays','1.5');assert.equal(m.validateStep('step3').valid,false);m.setAnswer('appraisalTerminateDays','7');assert.equal(m.validateStep('step3').valid,true);
});
test('assumed loans keep exact cents and require seller signing details at the existing signing step',()=>{
 const m=make({financing:'assumption',assumptionCreditDays:'7',assumptionCreditDocuments:['credit_report','other'],assumptionCreditOther:'QA proof',assumptionFirstEnabled:true,assumptionFirstLender:'QA Lender',assumptionFirstBalance:'240000.12',assumptionFirstPayment:'1750.25',assumptionFirstFeeCap:'500.25',assumptionFirstRateCap:'6.125',assumptionSecondEnabled:true,assumptionSecondLender:'QA Second',assumptionSecondBalance:'30000.23',assumptionSecondPayment:'300.50',assumptionSecondFeeCap:'0',assumptionSecondRateCap:'8',assumptionVarianceAdjustment:'cash',assumptionVarianceThreshold:'2500.75'});
 assert.equal(m.validateStep('step3').valid,true,JSON.stringify(m.validateStep('step3')));const data=m.collect();assert.equal(data.loanAmount,'270000.35');assert.equal(data.downPayment,'230000.20');assert.equal(m.validateStep('step7').valid,false);m.setAnswer('seller1Name','QA Seller');m.setAnswer('seller1Email','seller@example.test');assert.equal(m.validateStep('step7').valid,true);
 m.setAnswer('financing','cash');const cash=m.collect();assert.equal(cash.assumptionFirstEnabled,false);assert.equal(cash.assumptionCreditDays,'');assert.equal(cash.loanAmount,0);
});
test('seller-financed note preserves conditional payment terms and cent-exact balance',()=>{
 const m=make({financing:'seller_financing',sellerFinancingCreditDays:'7',sellerFinancingCreditDocuments:['credit_report'],sellerFinancingNoteAmount:'250000.50',sellerFinancingInterestRate:'6.25',sellerFinancingPaymentPlan:'monthly_installments',sellerFinancingInstallmentAmount:'1800.25',sellerFinancingInstallmentInterestStyle:'including_interest',sellerFinancingInstallmentBeginsAfterMonths:'1',sellerFinancingPayoffAfterMonths:'180',sellerFinancingPropertyTransfer:'consent_required',sellerFinancingCasualtyInsurance:'required',sellerFinancingEscrow:'required',sellerFinancingThirdPartyServicer:'will',sellerFinancingEscrowCostPaidBy:'buyer'});
 assert.equal(m.validateStep('step3').valid,true,JSON.stringify(m.validateStep('step3')));assert.equal(m.collect().loanAmount,'250000.50');assert.equal(m.collect().downPayment,'250000.05');m.setAnswer('sellerFinancingNoteAmount','600000');assert.equal(m.validateStep('step3').valid,false);
});
test('HOA and contingency requirements and inactive-answer cleanup follow the website',()=>{
 const m=make({hoa:'yes'});assert.equal(m.validateStep('step5').valid,false);for(const [key,value] of Object.entries({hoaName:'QA HOA',hoaSubdivisionInfo:'received',hoaUpdatedResaleCertificate:'no',hoaReserves:'0',hoaTitleCost:'seller'}))m.setAnswer(key,value);
 assert.equal(m.validateStep('step5').valid,true,JSON.stringify(m.validateStep('step5')));m.setAnswer('saleContingency','yes');assert.equal(m.validateStep('step5').valid,false);m.setAnswer('saleContingency','no');m.setAnswer('hoa','no');const data=m.collect();assert.equal(data.hoaName,'');assert.equal(data.hoaReserves,'');
});
test('leases and optional testing branches enforce their conditional questions',()=>{
 const m=make({leases:'yes'});assert.equal(m.validateStep('step2').valid,false);m.setAnswer('leaseResidential',true);const result=m.validateStep('step2');assert.equal(m.collect().paragraph4Seller1Name,'QA Seller');assert.ok(result.invalidFields.includes('paragraph4Seller1Email'));assert.ok(result.invalidFields.includes('residentialLeaseStatus'));
 const testing=make({hydrostaticTesting:'yes'});assert.equal(testing.validateStep('step5').valid,false);testing.setAnswer('hydrostaticTesting','no');testing.setAnswer('environmentalAssessment','yes');assert.equal(testing.validateStep('step5').valid,false);testing.setAnswer('environmentalAssessment','no');testing.setAnswer('mineralReservation','yes');assert.equal(testing.validateStep('step5').valid,false);
});
test('seller and buyer temporary possession retain all required terms',()=>{
 for(const possession of ['sellerTemporaryLease','buyerTemporaryLease']){
  const m=make({possession});assert.equal(m.validateStep('step7').valid,false);assert.match(m.validateStep('step7').message,/temporary lease|seller \/ tenant/);
 }
});
test('zero fees remain valid while negative, overprecision and fractional day amounts fail',()=>{
 for(const [key,value] of [['earnestMoney','-1'],['offerPrice','1.001'],['optionDays','2.5']]){const m=make({[key]:value});assert.equal(m.validateStep('step3').valid,false,key);}
 assert.equal(make().validateStep('step3').valid,true);
});
test('instances, validation markers, selected choices and returned definitions are isolated',()=>{
 const a=make(),b=make();a.setAnswer('buyer1First','Other');assert.equal(b.collect().buyer1,'QA Buyer');a.setAnswer('buyerEmail','bad');a.validateStep('step1');assert.equal(b.validateStep('step1').valid,true);
 const first=a.snapshot().find(f=>f.id==='possession');first.options[0].label='modified';assert.notEqual(b.snapshot().find(f=>f.id==='possession').options[0].label,'modified');assert.throws(()=>a.setAnswer('financing','invented'));assert.throws(()=>a.setAnswer('__proto__','bad'));
});

test('rule extraction refuses newly introduced network globals or browser actions',()=>{
 const html=readFileSync(htmlPath,'utf8');
 for(const injected of ["fetch('https://example.test');", "window.fetch('https://example.test');", "document.createElement('iframe');"]){
  assert.throws(()=>extractWebOfferRules(html.replace('function collectData() {','function collectData() { '+injected)),/Unsupported shared rule dependency|browser side effects|explicit update/);
 }
});
test('generator fails closed if the website removes a required entry point or step configuration',()=>{
 const html=readFileSync(htmlPath,'utf8');assert.throws(()=>extractWebOfferRules(html.replace('function collectData()', 'function renamedCollector()')),/Required website rule missing/);assert.throws(()=>extractWebOfferRules(html.replace('const STEP_CONFIG','const REMOVED_CONFIG')),/script missing/);
});

test('conditional snapshots hide inactive fields and preserve visible canonical labels',()=>{
 const m=make();assert.ok(!m.visibleControls('step3').some(f=>f.id==='loanYears'));m.setAnswer('financing','conventional');assert.ok(m.visibleControls('step3').some(f=>f.id==='loanYears'&&f.label==='Loan Term Years'));m.setAnswer('financing','seller_financing');assert.ok(!m.visibleControls('step3').some(f=>f.id==='loanYears'));assert.ok(m.visibleControls('step3').some(f=>f.id==='sellerFinancingNoteAmount'));
 m.setAnswer('leases','yes');assert.ok(m.visibleControls('step2').some(f=>f.id==='leaseResidential'));m.setAnswer('leaseFixture',true);assert.ok(m.visibleControls('step2').some(f=>f.id==='fixtureRemovalChoice'));assert.ok(!m.visibleControls('step2').some(f=>f.id==='residentialLeaseStatus'));
});
test('website starting points update in place without overriding intentional zero fees or manual amounts',()=>{
 const m=createOfferInterviewModel({answers:{offerPrice:'500000',financing:'conventional'}});let a=m.getAnswers();assert.equal(a.loanYears,'30');assert.equal(a.loanAmount,'450000');assert.equal(a.earnestMoney,'5000');assert.ok(m.snapshot().find(f=>f.id==='loanYears').recommendation.includes('30-year'));
 m.setAnswer('earnestMoney','0');m.setAnswer('loanAmount','400000');m.setAnswer('offerPrice','600000');a=m.getAnswers();assert.equal(a.earnestMoney,'0');assert.equal(a.loanAmount,'400000');
});
test('inactive payment calculator outputs disappear after selecting assumed or seller-financed loans',()=>{
 const m=createOfferInterviewModel({answers:{offerPrice:'500000',financing:'conventional'}});assert.ok(m.outputs('step3').some(o=>o.id==='calcTotal'));m.setAnswer('financing','assumption');assert.ok(!m.outputs('step3').some(o=>o.id==='calcTotal'));m.setAnswer('financing','seller_financing');assert.ok(!m.outputs('step3').some(o=>o.id==='calcTotal'));
});
test('answer snapshots restore radio/checkbox selections and manual values into a separate interview',()=>{
 const m=make({financing:'assumption',assumptionFirstEnabled:true,assumptionCreditDocuments:['funds']});const restored=createOfferInterviewModel({answers:m.getAnswers()});assert.deepEqual(restored.getAnswers(),m.getAnswers());restored.setAnswer('buyer1First','Independent');assert.equal(m.getAnswers().buyer1First,'QA');
});

test('missing credit-document group focuses a native checkbox group and clears on correction',()=>{
 const m=make({financing:'assumption',assumptionCreditDays:'7',assumptionFirstEnabled:true,assumptionFirstLender:'QA Lender',assumptionFirstBalance:'250000',assumptionFirstPayment:'1500',assumptionFirstFeeCap:'0',assumptionFirstRateCap:'6',assumptionVarianceAdjustment:'cash',assumptionVarianceThreshold:'1000'});
 const invalid=m.validateStep('step3');assert.equal(invalid.valid,false);assert.ok(invalid.invalidFields.includes('assumptionCreditDocuments'));assert.equal(invalid.firstField,'assumptionCreditDocuments');m.setAnswer('assumptionCreditDocuments',['funds']);assert.equal(m.validateStep('step3').valid,true);
});

test('all source calculator totals and conditional guidance remain available without showing inactive estimates',()=>{
 const m=createOfferInterviewModel({answers:{offerPrice:'500000',financing:'conventional'}});const outputs=m.outputs('step3');for(const id of ['calcPI','calcTaxes','calcInsurance','calcHoa','calcTotal','calcCashDown','calcClosingCosts','calcSellerCredits','calcEarnestCredit','calcCashToClose'])assert.ok(outputs.some(o=>o.id===id&&o.text),id);
 m.setAnswer('financing','assumption');assert.ok(m.guidance('step3').some(g=>/lender consent/i.test(g.text)));m.setAnswer('financing','cash');assert.ok(!m.guidance('step3').some(g=>/Signing does not obtain lender consent/i.test(g.text)));
});

test('payment estimate settles after an automatic rate change without needing an unrelated keystroke',()=>{
 const m=createOfferInterviewModel({answers:{offerPrice:'500000',financing:'conventional'}});m.setAnswer('interestRateCap','5');const before=m.outputs('step3').find(o=>o.id==='calcPI').text;assert.equal(m.getAnswers().calcInterestRate,'5');m.setAnswer('buyer1First','QA');assert.equal(m.outputs('step3').find(o=>o.id==='calcPI').text,before);
});

test('partial and impossible date edits remain visible but cannot enter collected contract data',()=>{
 const m=make();for(const raw of ['2','2027-02-29','2027-04-31']){m.setAnswer('closingDate',raw);assert.equal(m.snapshot().find(f=>f.id==='closingDate').value,raw);assert.equal(m.collect().closingDate,'');assert.equal(m.validateStep('step7').valid,false);}
 m.setAnswer('closingDate','2028-02-29');assert.equal(m.collect().closingDate,'2028-02-29');assert.equal(m.validateStep('step7').valid,true);
});

test('complete cloud answers round-trip through the website hydrator across ordinary and conditional branches',()=>{
 const cases=[{}, {financing:'conventional',loanAmount:'400000',downPayment:'100000.55',loanYears:'15',interestRateCap:'5.75',interestFirstYears:'15',originationCap:'0',buyerApprovalDays:'14',appraisalAddendum:'none'}, {financing:'assumption',assumptionFirstEnabled:true,assumptionFirstLender:'QA Lender',assumptionFirstBalance:'200000',assumptionFirstPayment:'1500',assumptionFirstFeeCap:'0',assumptionFirstRateCap:'5',assumptionCreditDocuments:['funds'],assumptionCreditDays:'7',assumptionVarianceAdjustment:'cash',assumptionVarianceThreshold:'1000'}, {leases:'yes',leaseResidential:true,paragraph4Seller1Name:'QA Seller',paragraph4Seller1Email:'seller@example.test',residentialLeaseStatus:'assignment',residentialLeaseDelivery:'not_received',residentialLeaseDeliveryDays:'3'}, {hoa:'yes',hoaName:'QA HOA',hoaSubdivisionInfo:'received',hoaUpdatedResaleCertificate:'no',hoaReserves:'0',hoaTitleCost:'seller'}, {possession:'sellerTemporaryLease',seller1Name:'QA Seller',seller1Email:'seller@example.test',sellerTemporaryLeaseTerminationDate:'2027-02-01',sellerTemporaryLeaseRentPerDay:'0',sellerTemporaryLeaseDeposit:'0',sellerTemporaryLeaseUtilitiesPaidByBuyer:'no',sellerTemporaryLeasePetsAllowed:'no',sellerTemporaryLeaseHoldoverPerDay:'100'}];
 for(const branch of cases){const original=make(branch).collect(),restored=createOfferInterviewModel({role:'agent',offerData:original});assert.deepEqual(restored.collect(),original);assert.equal(restored.getAnswers().termsAccepted,false);}
});
