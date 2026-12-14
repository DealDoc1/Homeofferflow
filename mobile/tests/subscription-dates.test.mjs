import test from 'node:test';
import assert from 'node:assert/strict';
import {formatSubscriptionDate,subscriptionDateNotices,createSubscriptionDateDetails} from '../src/data/subscription-dates.mjs';

const date='2027-01-10T18:00:00Z';
const formatted=formatSubscriptionDate(date);

test('active period, trial end, and scheduled cancellation have distinct accurate copy',()=>{
 assert.deepEqual(subscriptionDateNotices({status:'active',current_period_end:date}),[`Current billing period ends ${formatted}.`]);
 assert.deepEqual(subscriptionDateNotices({status:'trialing',trial_ends_at:date}),[`Free trial ends ${formatted}.`]);
 assert.deepEqual(subscriptionDateNotices({status:'active',current_period_end:date,cancel_at_period_end:true}),[`Cancellation scheduled for ${formatted}.`]);
 assert.deepEqual(subscriptionDateNotices({status:'trialing',trial_ends_at:date,cancel_at_period_end:true,cancel_at:'2027-01-09'}),[`Cancellation scheduled for ${formatSubscriptionDate('2027-01-09')}.`]);
 assert.deepEqual(subscriptionDateNotices({status:'active',cancel_at_period_end:true}),['Cancellation is scheduled.']);
});

test('complimentary, inactive, beta, unknown and absent subscriptions never imply recurring billing',()=>{
 for(const status of ['free_admin','beta','past_due','canceled','incomplete','future',null])assert.deepEqual(subscriptionDateNotices({status,current_period_end:date,trial_ends_at:date,cancel_at_period_end:true}),[]);
 assert.deepEqual(subscriptionDateNotices(null),[]);
 assert.deepEqual(subscriptionDateNotices({status:'active',cancel_at_period_end:'false'}),[]);
});

test('dates reject invalid calendar days, rolled times, missing zones and diagnostics',()=>{
 for(const value of [null,0,{},'', 'private diagnostic','2027-02-29','2026-02-30T00:00:00Z','2027-01-10T24:00:00Z','2027-01-10T12:60:00Z','2027-01-10T12:00:00','2027-01-10 garbage'])assert.equal(formatSubscriptionDate(value),'');
 assert.ok(formatSubscriptionDate('2028-02-29'));
 assert.ok(formatSubscriptionDate('2027-01-10T12:00:00.123456+01:00'));
 assert.deepEqual(subscriptionDateNotices({status:'active',current_period_end:'private diagnostic'}),[]);
});

test('calendar-only values do not shift a day in timezones west of UTC',()=>{
 const before=process.env.TZ;
 try{process.env.TZ='America/Los_Angeles';assert.equal(formatSubscriptionDate('2027-01-10'),new Date(2027,0,10,12).toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'}));}
 finally{if(before===undefined)delete process.env.TZ;else process.env.TZ=before;}
});

test('actual native detail renderer wraps readable notices in themed text without links or actions',()=>{
 const style={color:'#b6bfcb',fontSize:14,lineHeight:21};
 const Component=createSubscriptionDateDetails({React:{createElement:(type,props,text)=>({type,props,text})},Text:'Text',style});
 const rows=Component({subscription:{status:'active',current_period_end:date}});
 assert.equal(rows.length,1);assert.equal(rows[0].type,'Text');assert.equal(rows[0].props.style,style);assert.equal(rows[0].text,`Current billing period ends ${formatted}.`);
 assert.deepEqual(Component({subscription:null}),[]);
});
