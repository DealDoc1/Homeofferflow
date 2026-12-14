import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {displaySubscriptionAccess,displaySubscriptionPlan,shouldDisplaySubscriptionPlan} from '../src/data/agent-workspace.mjs';
const require=createRequire(import.meta.url),React=require('react');
const {transformSync}=require('@babel/core'),jsx=require('@babel/plugin-transform-react-jsx');
const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
const start=app.indexOf('      <View style={styles.profileCard}>\n        <Text accessibilityRole="header" style={styles.iabsTitle}>Plan and access');
assert.ok(start>0);
const section=app.slice(start,app.indexOf('\n      <Pressable accessibilityRole="button" accessibilityLabel={sessionActionKind',start));
const compiled=transformSync(section,{babelrc:false,configFile:false,plugins:[[jsx,{runtime:'classic'}]]}).code;
const cards=['NativeApplePlansCard','NativeAppleRecoveryCard','NativeGooglePlansCard','NativeGoogleRecoveryCard','NativePacketUsageCard','NativeBillingCancellationCard','NativeBillingHistoryCard'];
function render({platform='ios',subscription={plan:'agent',status:'free_admin'},state='ready',error=false}={}){
 let refreshed=0;
 const callbacks=Object.fromEntries(['onLoadApplePlans','onLoadAppleRecoveryOptions','onRecoverApplePurchase','onRecoverApplePending','onLoadGooglePlans','onLoadGoogleRecoveryOptions','onRecoverGooglePurchase','onLoadPacketUsage','onLoadBillingCancellation','onConfirmBillingCancellation','onLoadBillingHistory','onOpenBillingPdf','onClearBillingPdf'].map(name=>[name,()=>name]));
 const context={React,View:'View',Text:'Text',Pressable:'Pressable',SubscriptionDateDetails:'SubscriptionDateDetails',styles:{},Platform:{OS:platform},workspace:{account:{userId:'fictional-owner'},subscription,subscriptionLoadError:error},workspaceLoadState:state,retryingWorkspace:state==='refreshing',editingProfile:false,sessionActionBusy:false,displaySubscriptionAccess,displaySubscriptionPlan,shouldDisplaySubscriptionPlan,onRefresh:()=>refreshed++,...callbacks,...Object.fromEntries(cards.map(name=>[name,name]))};
 const tree=vm.runInNewContext(compiled,context),nodes=[];
 const visit=node=>{if(Array.isArray(node))return node.forEach(visit);if(!node||typeof node!=='object')return;nodes.push(node);visit(node.props?.children);};visit(tree);
 return {nodes,callbacks,text:nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).filter(v=>typeof v==='string').join(' '),refreshes:()=>refreshed};
}
test('Profile has no account billing browser route or callback',()=>{
 assert.doesNotMatch(app,/openAccountBilling|onManagePlan|openAccountDashboard|Check Account on the web|Review plans and billing/);
 assert.doesNotMatch(section,/Linking|openURL|checkout|purchaseSession/);
});
for(const platform of ['ios','android'])test(`${platform} keeps native billing controls and shared free access`,()=>{
 const ui=render({platform});assert.match(ui.text,/Complimentary access/);
 const expected=platform==='ios'?['NativeApplePlansCard','NativeAppleRecoveryCard']:['NativeGooglePlansCard','NativeGoogleRecoveryCard'];
 for(const name of [...expected,'NativePacketUsageCard','NativeBillingCancellationCard','NativeBillingHistoryCard'])assert.ok(ui.nodes.some(n=>n.type===name),name);
 for(const name of cards.filter(n=>!expected.includes(n)&&/Apple|Google/.test(n)))assert.ok(!ui.nodes.some(n=>n.type===name));
 const history=ui.nodes.find(n=>n.type==='NativeBillingHistoryCard');assert.equal(history.props.onOpenPdf,ui.callbacks.onOpenBillingPdf);assert.equal(history.props.onLoad,ui.callbacks.onLoadBillingHistory);
 const renewal=ui.nodes.find(n=>n.type==='NativeBillingCancellationCard');assert.equal(renewal.props.onConfirm,ui.callbacks.onConfirmBillingCancellation);
});
test('loading, missing and failed access stay inside the app',()=>{
 assert.match(render({state:'loading'}).text,/Checking your current access/);
 assert.match(render({subscription:null}).text,/Pull down to refresh/);
 const ui=render({error:true});assert.match(ui.text,/last loaded information/);assert.match(ui.text,/Complimentary access/);
 const retry=ui.nodes.find(n=>n.type==='Pressable');retry.props.onPress();assert.equal(ui.refreshes(),1);
 const busy=render({error:true,state:'refreshing'}).nodes.find(n=>n.type==='Pressable');assert.equal(busy.props.disabled,true);
});
