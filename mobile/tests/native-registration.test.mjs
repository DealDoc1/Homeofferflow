import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient,AuthRetryableFetchError} from '@supabase/supabase-js';
import {requestAgentRegistrationLink,requestAgentMagicLink,GENERIC_REGISTRATION_RESPONSE,SIGN_IN_REQUEST_UNCONFIRMED_RESPONSE,AGENT_AUTH_CALLBACK_URL} from '../src/auth/magic-link.mjs';
import {createNativeAuthEntry} from '../src/auth/native-auth-entry.mjs';
import {createNativeRegistrationScreen} from '../src/auth/native-registration-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
import React from 'react';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const host=props=>listingInterviewHost({onBack(){},onTerms(){},onPrivacy(){},...props},{factory:createNativeRegistrationScreen});
const setEmail=(ui,value='NEW@Example.test')=>{ui.input('Account email address').props.onChangeText(value);ui.render();};
const confirm=ui=>{ui.button('Create my account and agree to the Terms of Use').props.onPress();ui.render();};
const create=ui=>ui.button('Create account and email sign-in link');
test('registration requires literal explicit confirmation and trusted callback before any Auth request',async()=>{
 let calls=0;const client={auth:{signInWithOtp:async()=>{calls++;return {};}}};
 for(const confirmed of [undefined,false,1,'yes'])assert.equal((await requestAgentRegistrationLink(client,'new@example.test',AGENT_AUTH_CALLBACK_URL,{confirmed})).ok,false);
 for(const redirect of ['https://example.test',AGENT_AUTH_CALLBACK_URL+'?next=bad'])assert.equal((await requestAgentRegistrationLink(client,'new@example.test',redirect,{confirmed:true})).ok,false);
 assert.equal((await requestAgentRegistrationLink(client,'bad',AGENT_AUTH_CALLBACK_URL,{confirmed:true})).ok,false);assert.equal(calls,0);
});
test('real Auth SDK wire creates only on explicit registration and requests the same app callback',async()=>{
 const calls=[];const client=createClient('https://fictional-auth.example.test','fictional-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,init)=>{calls.push({url:String(url),body:JSON.parse(init.body)});return Response.json({});}}});
 await requestAgentRegistrationLink(client,' NEW@Example.test ',AGENT_AUTH_CALLBACK_URL,{confirmed:true});
 await requestAgentMagicLink(client,'new@example.test',AGENT_AUTH_CALLBACK_URL,{createAccount:true});
 assert.equal(calls.length,2);assert.equal(new URL(calls[0].url).pathname,'/auth/v1/otp');
 assert.equal(new URL(calls[0].url).searchParams.get('redirect_to'),AGENT_AUTH_CALLBACK_URL);
 assert.equal(calls[0].body.create_user,true);assert.equal(calls[1].body.create_user,false);assert.equal(calls[0].body.email,'new@example.test');
 assert.equal(calls[0].body.data?.role,undefined);assert.equal(calls[0].body.password,undefined);
});
test('provider failures never expose account existence, raw errors or claim completed registration',async()=>{
 for(const response of [{},{error:new Error('PRIVATE user already exists')},{error:new AuthRetryableFetchError('PRIVATE',503)}]){
  const result=await requestAgentRegistrationLink({auth:{signInWithOtp:async()=>response}},'new@example.test',AGENT_AUTH_CALLBACK_URL,{confirmed:true});
  assert.deepEqual(result,{ok:true,cooldown:true,message:GENERIC_REGISTRATION_RESPONSE});assert.doesNotMatch(result.message,/PRIVATE|created successfully/);
 }
 for(const run of [async()=>{throw new AuthRetryableFetchError('PRIVATE',0);},async()=>new Promise(()=>{})]){
  const result=await requestAgentRegistrationLink({auth:{signInWithOtp:run}},'new@example.test',AGENT_AUTH_CALLBACK_URL,{confirmed:true,timeoutMs:5});
  assert.deepEqual(result,{ok:false,cooldown:true,message:SIGN_IN_REQUEST_UNCONFIRMED_RESPONSE});
 }
});
test('registration and returning sign-in share normalized-email cooldown and one pending request lane',async()=>{
 let clock=1000,release;const calls=[];
 const client={auth:{signInWithOtp:async input=>{calls.push(input);await new Promise(resolve=>release=resolve);return {};}}};
 const entry=createNativeAuthEntry({client,redirectTo:AGENT_AUTH_CALLBACK_URL,now:()=>clock});
 const pending=entry.register({email:' NEW@Example.test ',confirmed:true});await new Promise(r=>setImmediate(r));
 assert.equal((await entry.signIn('other@example.test')).ok,false);assert.equal(calls.length,1);release();await pending;
 assert.equal(entry.cooldownSeconds('new@example.test'),30);assert.equal((await entry.signIn('NEW@example.test')).ok,false);assert.equal(calls.length,1);
 clock+=30001;const signin=entry.signIn('new@example.test');await new Promise(r=>setImmediate(r));release();await signin;
 assert.equal(calls.length,2);assert.equal(calls[1].options.shouldCreateUser,false);
});
test('registration screen starts unchecked, validates before submitting and clears confirmation when email changes',async()=>{
 const calls=[],ui=host({onRegister:async input=>{calls.push(input);return {ok:true,message:GENERIC_REGISTRATION_RESPONSE};}});
 assert.equal(create(ui).props.disabled,true);assert.equal(ui.button('Create my account and agree to the Terms of Use').props.accessibilityState.checked,false);
 await create(ui).props.onPress();assert.equal(calls.length,0);setEmail(ui,'bad');confirm(ui);await create(ui).props.onPress();ui.render();assert.match(ui.text,/valid email/);assert.equal(calls.length,0);
 setEmail(ui);assert.equal(create(ui).props.disabled,true);confirm(ui);await create(ui).props.onPress();ui.render();assert.deepEqual(calls,[{email:'NEW@Example.test',confirmed:true}]);assert.match(ui.text,/Check your inbox/);ui.unmount();
});
test('terms/privacy stay native and preserve entries without sending or confirming',()=>{
 const opened=[],ui=host({onRegister(){throw Error('must not send');},onTerms:()=>opened.push('terms'),onPrivacy:()=>opened.push('privacy')});setEmail(ui);
 ui.button('Read Terms of Use').props.onPress();ui.button('Read Privacy Policy').props.onPress();ui.render();assert.deepEqual(opened,['terms','privacy']);assert.equal(ui.input('Account email address').props.value,'NEW@Example.test');assert.equal(create(ui).props.disabled,true);ui.unmount();
});
test('rapid registration taps send once; closing ignores a late reply',async()=>{
 let release,calls=0;const ui=host({onRegister:async()=>{calls++;await new Promise(r=>release=r);return {ok:true,message:GENERIC_REGISTRATION_RESPONSE};}});setEmail(ui);confirm(ui);
 const press=create(ui).props.onPress;const pending=press();await press();assert.equal(calls,1);ui.render();assert.equal(ui.input('Account email address').props.editable,false);
 ui.unmount();const updates=ui.updates.length;release();await pending;assert.equal(ui.updates.length,updates);
});
test('a reopened registration screen respects the shared cooldown without an automatic email',()=>{
 const ui=host({onRegister(){throw Error('must not send');},readCooldown:email=>email?17:0});setEmail(ui);confirm(ui);assert.ok(ui.nodes.some(n=>n.props.accessibilityLabel==='Request another link in 17s'&&n.props.disabled));ui.unmount();
});
test('actual unauthenticated root keeps policy overlay above registration for both sign-in and sample views',()=>{
 const require=createRequire(import.meta.url),{transformSync}=require('@babel/core'),jsx=require('@babel/plugin-transform-react-jsx');
 const source=readFileSync(new URL('../App.jsx',import.meta.url),'utf8'),start=source.indexOf('  if (!session && demoMode) return');
 const branch=source.slice(start,source.indexOf('\n  return (',start));
 const compiled=transformSync('function render(){'+branch+'}\nrender();',{babelrc:false,configFile:false,plugins:[[jsx,{runtime:'classic'}]]}).code;
 for(const demoMode of [true,false]){
  const context={React,session:null,demoMode,authBusy:false,authMessage:{},policyModal:'policy-overlay',registrationModal:'registration-overlay',SignInScreen:'SignInScreen',SampleWorkspaceScreen:'SampleWorkspaceScreen'};
  for(const key of ['setDemoMode','openAgentOnboardingPage','openSignInSupportPage','submitMagicLink','setAuthMessage','openPrivacyPolicyPage','openAccountDeletionRequestEmail'])context[key]=()=>{};
  const result=vm.runInNewContext(compiled,context),children=result.props.children;
  assert.equal(children[0].type,demoMode?'SampleWorkspaceScreen':'SignInScreen');assert.equal(children[1],'registration-overlay');assert.equal(children[2],'policy-overlay');
 }
});
