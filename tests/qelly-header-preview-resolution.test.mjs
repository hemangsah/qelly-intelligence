import test from 'node:test';
import assert from 'node:assert/strict';
import {qualifiedPreviewChecks,resolveHeaderPreview} from '../scripts/qelly-header-preview-resolution.mjs';
const sha='b'.repeat(40),account='a'.repeat(32),repository='hemangsah/qelly-intelligence';
const check=(id,prefix,extra={})=>({id,name:'Cloudflare Pages',app:{slug:'cloudflare-workers-and-pages'},head_sha:sha,status:'completed',conclusion:'success',completed_at:'2026-11-28T04:02:46Z',details_url:'https://dash.cloudflare.com/?to=/'+account+'/pages/view/qelly-intelligence/'+prefix+'-abcd-1234-abcd-1234567890ab',...extra});
const old=check(10,'12345678'),latest=check(11,'abcdef12',{status:'in_progress',conclusion:null});
const response=body=>new Response(JSON.stringify(body),{status:200});
test('historical success remains qualified while the latest check is pending',async()=>{
  const urls=[];const result=await resolveHeaderPreview({repository,sha,token:'fixture',attempts:1,fetcher:async(url,options)=>{urls.push(url);if(url.includes('api.github.com')){assert.match(url,/filter=all/);assert.match(url,/check_name=Cloudflare%20Pages/);return response({total_count:2,check_runs:[latest,old]});}assert.equal(options.headers,undefined);assert.equal(url,'https://12345678.qelly-intelligence.pages.dev/qelly-release.json');return response({releaseSha:sha});}});
  assert.equal(result.checkId,10);assert.equal(result.sourceSha,sha);assert.equal(urls.length,2);
});
test('rejects foreign source, app, check state, project, host and malformed deployment',()=>{
  const invalid=[check(1,'12345678',{head_sha:'c'.repeat(40)}),check(2,'12345678',{app:{slug:'fake'}}),latest,check(4,'12345678',{details_url:old.details_url.replace('qelly-intelligence','other-project')}),check(5,'12345678',{details_url:old.details_url.replace('dash.cloudflare.com','example.org')}),check(6,'invalid!')];assert.deepEqual(qualifiedPreviewChecks(invalid,sha),[]);
});
test('stale or wrong public release cannot qualify; verified historical deployment can',async()=>{
  const newer=check(12,'abcdef12');const result=await resolveHeaderPreview({repository,sha,token:'fixture',attempts:1,fetcher:async url=>url.includes('api.github.com')?response({total_count:2,check_runs:[newer,old]}):response({releaseSha:url.includes('abcdef12')?'c'.repeat(40):sha})});assert.equal(result.checkId,10);
});
test('no success retries within the configured bound and accepts only matched identity',async()=>{
  let reads=0,sleeps=0;const result=await resolveHeaderPreview({repository,sha,token:'fixture',attempts:2,sleep:async ms=>{assert.equal(ms,10000);sleeps++;},fetcher:async url=>url.includes('api.github.com')?response({total_count:1,check_runs:[++reads===1?latest:old]}):response({releaseSha:sha})});assert.equal(result.checkId,10);assert.equal(sleeps,1);
});
test('fails closed on missing identity, missing check and API rejection',async()=>{
  for(const checks of [[],[old]])await assert.rejects(resolveHeaderPreview({repository,sha,token:'fixture',attempts:1,fetcher:async url=>url.includes('api.github.com')?response({total_count:checks.length,check_runs:checks}):response({releaseSha:'c'.repeat(40)})}),/Exact successful Cloudflare preview/);
  await assert.rejects(resolveHeaderPreview({repository,sha,token:'fixture',attempts:1,fetcher:async()=>new Response('',{status:403})}),/check history must be readable/);
});
test('bounded pagination reaches older exact successful checks',async()=>{
  const pages=[];const result=await resolveHeaderPreview({repository,sha,token:'fixture',attempts:1,fetcher:async url=>{const u=new URL(url);if(u.hostname==='api.github.com'){const page=u.searchParams.get('page');pages.push(page);assert.equal(u.searchParams.get('per_page'),'100');assert.ok(['1','2'].includes(page));return response({total_count:101,check_runs:page==='1'?Array.from({length:100},(_,i)=>check(100+i,'abcdef12',{status:'in_progress',conclusion:null})):[old]});}return response({releaseSha:sha});}});assert.equal(result.checkId,10);assert.deepEqual(pages,['1','2']);
});
