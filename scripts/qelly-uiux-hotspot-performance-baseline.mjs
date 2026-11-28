import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {routeDefinitions} from '../apps/web/public/assets/route-registry.mjs';
const site='https://terminal.qellyintelligence.com',expected='2f43f258e425dc18135332429f3f5bcff3af6bf2',out='preview/uiux-hotspot-performance';
const routes=['decision-provenance','dex-discovery','live-markets'],appearances=['dark','light'],widths=[1440,390],results=[];
const runner=process.env.GITHUB_SHA;assert.match(runner||'',/^[a-f0-9]{40}$/);
assert.equal(routeDefinitions.length,72);for(const route of routes)assert.ok(routeDefinitions.some(r=>r.route===route&&r.public===true));
await mkdir(out,{recursive:true});
const identity=async()=>{const response=await fetch(site+'/qelly-release.json',{cache:'no-store',signal:AbortSignal.timeout(20000)});assert.equal(response.status,200);const value=await response.json();assert.equal(value.releaseSha,expected);return value.releaseSha;};
await identity();
const browser=await chromium.launch({headless:true,executablePath:process.env.QELLY_BROWSER_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
try{
 for(const route of routes)for(const appearance of appearances)for(const width of widths)for(const repeat of [1,2]){
  const height=width===390?844:900,context=await browser.newContext({viewport:{width,height},colorScheme:appearance,hasTouch:width===390,reducedMotion:'reduce',serviceWorkers:'block'});
  let blockedWrites=[],blockedAds=0,active='fresh';
  await context.route('**/*',async intercepted=>{const request=intercepted.request(),url=new URL(request.url());if(!['GET','HEAD','OPTIONS'].includes(request.method())){blockedWrites.push({mode:active,method:request.method(),origin:url.origin,path:url.pathname});return intercepted.abort('blockedbyclient');}if(/(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com)$/.test(url.hostname)){blockedAds++;return intercepted.abort('blockedbyclient');}return intercepted.continue();});
  await context.addInitScript(value=>{localStorage.setItem('qelly.theme-intelligence.v2',JSON.stringify({version:2,appearance:value,themeFamily:'sovereign-obsidian',persona:'quant-operator'}));const observations={paint:[],lcp:null,shifts:[],tasks:[]};window.__QELLY_HOTSPOT_BASELINE__=observations;for(const type of ['paint','largest-contentful-paint','layout-shift','longtask'])try{new PerformanceObserver(list=>{for(const e of list.getEntries()){if(type==='paint')observations.paint.push({name:e.name,ms:e.startTime});if(type==='largest-contentful-paint')observations.lcp=e.startTime;if(type==='layout-shift'&&!e.hadRecentInput)observations.shifts.push({time:e.startTime,value:e.value});if(type==='longtask')observations.tasks.push({time:e.startTime,duration:e.duration});}}).observe({type,buffered:true});}catch{}},appearance);
  const page=await context.newPage();let errors=[];page.on('pageerror',e=>errors.push(String(e.message).slice(0,300)));
  const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
  try{for(const mode of ['fresh','reload']){
    active=mode;blockedWrites=[];blockedAds=0;errors=[];const key=route+'-'+appearance+'-'+width+'-'+repeat+'-'+mode,row={route,appearance,width,height,repeat,mode,source:expected,runner,status:'failed',productionAccepted:false};
    try{
      await identity();const before=await cdp.send('Performance.getMetrics');const response=mode==='fresh'?await page.goto(site+'/#/'+route,{waitUntil:'domcontentloaded',timeout:45000}):await page.reload({waitUntil:'domcontentloaded',timeout:45000});row.httpStatus=response?.status()??null;
      try{await page.waitForFunction(()=>document.documentElement.dataset.appReady==='true'&&document.querySelector('#main')?.children.length>0,null,{timeout:15000});}catch{row.readinessTimeout=true;}
      await page.waitForTimeout(3000);
      row.observed=await page.evaluate(()=>{const root=document.documentElement,main=document.querySelector('#main'),resource=performance.getEntriesByType('resource');const safeUrl=raw=>{try{const u=new URL(raw,location.href);return u.origin+u.pathname;}catch{return null;}};return{hash:location.hash,appearance:root.dataset.resolvedAppearance||root.dataset.appearance,appReady:root.dataset.appReady,heading:main?.querySelector('h1')?.textContent||null,overflow:root.scrollWidth>innerWidth+1,domNodes:document.querySelectorAll('*').length,styles:[...document.querySelectorAll('link[rel=stylesheet]')].map(x=>safeUrl(x.href)),scripts:[...document.scripts].map(x=>safeUrl(x.src)).filter(Boolean),resourceCount:resource.length,resourceBytes:resource.reduce((sum,e)=>sum+e.transferSize,0),resourceDetails:resource.filter(e=>['script','link','css'].includes(e.initiatorType)).map(e=>({path:safeUrl(e.name),type:e.initiatorType,transferBytes:e.transferSize,durationMs:e.duration})),observations:window.__QELLY_HOTSPOT_BASELINE__,runtime:window.__QELLY_RUNTIME_PERFORMANCE__?.snapshot?.()||null};});
      const after=await cdp.send('Performance.getMetrics'),names=['Nodes','JSEventListeners','JSHeapUsedSize','LayoutCount','RecalcStyleCount','LayoutDuration','RecalcStyleDuration','ScriptDuration','TaskDuration'];row.chromiumBefore=Object.fromEntries(before.metrics.filter(x=>names.includes(x.name)).map(x=>[x.name,x.value]));row.chromiumAfter=Object.fromEntries(after.metrics.filter(x=>names.includes(x.name)).map(x=>[x.name,x.value]));
      const file=key+'.png',png=await page.screenshot({path:out+'/'+file,fullPage:false});row.screenshot={file,sha256:createHash('sha256').update(png).digest('hex')};await identity();
      row.status='captured';row.surfaceMatches=row.httpStatus===200&&row.observed.hash==='#/'+route&&row.observed.appearance===appearance&&row.observed.appReady==='true'&&!!row.observed.heading&&!row.readinessTimeout;
    }catch(e){row.error=String(e.message).slice(0,300);}
    row.blockedWrites=blockedWrites.slice();row.blockedAds=blockedAds;row.pageErrors=errors.slice();results.push(row);
    await writeFile(out+'/report.json',JSON.stringify({source:expected,runner,expectedCases:48,results,boundary:'Anonymous canonical production GET/HEAD/OPTIONS only; unknown writes and advertising requests blocked. Fresh context versus same-context reload under Playwright route interception, which disables browser HTTP cache; no claim of true warm-cache, INP population performance, or complete acceptance.'},null,2)+'\n');
  }}finally{await context.close();}
 }
 await identity();
}finally{await browser.close();}
const receipt={source:expected,runner,cases:results.length,captured:results.filter(r=>r.status==='captured').length,surfaceMatches:results.filter(r=>r.surfaceMatches).length,blockedWrites:results.reduce((sum,r)=>sum+r.blockedWrites.length,0),productionAccepted:false,adServingActivated:false};await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2)+'\n');console.log('QELLY_HOTSPOT_BASELINE '+JSON.stringify(receipt));assert.equal(results.length,48);assert.equal(receipt.captured,48);assert.equal(receipt.surfaceMatches,48);assert.equal(receipt.blockedWrites,0);