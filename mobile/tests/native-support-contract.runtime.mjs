import {readFileSync}from'node:fs';
import assert from'node:assert/strict';
import {uuidV5}from'./helpers/representation-fixtures.mjs';
import {submitSupportRequest}from'../src/api/native-support.mjs';
const input=JSON.parse(readFileSync(0,'utf8')),requests=[];
const client={auth:{getSession:async()=>({data:{session:{user:{id:input.userId},access_token:'fictional'}}})}};
const{action,nativeFeedbackVersion,nativeMessage,...rest}=input.body;const body={...rest,message:nativeMessage};
const receipt=await submitSupportRequest(client,input.userId,body,{uuidV5,fetchImpl:async(url,options)=>{assert.equal(url,'https://www.homeofferflow.com/api/submit-feedback');const request=JSON.parse(options.body);requests.push(request);return Response.json(request.action==='native_feedback_catalog'?input.catalog:input.response,{status:request.action==='native_feedback_catalog'?200:input.status});}});
process.stdout.write(JSON.stringify({body:requests[1],receipt}));
