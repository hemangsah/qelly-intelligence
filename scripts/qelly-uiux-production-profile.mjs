// Cloud-only, read-only measurement. Never imported by product code.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const source=process.env.QELLY_UIUX_BASE_SHA,appearance=process.env.QELLY_UIUX_APPEARANCE,width=Number(process.env.QELLY_UIUX_WIDTH),site='https://terminal.qellyintelligence.com',out='uiux-profile';
assert.match(source||'',/^[a-f0-9]{40}$/);assert.ok(['dark','light'].includes(appearance));assert.ok([1440,390].includes(width));await mkdir(out,{recursive:true});
const identity=async()=>{const r=await fetch(site+'/qelly-release.json',{cache:'no-store',signal:AbortSignal.timeout(20000)});assert.equal(r.status,200);assert.equal((await r.json()).releaseSha,source);};
const rendererResponse=await fetch(site+'/assets/routes/dex-discovery.mjs',{cache:'no-store',signal:AbortSignal.timeout(20000)});assert.equal(rendererResponse.status,200);const rendererSha256=createHash('sha256').update(Buffer.from(await rendererResponse.arrayBuffer())).digest('hex');assert.equal(rendererSha256,'ad62c48c1a7bd304e1cecdc86cbcbbba9bb620b886c75a9ab4cc35886ef2b709');
await identity();const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium'});assert.match(browser.version(),/^158\./);const blocked=[],errors=[],interactions=[],memory=[],browserSignals=[],contractCapture={networkReads:0,isolatedReplays:0,sha256:null,status:null};let page;
try{
 const context=await browser.newContext({viewport:{width,height:width===390?844:900},colorScheme:appearance,hasTouch:width===390,serviceWorkers:'block'});
 await context.route('**/*',r=>{if(['GET','HEAD','OPTIONS'].includes(r.request().method()))return r.continue();const u=new URL(r.request().url());blocked.push({method:r.request().method(),origin:u.origin,path:u.pathname,abortedBeforeNetwork:true});return r.abort();});
 // Freeze one successful public contract only inside this isolated UI test.
 // Rate-limited or failed responses are never replaced with a successful fixture.
 let capturedContractPromise=null;
 await context.route(/^https:\/\/terminal\.qellyintelligence\.com\/api\/v1\/discovery\/dex(?:\?.*)?$/,async route=>{
  assert.equal(route.request().method(),'GET');
  if(!capturedContractPromise)capturedContractPromise=(async()=>{const response=await route.fetch();contractCapture.networkReads++;contractCapture.status=response.status();assert.equal(response.status(),200,'A failed or limited live read cannot become a fixture');assert.match(response.headers()['content-type']||'',/application\/json/);const bytes=await response.body();JSON.parse(bytes.toString());contractCapture.sha256=createHash('sha256').update(bytes).digest('hex');return bytes;})();
  else contractCapture.isolatedReplays++;
  await route.fulfill({status:200,headers:{'content-type':'application/json','cache-control':'no-store'},body:await capturedContractPromise});
 });
 await context.addInitScript(a=>{
  localStorage.setItem('qelly.theme-intelligence.v2',JSON.stringify({version:2,appearance:a}));
  const state=window.__QELLY_DEX_DIAGNOSTIC__={armed:null,pending:0,events:[],longTasks:[],eventTiming:[]};
  for(const type of['input','change','click','toggle'])document.addEventListener(type,e=>{
   if(!state.armed||!e.isTrusted||!(e.target instanceof Element)||!e.target.closest('#main'))return;
   const item={action:state.armed,type,trusted:true,at:performance.now(),target:e.target.tagName,frameLatencyMs:null};state.events.push(item);state.pending++;
   requestAnimationFrame(()=>requestAnimationFrame(()=>{item.frameLatencyMs=performance.now()-item.at;state.pending--;}));
  },true);
  try{new PerformanceObserver(l=>state.longTasks.push(...l.getEntries().map(e=>({startTime:e.startTime,duration:e.duration,name:e.name})))).observe({type:'longtask',buffered:true});}catch{}
  try{new PerformanceObserver(l=>state.eventTiming.push(...l.getEntries().filter(e=>e.interactionId).map(e=>({name:e.name,startTime:e.startTime,duration:e.duration,interactionId:e.interactionId})))).observe({type:'event',buffered:true,durationThreshold:16});}catch{}
 },appearance);
 page=await context.newPage();page.on('pageerror',e=>errors.push(String(e.message).slice(0,240)));const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
 const ready=async route=>{await page.waitForFunction(({route,appearance})=>location.hash==='#/'+route&&document.documentElement.dataset.appReady==='true'&&document.documentElement.dataset.resolvedAppearance===appearance&&Boolean(document.querySelector(route==='dex-discovery'?'[data-dex-form]':'.q-about-v2-page')),{route,appearance},{timeout:30000});};
 const goto=async route=>{await page.goto(site+'/#/'+route,{waitUntil:'domcontentloaded',timeout:45000});await ready(route);};
 await goto('dex-discovery');assert.equal(await page.locator('[data-dex-compare-source]').count(),13);assert.equal(await page.locator('[data-dex-evidence]').count(),12);
 const measure=async(action,perform,verify)=>{
  await page.evaluate(label=>{const s=window.__QELLY_DEX_DIAGNOSTIC__;s.events=[];s.armed=label;},action);
  const start=performance.now();await perform();await verify();const automationWallMs=performance.now()-start;
  await page.waitForFunction(()=>window.__QELLY_DEX_DIAGNOSTIC__.pending===0,null,{timeout:5000});
  const result=await page.evaluate(()=>{const s=window.__QELLY_DEX_DIAGNOSTIC__,events=s.events.map(x=>({...x}));s.armed=null;return{events,overflow:document.documentElement.scrollWidth>innerWidth+1};});
  assert.ok(result.events.length>0,action+' must produce a trusted measured event');assert.ok(result.events.every(e=>e.trusted&&Number.isFinite(e.frameLatencyMs)&&e.frameLatencyMs>=0));assert.equal(result.overflow,false);interactions.push({action,automationWallMs,...result});
 };
 for(let repetition=1;repetition<=5;repetition++){
  await measure('source-search-'+repetition,()=>page.getByRole('searchbox',{name:'Find source',exact:true}).fill('no-source-diagnostic-179'),()=>page.waitForFunction(()=>document.querySelector('[data-dex-count]').textContent==='0'));
  await measure('reset-search-'+repetition,()=>page.locator('[data-dex-reset]').click(),()=>page.waitForFunction(()=>document.querySelector('[data-dex-count]').textContent==='13'));
  await measure('integration-gate-'+repetition,async()=>{const gate=page.locator('[data-dex-stage]');await gate.press('Home');await gate.press('ArrowDown');await gate.press('Enter');},()=>page.waitForFunction(()=>document.querySelector('[data-dex-count]').textContent==='3'));
  await measure('reset-gate-'+repetition,()=>page.locator('[data-dex-reset]').click(),()=>page.waitForFunction(()=>document.querySelector('[data-dex-count]').textContent==='13'));
  await measure('check-evidence-'+repetition,()=>page.getByLabel('Chain and network',{exact:true}).check(),()=>page.waitForFunction(()=>document.querySelector('[data-dex-progress]').textContent.includes('1 / 12')));
  await measure('clear-brief-'+repetition,()=>page.locator('[data-dex-clear]').click(),()=>page.waitForFunction(()=>document.querySelector('[data-dex-progress]').textContent.includes('0 / 12')));
  const summary=page.locator('[data-dex-comparison]>summary');
  await measure('open-comparison-'+repetition,()=>summary.click(),()=>page.waitForFunction(()=>document.querySelector('[data-dex-comparison]').open));
  await measure('close-comparison-'+repetition,()=>summary.click(),()=>page.waitForFunction(()=>!document.querySelector('[data-dex-comparison]').open));
 }
 // Same-document router exits exercise module cleanup; full page reloads would hide retained references.
 const ownedNavigate=async route=>{const toggle=page.getByRole('button',{name:/^(Show|Hide) all Qelly features$/});assert.equal(await toggle.count(),1);if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();await page.locator('#q-feature-navigation a[href="#/'+route+'"]').click();await ready(route);};
 for(let cycle=0;cycle<96;cycle++){
  if(cycle===24)await cdp.send('HeapProfiler.startSampling',{samplingInterval:8192,stackDepth:24,includeObjectsCollectedByMajorGC:false,includeObjectsCollectedByMinorGC:false});
  await ownedNavigate('about-qelly');await ownedNavigate('dex-discovery');
  assert.equal(await page.locator('[data-dex-compare-source]').count(),13);
  browserSignals.push(await page.evaluate(cycle=>{const s=window.__QELLY_DEX_DIAGNOSTIC__,r={cycle,longTasks:s.longTasks.splice(0),eventTiming:s.eventTiming.splice(0)};s.events.length=0;return r;},cycle));
  await cdp.send('HeapProfiler.collectGarbage');await cdp.send('HeapProfiler.collectGarbage');
  const m=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value])),dom=await cdp.send('Memory.getDOMCounters');
  const state=await page.evaluate(()=>({appearance:document.documentElement.dataset.resolvedAppearance,overflow:document.documentElement.scrollWidth>innerWidth+1,renderedDomNodes:document.querySelectorAll('*').length,runtimeObservationCounts:(()=>{const s=window.__QELLY_RUNTIME_PERFORMANCE__?.snapshot?.();return s?{routeSamples:s.routes.length,signalSamples:s.signals.length,longTaskSamples:s.longTasks.length,observedInteractions:s.webVitals.interactionCount}:null;})(),resourceEntries:performance.getEntriesByType('resource').length}));assert.equal(state.appearance,appearance);assert.equal(state.overflow,false);
  memory.push({cycle,warmup:cycle<24,heapUsedBytes:m.JSHeapUsedSize,heapTotalBytes:m.JSHeapTotalSize,documents:dom.documents,nodes:dom.nodes,jsEventListeners:dom.jsEventListeners,...state});
 }
 const sampledProfile=(await cdp.send('HeapProfiler.stopSampling')).profile,allocationSites=[];
 const allocationSource=url=>{try{const u=new URL(url);return u.origin===site?u.pathname:'['+u.protocol.replace(':','')+']';}catch{return url?'[non-url]':'[unknown]';}};
 const walkAllocation=(node,stack=[])=>{const f=node.callFrame||{},frame={functionName:String(f.functionName||'(anonymous)').replace(/[^a-zA-Z0-9._ <>\[\]-]/g,'').slice(0,120),source:allocationSource(f.url||''),line:Number(f.lineNumber)+1},chain=[...stack,frame];if(node.selfSize>0)allocationSites.push({retainedSampledBytes:node.selfSize,frame,stack:chain.slice(-8)});for(const child of node.children||[])walkAllocation(child,chain);};walkAllocation(sampledProfile.head);allocationSites.sort((a,b)=>b.retainedSampledBytes-a.retainedSampledBytes);await writeFile(out+'/retained-allocation-sites.json',JSON.stringify({schema:'qelly.dex.retained-allocation-sites/1.0',sourceSha:source,runnerSha:process.env.GITHUB_SHA,appearance,width,measurementMode:'isolated-once-captured-public-contract',samplingIntervalBytes:8192,stackDepth:24,sampledCycles:[24,95],majorCollectedObjectsIncluded:false,minorCollectedObjectsIncluded:false,totalRetainedSampledBytes:allocationSites.reduce((s,x)=>s+x.retainedSampledBytes,0),allocationSites:allocationSites.slice(0,30),rawHeapSnapshotTaken:false,rawSamplingTreeSaved:false,userValuesSaved:false,causalLeakOwnerEstablished:false,productionAccepted:false},null,2)+'\n');
 await identity();assert.equal(blocked.length,0);assert.equal(errors.length,0);
 const values=interactions.flatMap(x=>x.events.map(e=>e.frameLatencyMs)).sort((a,b)=>a-b),retained=memory.filter(x=>!x.warmup),xs=retained.map(x=>x.cycle),ys=retained.map(x=>x.heapUsedBytes),mean=a=>a.reduce((s,x)=>s+x,0)/a.length,mx=mean(xs),my=mean(ys),slope=xs.reduce((s,x,i)=>s+(x-mx)*(ys[i]-my),0)/xs.reduce((s,x)=>s+(x-mx)**2,0);
 const result={schema:'qelly.dex.interaction-memory-diagnostic/1.0',measurementMode:'isolated-once-captured-public-contract',contractCapture,sourceSha:source,runnerSha:process.env.GITHUB_SHA,rendererSha256,browserVersion:browser.version(),appearance,width,interactionCases:40,interactions,memoryCycles:96,warmupCycles:24,memory,browserSignals,eventToSecondFrame:{samples:values.length,medianMs:values[Math.floor(values.length*.5)],p95Ms:values[Math.min(values.length-1,Math.floor(values.length*.95))],maxMs:values.at(-1)},retainedHeap:{sampleCount:retained.length,firstBytes:ys[0],lastBytes:ys.at(-1),slopeBytesPerCycle:slope,minBytes:Math.min(...ys),maxBytes:Math.max(...ys)},protectedWritesSent:0,blockedRequests:blocked,errors,inpCertified:false,memoryLeakAbsenceCertified:false,causalSpeedupProven:false,wholeDexAccepted:false,productionAccepted:false,boundary:'Isolated frontend test with exact-byte replays of one captured successful public DEX response; this is not repeated production API traffic or field INP. Trusted interactions are measured to the second animation frame. Forced-GC samples measure retained heap across actual same-document route exits, not leak absence or causal optimization. No CPU sampling or fixed sleeps enter interaction timings.'};assert.equal(interactions.length,40);assert.equal(memory.length,96);await writeFile(out+'/dex-interaction-memory.json',JSON.stringify(result,null,2)+'\n');console.log({source,appearance,width,interactionCases:40,memoryCycles:96,p95EventToSecondFrameMs:result.eventToSecondFrame.p95Ms,heapSlopeBytesPerCycle:slope,productionAccepted:false});
 await writeFile(out+'/contract-capture-boundary.json',JSON.stringify({source,contractCapture,scope:'Isolated frontend memory study using unchanged production-rendered source and one captured successful public DEX contract. Subsequent route reads are exact-byte fixture replays, not production network reads.',providerOrSecurityConfigurationChanged:false,productionAccepted:false},null,2)+'\n');assert.equal(contractCapture.networkReads,1);assert.equal(contractCapture.status,200);assert.equal(contractCapture.isolatedReplays,96);
 await writeFile(out+'/receipt.json',JSON.stringify({schema:'qelly.dex.interaction-memory-receipt/1.0',sourceSha:source,runnerSha:process.env.GITHUB_SHA,appearance,width,browserVersion:browser.version(),reportSha256:createHash('sha256').update(await (await import('node:fs/promises')).readFile(out+'/dex-interaction-memory.json')).digest('hex'),interactionCases:40,memoryCycles:96,protectedWritesSent:0,blockedRequests:0,contractCapture,isolatedFrozenPublicContract:true,inpCertified:false,memoryLeakAbsenceCertified:false,causalSpeedupProven:false,productionAccepted:false},null,2)+'\n');
}catch(error){await page?.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify({sourceSha:source,appearance,width,message:String(error),interactionCases:interactions.length,memoryCycles:memory.length,protectedWritesSent:0,blocked,productionAccepted:false},null,2));throw error;}finally{await browser.close();}
