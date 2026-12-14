import test from 'node:test';
import assert from 'node:assert/strict';
import {loadNativePackageReview,loadNativePackagePdf,loadNativeCompletedPackagePdf} from '../src/api/custom-document-packages.mjs';
import {nativePackageReviewFixture,reviewOwner,reviewInput,actualPackageReview} from './helpers/native-package-review-fixture.mjs';
import {completedPackageFixture} from './helpers/completed-package-fixture.mjs';
import {deliveryOwner} from './helpers/package-delivery-fixture.mjs';
import {privatePdfStream as stream} from './helpers/private-pdf-stream.mjs';
const encode=text=>new TextEncoder().encode(text);
async function route(completed){
 if(completed){const f=completedPackageFixture();return {headers:f.data.headers,run:options=>loadNativeCompletedPackagePdf(f.client,deliveryOwner,f.data.attempt,options)};}
 const f=nativePackageReviewFixture(),review=await loadNativePackageReview(f.client,reviewOwner,reviewInput,f.apiOptions);
 return {headers:actualPackageReview.headers,run:options=>loadNativePackagePdf(f.client,reviewOwner,review,0,options)};
}
for(const completed of [false,true]){
 const label=completed?'completed package':'package review';
 test(`${label} accepts a synthetic six-MiB stream using its exact response length instead of the five-MiB agreement cap`,async()=>{
  const r=await route(completed),bytes=new Uint8Array(6*1024*1024);bytes.set(encode('%PDF-1.7\n'));
  const f=stream([bytes],{...r.headers,'Content-Length':String(bytes.length)});let calls=0;
  const result=await r.run({fetchImpl:async()=>{calls++;return f.response;}});
  assert.equal(result.length,6*1024*1024);assert.equal(new TextDecoder().decode(result.subarray(0,5)),'%PDF-');assert.equal(calls,1);assert.ok(bytes.every(x=>x===0));result.fill(0);
 });
 test(`${label} stops when streamed bytes exceed the declared response length and never reads or requests again`,async()=>{
  const r=await route(completed),first=encode('%PDF-'),overflow=encode('too large'),last=encode('never read');
  const f=stream([first,overflow,last],{...r.headers,'Content-Length':'8'});let calls=0;
  await assert.rejects(r.run({fetchImpl:async()=>{calls++;return f.response;}}));
  assert.equal(calls,1);assert.equal(f.reads(),2);assert.equal(f.cancels(),1);assert.ok(first.every(x=>x===0)&&overflow.every(x=>x===0));assert.equal(new TextDecoder().decode(last),'never read');
 });
 test(`${label} a stale screen during streaming cancels and zeroes partial bytes`,async()=>{
  const r=await route(completed),first=encode('%PDF-'),late=encode('late'),f=stream([first,late],{...r.headers,'Content-Length':'9'});let current=true;
  const original=f.response.body.getReader;f.response.body.getReader=()=>{const reader=original();return {...reader,async read(){const result=await reader.read();if(f.reads()===2)current=false;return result;}};};
  await assert.rejects(r.run({isCurrent:()=>current,fetchImpl:async()=>f.response}),{code:'account_changed'});
  assert.equal(f.cancels(),1);assert.ok(first.every(x=>x===0)&&late.every(x=>x===0));
 });
 test(`${label} an interrupted body cancels at the deadline and immediately erases already received chunks`,async()=>{
  const r=await route(completed),first=encode('%PDF-'),f=stream([first],{...r.headers,'Content-Length':'9'});let pending=false;
  const original=f.response.body.getReader;f.response.body.getReader=()=>{const reader=original();return {...reader,read(){if(f.reads()===1){pending=true;return new Promise(()=>{});}return reader.read();}};};
  await assert.rejects(r.run({timeoutMs:20,fetchImpl:async()=>f.response}));assert.equal(pending,true);assert.equal(f.cancels(),1);assert.ok(first.every(x=>x===0));
 });
}
