import test from 'node:test';
import assert from 'node:assert/strict';
import {anonymousDenialDecision,requireStrictAnonymous404} from '../scripts/qelly-private-evidence-anonymous-denial.mjs';

const headers=values=>({get:name=>values[name]??null});
const response=(status,values={})=>({status,headers:headers(values),body:{cancel:async()=>{}}});
test('literal 404 is the only accepted denial',()=>{
 assert.deepEqual(anonymousDenialDecision(404,headers({})),{accepted:true,retry:false,rateLimited:false});
 for(const status of [200,201,302,401,500])assert.throws(()=>anonymousDenialDecision(status,headers({})));
});
test('non-rate-limited 403 is fatal and never accepted',()=>assert.throws(()=>anonymousDenialDecision(403,headers({'x-ratelimit-remaining':'25'})),/strict 404/));
test('rate-limited 403 is retryable but not accepted',()=>assert.deepEqual(anonymousDenialDecision(403,headers({'x-ratelimit-remaining':'0'})),{accepted:false,retry:true,rateLimited:true}));
test('retry-after also identifies rate limiting',()=>assert.equal(anonymousDenialDecision(403,headers({'retry-after':'3'})).retry,true));
test('bounded retry can reach literal 404',async()=>{
 const queue=[response(403,{'x-ratelimit-remaining':'0'}),response(403,{'retry-after':'1'}),response(404,{'x-ratelimit-remaining':'59'})],sleeps=[];
 const result=await requireStrictAnonymous404(async()=>queue.shift(),'https://api.github.test/private',{attempts:3,delays:[1,2],sleep:async ms=>sleeps.push(ms)});
 assert.equal(result.status,404);assert.equal(result.accepted,true);assert.equal(result.attempt,3);assert.deepEqual(sleeps,[1,2]);assert.deepEqual(result.observations.map(x=>x.status),[403,403,404]);
});
test('bounded retries never convert repeated 403 into success',async()=>{
 const calls=[];await assert.rejects(()=>requireStrictAnonymous404(async()=>{calls.push(1);return response(403,{'x-ratelimit-remaining':'0'});},'https://api.github.test/private',{attempts:3,delays:[0,0],sleep:async()=>{}}),/403 was not accepted/);assert.equal(calls.length,3);
});
test('unexpected success response is rejected immediately',async()=>{
 await assert.rejects(()=>requireStrictAnonymous404(async()=>response(200,{}),'https://api.github.test/private',{attempts:2,delays:[0],sleep:async()=>{}}),/200 instead of strict 404/);
});
