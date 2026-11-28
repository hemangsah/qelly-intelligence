import assert from 'node:assert/strict';

export function qualifiedPreviewChecks(checks,sha){
  assert.match(sha,/^[a-f0-9]{40}$/);
  assert.ok(Array.isArray(checks));
  const candidates=[];
  for(const check of checks){
    if(check.name!=='Cloudflare Pages'||check.app?.slug!=='cloudflare-workers-and-pages'||check.head_sha!==sha||check.status!=='completed'||check.conclusion!=='success')continue;
    if(!Number.isSafeInteger(check.id)||check.id<=0)continue;
    let details;try{details=new URL(check.details_url);}catch{continue;}
    if(details.origin!=='https://dash.cloudflare.com'||details.username||details.password)continue;
    const target=details.searchParams.get('to')||details.pathname;
    const deploymentId=target.match(/^\/[a-f0-9]{32}\/pages\/view\/qelly-intelligence\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\/?$/)?.[1];
    if(!deploymentId)continue;
    candidates.push({checkId:check.id,deploymentId,site:'https://'+deploymentId.slice(0,8)+'.qelly-intelligence.pages.dev',completedAt:check.completed_at||''});
  }
  return candidates.sort((a,b)=>b.completedAt.localeCompare(a.completedAt)||b.checkId-a.checkId);
}

export async function resolveHeaderPreview({repository,sha,token,fetcher=fetch,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),attempts=60}){
  assert.equal(repository,'hemangsah/qelly-intelligence');assert.match(sha,/^[a-f0-9]{40}$/);assert.ok(typeof token==='string'&&token.length>0);assert.ok(Number.isSafeInteger(attempts)&&attempts>=1&&attempts<=60);
  const base='https://api.github.com/repos/'+repository+'/commits/'+sha+'/check-runs';
  for(let attempt=0;attempt<attempts;attempt++){
    const candidates=[];
    for(let page=1;page<=3;page++){
      const url=base+'?check_name=Cloudflare%20Pages&filter=all&per_page=100&page='+page;
      const response=await fetcher(url,{headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(10000)});
      assert.equal(response.status,200,'Cloudflare check history must be readable');
      const body=await response.json();assert.ok(Array.isArray(body.check_runs));assert.ok(Number.isSafeInteger(body.total_count)&&body.total_count>=0&&body.total_count<=300,'Cloudflare check history exceeds bounded read');
      candidates.push(...qualifiedPreviewChecks(body.check_runs,sha));
      if(page*100>=body.total_count)break;
    }
    candidates.sort((a,b)=>b.completedAt.localeCompare(a.completedAt)||b.checkId-a.checkId);
    const seen=new Set();
    for(const candidate of candidates){
      if(seen.has(candidate.site))continue;seen.add(candidate.site);
      try{
        const response=await fetcher(candidate.site+'/qelly-release.json',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
        if(response.ok&&(await response.json()).releaseSha===sha)return {...candidate,sourceSha:sha};
      }catch{}
    }
    if(attempt+1<attempts)await sleep(10000);
  }
  throw Error('Exact successful Cloudflare preview and public release identity required');
}
