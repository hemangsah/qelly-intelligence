import assert from 'node:assert/strict';

export function anonymousDenialDecision(status,headers){
 const get=name=>headers?.get?.(name)??null;
 if(status===404)return {accepted:true,retry:false,rateLimited:false};
 if(status!==403)throw new Error('anonymous private asset returned '+status+' instead of strict 404');
 const rateLimited=get('x-ratelimit-remaining')==='0'||get('retry-after')!==null;
 if(!rateLimited)throw new Error('anonymous 403 was not identified as rate limiting; strict 404 still required');
 return {accepted:false,retry:true,rateLimited:true};
}
export async function requireStrictAnonymous404(fetchImpl,url,{headers={},attempts=5,delays=[1000,3000,7000,12000],sleep=ms=>new Promise(r=>setTimeout(r,ms)),timeoutMs=30000}={}){
 assert.equal(typeof fetchImpl,'function');assert.ok(attempts>=1&&attempts<=10);assert.equal(delays.length,Math.max(0,attempts-1));
 const observations=[];
 for(let attempt=1;attempt<=attempts;attempt++){
  const response=await fetchImpl(url,{headers,redirect:'manual',signal:AbortSignal.timeout(timeoutMs)});
  await response.body?.cancel?.().catch?.(()=>{});
  const item={attempt,status:response.status,remaining:response.headers?.get?.('x-ratelimit-remaining')??null,reset:response.headers?.get?.('x-ratelimit-reset')??null,retryAfter:response.headers?.get?.('retry-after')??null,requestId:response.headers?.get?.('x-github-request-id')??null};
  observations.push(item);
  const decision=anonymousDenialDecision(response.status,response.headers);
  if(decision.accepted)return {status:404,attempt,observations,accepted:true};
  if(attempt<attempts)await sleep(delays[attempt-1]);
 }
 throw new Error('anonymous private asset never produced strict 404; 403 was not accepted: '+JSON.stringify(observations));
}
