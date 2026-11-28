import{chromium}from'playwright';import assert from'node:assert/strict';import{mkdir,writeFile}from'node:fs/promises';import{startServer}from'./release-a5-evidence-server.mjs';import{buildDecisionIntelligence}from'../functions/api/v1/decision-proven-graph.js';import{decisionAssetCapabilities}from'../functions/_lib/decision-asset-capabilities.js';
const FIXTURE_INTERVAL_MS=Object.freeze({'1m':60_000,'3m':180_000,'5m':300_000,'15m':900_000,'30m':1_800_000,'1h':3_600_000,'2h':7_200_000,'4h':14_400_000,'8h':28_800_000,'12h':43_200_000,'1d':86_400_000});
const FIXTURE_ASSETS=Object.freeze(['BTC','ETH','SOL','HYPE','XRP','DOGE']);
const FIXTURE_BASE=Object.freeze({BTC:84_000,ETH:3_100,SOL:145,HYPE:42,XRP:2.6,DOGE:.22});
const fixtureNow=Date.now()-1_000;
const fixtureReferenceDate=new Date(fixtureNow).toISOString().slice(0,10);
const fixtureCandlesFor=(asset='BTC',interval='15m',endTime=fixtureNow,points=500)=>{
  const symbol=FIXTURE_ASSETS.includes(String(asset).toUpperCase())?String(asset).toUpperCase():'BTC';
  const step=FIXTURE_INTERVAL_MS[interval]||FIXTURE_INTERVAL_MS['15m'];
  const count=Math.max(180,Math.min(500,Number(points)||500));
  const base=FIXTURE_BASE[symbol]||100;
  return Array.from({length:count},(_,index)=>{
    const drift=(index-count*.55)*.0007;
    const wave=Math.sin(index/7)*.012+Math.sin(index/19)*.008;
    const close=base*(1+drift+wave);
    const open=close*(1-Math.sin(index/5)*.0018);
    const high=Math.max(open,close)*(1.0045+Math.abs(Math.sin(index/11))*.002);
    const low=Math.min(open,close)*(1-.0045-Math.abs(Math.cos(index/13))*.002);
    return {t:Number(endTime)-(count-1-index)*step,o:String(open),h:String(high),l:String(low),c:String(close),v:String(800+index*3),n:40+index};
  });
};
const fixtureProviderFetch=async(url,options={})=>{
  let target;
  try{target=new URL(String(url));}catch{return new Response(JSON.stringify({}),{status:400,headers:{'content-type':'application/json'}});}
  if(target.protocol==='https:'&&target.hostname==='www.ecb.europa.eu'&&target.pathname==='/stats/eurofxref/eurofxref-daily.xml')return new Response('<Cube time="'+fixtureReferenceDate+'"><Cube currency="USD" rate="1.1"/><Cube currency="INR" rate="90"/><Cube currency="GBP" rate="0.85"/><Cube currency="JPY" rate="160"/><Cube currency="CHF" rate="0.95"/></Cube>',{status:200,headers:{'content-type':'application/xml'}});
  if(target.protocol==='https:'&&target.hostname==='api.hyperliquid.xyz'){
    let body={};
    try{body=JSON.parse(options?.body||'{}');}catch{}
    if(body.type==='candleSnapshot'){
      const req=body.req||{},interval=String(req.interval||'15m'),endTime=Number(req.endTime)||fixtureNow,step=FIXTURE_INTERVAL_MS[interval]||FIXTURE_INTERVAL_MS['15m'];
      const requested=Math.ceil(Math.max(step,(endTime-(Number(req.startTime)||endTime-step*500)))/step);
      return new Response(JSON.stringify(fixtureCandlesFor(req.coin,interval,endTime,requested)),{status:200,headers:{'content-type':'application/json'}});
    }
    if(body.type==='metaAndAssetCtxs'){
      const universe=FIXTURE_ASSETS.map(name=>({name}));
      const contexts=FIXTURE_ASSETS.map((name,index)=>{
        const mark=FIXTURE_BASE[name]*(1+index*.001);
        return {funding:String(.00005+index*.00001),openInterest:String(900+index*120),markPx:String(mark),oraclePx:String(mark*.9995),dayNtlVlm:String(80_000_000+index*7_500_000),premium:String(.0001+index*.00002),prevDayPx:String(mark*.992)};
      });
      return new Response(JSON.stringify([{universe},contexts]),{status:200,headers:{'content-type':'application/json'}});
    }
    if(body.type==='l2Book'){
      const base=FIXTURE_BASE[String(body.coin||'BTC').toUpperCase()]||100;
      const bids=Array.from({length:20},(_,i)=>({px:String(base*(1-.0003*(i+1))),sz:String(3+i*.2),n:8+i}));
      const asks=Array.from({length:20},(_,i)=>({px:String(base*(1+.0003*(i+1))),sz:String(2.8+i*.18),n:7+i}));
      return new Response(JSON.stringify({time:fixtureNow,levels:[bids,asks]}),{status:200,headers:{'content-type':'application/json'}});
    }
    if(body.type==='fundingHistory'){
      const start=Number(body.startTime)||fixtureNow-72*3_600_000,end=Number(body.endTime)||fixtureNow;
      const rows=Array.from({length:12},(_,i)=>({time:start+(end-start)*(i+1)/12,fundingRate:.00004+i*.000002,premium:.00008+i*.000003}));
      return new Response(JSON.stringify(rows),{status:200,headers:{'content-type':'application/json'}});
    }
    return new Response(JSON.stringify({}),{status:200,headers:{'content-type':'application/json'}});
  }
  if(target.protocol==='https:'&&target.hostname==='api.gdeltproject.org')return new Response(JSON.stringify({articles:[]}),{status:200,headers:{'content-type':'application/json'}});
  return new Response(JSON.stringify({}),{status:200,headers:{'content-type':'application/json'}});
};
const fixtureDecisionPayload=async(requestUrl)=>{
  const asset=String(requestUrl.searchParams.get('asset')||'BTC').toUpperCase();
  const interval=requestUrl.searchParams.get('interval')||'15m';
  const horizon=requestUrl.searchParams.get('horizon')||'4h';
  const requestedRr=requestUrl.searchParams.get('rr')||'auto';
  const customRr=requestUrl.searchParams.get('customRr');
  const nextBars=requestUrl.searchParams.get('nextBars');
  const selection=requestUrl.searchParams.has('selectionStart')||requestUrl.searchParams.has('selectionEnd')
    ?{start:Number(requestUrl.searchParams.get('selectionStart')),end:Number(requestUrl.searchParams.get('selectionEnd'))}
    :null;
  return buildDecisionIntelligence({__fetch:fixtureProviderFetch},{asset,interval,horizon,requestedRr,customRr,nextBars,selection,now:fixtureNow});
};


const out='preview/decision-answer-order-e2e';await mkdir(out,{recursive:true});const server=await startServer({port:0,host:'127.0.0.1'}),browser=await chromium.launch({headless:true,executablePath:process.env.QELLY_BROWSER_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}),results=[];let active;
try{for(const appearance of['dark','light'])for(const width of[1440,1280,768,390,320]){const context=await browser.newContext({viewport:{width,height:800},colorScheme:appearance,reducedMotion:'reduce',serviceWorkers:'block'});await context.addInitScript(a=>{localStorage.setItem('qelly.theme-intelligence.v2',JSON.stringify({version:2,appearance:a}));localStorage.removeItem('qelly.decision.ui-mode.v1');},appearance);let writes=0,latest;
await context.route('**/*',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.request().method())){writes++;return r.abort();}return r.continue();});await context.route('**/api/v1/decision-assets*',r=>r.fulfill({json:decisionAssetCapabilities()}));await context.route('**/api/v1/decision-proven-graph?*',async r=>{latest=await fixtureDecisionPayload(new URL(r.request().url()));return r.fulfill({json:latest});});
await context.route('**/api/v1/preferences/layout',async r=>{const response=await r.fetch();await r.fulfill({response,json:{...await response.json(),appearance}});});
const page=active=await context.newPage();await page.goto(`http://127.0.0.1:${server.port}/#/decision-provenance`,{waitUntil:'domcontentloaded'});await page.locator('.q-dpg-stage').waitFor();await page.waitForFunction(()=>document.documentElement.dataset.appReady==='true'&&document.documentElement.dataset.brandReady==='true');await page.locator('.qelly-opening').waitFor({state:'hidden'});await page.waitForFunction(a=>document.documentElement.dataset.resolvedAppearance===a,appearance);await page.locator('[data-dpg-ui-mode="simple"]').click();const states=[];
for(const mode of['simple','advanced','research']){await page.locator(`[data-dpg-ui-mode="${mode}"]`).click();await page.waitForFunction(m=>document.querySelector('.q-dpg-page')?.dataset.dpgDepth===m,mode);const snapshot=await page.locator('.q-dpg-page').evaluate(root=>{const chart=root.querySelector('.q-dpg-stage'),setup=root.querySelector('.q-dpg-cf-setup');return{depth:root.dataset.dpgDepth,overflow:document.documentElement.scrollWidth>innerWidth+1,chartTop:chart.getBoundingClientRect().top+scrollY,chartBeforeSetup:Boolean(chart.compareDocumentPosition(setup)&Node.DOCUMENT_POSITION_FOLLOWING),surfaces:[...root.querySelectorAll('section,article,aside,header,footer,details,summary,fieldset,button,input,select')].filter(e=>e.getBoundingClientRect().height&&e.getBoundingClientRect().width).map(e=>{const s=getComputedStyle(e);return{class:e.className,borders:['Top','Right','Bottom','Left'].map(k=>s['border'+k+'Width']),radius:s.borderRadius,shadow:s.boxShadow};})};});assert.equal(snapshot.overflow,false);assert.equal(snapshot.chartBeforeSetup,true);assert.ok(snapshot.surfaces.length>20);for(const s of snapshot.surfaces){assert.deepEqual(s.borders,['0px','0px','0px','0px'],s.class);assert.equal(s.radius,'0px',s.class);assert.equal(s.shadow,'none',s.class);}assert.equal(await page.locator('.q-dpg-view h2').first().innerText(),latest.qellyView.action);const collapsedActionHeight=await page.locator('.q-dpg-hero__actions').evaluate(n=>n.getBoundingClientRect().height),actionDisclosure=page.locator('.q-dpg-secondary-actions>summary');if(mode==='simple'){await actionDisclosure.press('Enter');assert.equal(await page.locator('.q-dpg-secondary-actions').getAttribute('open'),'');}if(width>=1041){const compact=await page.locator('.q-dpg-hero__actions').evaluate(node=>({height:node.getBoundingClientRect().height,buttons:[...node.querySelectorAll('button')].map(e=>({x:e.getBoundingClientRect().left,y:e.getBoundingClientRect().top,height:e.getBoundingClientRect().height,font:parseFloat(getComputedStyle(e).fontSize)}))}));assert.equal(compact.buttons.length,8);assert.ok(collapsedActionHeight<=240,'Desktop actions must not consume eight vertical rows: '+compact.height);assert.ok(Math.abs(compact.buttons[0].y-compact.buttons[1].y)<1&&compact.buttons[1].x>compact.buttons[0].x);for(const action of compact.buttons)assert.ok(action.height>=44&&action.font>=14);snapshot.desktopCompactActions=compact;}if(width<=480){const actions=await page.locator('.q-dpg-hero__actions').evaluate(node=>({height:node.getBoundingClientRect().height,buttons:[...node.querySelectorAll('button')].map(e=>({x:e.getBoundingClientRect().left,y:e.getBoundingClientRect().top,height:e.getBoundingClientRect().height,font:parseFloat(getComputedStyle(e).fontSize)}))}));assert.equal(actions.buttons.length,8);assert.ok(collapsedActionHeight<=280,'Mobile hero action stack must remain compact');assert.ok(Math.abs(actions.buttons[0].y-actions.buttons[1].y)<1&&actions.buttons[1].x>actions.buttons[0].x,'Two accessible mobile action columns');for(const b of actions.buttons)assert.ok(b.height>=44&&b.font>=14);snapshot.mobileHeroActions=actions;}if(mode==='simple'){await actionDisclosure.press('Enter');assert.equal(await page.locator('.q-dpg-secondary-actions').getAttribute('open'),null);}if(mode==='simple'){
const answerOrder=await page.locator('.q-dpg-page').evaluate(root=>{const answer=root.querySelector('.q-dpg-view'),controls=root.querySelector('.q-dpg-controls--decision'),help=root.querySelector('.q-dpg-education'),heading=answer.querySelector('h2'),confidence=answer.querySelector('.q-dpg-confidence');return{answerBeforeControls:Boolean(answer.compareDocumentPosition(controls)&Node.DOCUMENT_POSITION_FOLLOWING),answerBeforeHelp:Boolean(answer.compareDocumentPosition(help)&Node.DOCUMENT_POSITION_FOLLOWING),headingBottom:heading.getBoundingClientRect().bottom+scrollY,confidenceBottom:confidence.getBoundingClientRect().bottom+scrollY,viewportHeight:innerHeight,controlsCount:root.querySelectorAll('.q-dpg-controls--decision').length,helpCount:root.querySelectorAll('.q-dpg-education').length};});
assert.equal(answerOrder.answerBeforeControls,true);assert.equal(answerOrder.answerBeforeHelp,true);assert.equal(answerOrder.controlsCount,1);assert.equal(answerOrder.helpCount,1);
if(width>=1280){assert.ok(answerOrder.headingBottom<=answerOrder.viewportHeight,'Primary answer should be visible without scrolling: '+answerOrder.headingBottom);assert.ok(answerOrder.confidenceBottom<=answerOrder.viewportHeight,'Evidence confidence should be visible without scrolling: '+answerOrder.confidenceBottom);}
const help=page.locator('.q-dpg-education');await help.locator('summary').press('Enter');assert.equal(await help.getAttribute('open'),'');assert.equal(await help.locator('.q-dpg-help').count(),7);await help.locator('summary').press('Enter');assert.equal(await help.getAttribute('open'),null);
const horizon=page.locator('[data-dpg-horizon]');assert.equal(await horizon.count(),1);
await Promise.all([page.waitForResponse(r=>r.url().includes('/api/v1/decision-proven-graph?')&&new URL(r.url()).searchParams.get('horizon')==='1h'),horizon.selectOption('1h')]);
await page.waitForFunction(()=>!document.querySelector('[data-qelly-startup-feedback="true"]'));
assert.equal(await page.locator('[data-dpg-horizon]').inputValue(),'1h');assert.equal(await page.locator('.q-dpg-view h2').first().innerText(),latest.qellyView.action);
await Promise.all([page.waitForResponse(r=>r.url().includes('/api/v1/decision-proven-graph?')&&new URL(r.url()).searchParams.get('horizon')==='4h'),page.locator('[data-dpg-horizon]').selectOption('4h')]);
await page.waitForFunction(()=>!document.querySelector('[data-qelly-startup-feedback="true"]'));
assert.equal(await page.locator('[data-dpg-horizon]').inputValue(),'4h');
await page.setViewportSize({width,height:420});
await page.evaluate(()=>{const root=document.querySelector('.q-ai-root');globalThis.__qellyDecisionClearanceTrace=[];const snap=(kind,detail=null)=>{const dock=document.querySelector('[data-q-ai-launcher]'),view=document.querySelector('.q-dpg-view'),chart=document.querySelector('.q-dpg-stage');if(!root||!dock||!view)return;const d=dock.getBoundingClientRect(),v=view.getBoundingClientRect(),c=chart?.getBoundingClientRect(),style=getComputedStyle(dock);globalThis.__qellyDecisionClearanceTrace.push({kind,detail,state:root.dataset.clearance||null,scrollY,innerWidth,innerHeight,dock:{top:d.top,bottom:d.bottom,left:d.left,right:d.right,width:d.width,height:d.height,opacity:Number(style.opacity),pointerEvents:style.pointerEvents,tabIndex:dock.tabIndex,ariaHidden:dock.getAttribute('aria-hidden')},view:{top:v.top,bottom:v.bottom,left:v.left,right:v.right,width:v.width,height:v.height},chart:c?{top:c.top,bottom:c.bottom,left:c.left,right:c.right,width:c.width,height:c.height}:null,t:performance.now()});};snap('before-scroll');const observer=new MutationObserver(()=>snap('clearance-attribute'));observer.observe(root,{attributes:true,attributeFilter:['data-clearance']});window.addEventListener('qelly:chat-clearance',event=>snap('route-clearance',event.detail?.state||null),{capture:true});});
await page.locator('.q-dpg-view').evaluate(node=>{const dock=document.querySelector('[data-q-ai-launcher]'),s=getComputedStyle(dock),bottom=parseFloat(s.bottom)||0,rect=dock.getBoundingClientRect(),target=innerHeight-bottom-rect.height+12;window.scrollTo(0,node.getBoundingClientRect().top+scrollY-target);});
try{await page.waitForFunction(()=>document.querySelector('.q-ai-root')?.dataset.clearance==='content');}catch(error){const diagnostic=await page.evaluate(()=>({state:document.querySelector('.q-ai-root')?.dataset.clearance||null,trace:(globalThis.__qellyDecisionClearanceTrace||[]).slice(-80),htmlState:{scrollY,innerWidth,innerHeight,resolvedAppearance:document.documentElement.dataset.resolvedAppearance}}));console.error('QELLY_DECISION_CLEARANCE_STRESS_FAILURE '+JSON.stringify({appearance,width,diagnostic}));throw error;}console.log('QELLY_DECISION_CLEARANCE_STRESS_CONTEXT '+JSON.stringify({appearance,width,state:await page.locator('.q-ai-root').getAttribute('data-clearance'),traceTail:await page.evaluate(()=>globalThis.__qellyDecisionClearanceTrace?.slice(-8)||[])}));
const answerClearance=await page.evaluate(()=>{const dock=document.querySelector('[data-q-ai-launcher]'),view=document.querySelector('.q-dpg-view'),d=dock.getBoundingClientRect(),v=view.getBoundingClientRect(),s=getComputedStyle(dock),bottom=parseFloat(s.bottom)||0,top=innerHeight-bottom-d.height,x=Math.max(v.left,(innerWidth-d.width)/2)+Math.min(v.width,d.width)/2,y=Math.max(v.top,top)+12;return{overlap:v.left<(innerWidth+d.width)/2&&v.right>(innerWidth-d.width)/2&&v.top<innerHeight-bottom&&v.bottom>top,receivesHit:view.contains(document.elementFromPoint(x,y)),opacity:Number(s.opacity),pointerEvents:s.pointerEvents,tabIndex:dock.tabIndex,ariaHidden:dock.getAttribute('aria-hidden')};});
assert.equal(answerClearance.overlap,true);assert.equal(answerClearance.receivesHit,true);assert.equal(answerClearance.opacity,0);assert.equal(answerClearance.pointerEvents,'none');assert.equal(answerClearance.tabIndex,-1);assert.equal(answerClearance.ariaHidden,'true');
await page.keyboard.press('Control+/');await page.waitForFunction(()=>document.activeElement?.matches('[data-q-ai-form] textarea'));await page.keyboard.press('Escape');
await page.setViewportSize({width,height:800});await page.evaluate(()=>window.scrollTo(0,0));
snapshot.answerOrder={...answerOrder,termsKeyboardPreserved:true,horizonReloadPreserved:true,answerClearance,keyboardChatAvailable:true};
}if(mode==='simple')assert.ok(snapshot.chartTop<(width<620?4000:2500),'Retail chart density: '+snapshot.chartTop);await page.locator(`[data-dpg-ui-mode="${mode}"]`).focus();const focus=await page.evaluate(()=>({outline:parseFloat(getComputedStyle(document.activeElement).outlineWidth),height:document.activeElement.getBoundingClientRect().height}));assert.ok(focus.outline>=2&&focus.height>=44);states.push({mode,...snapshot,focus});await page.screenshot({path:`${out}/${appearance}-${width}-${mode}.png`});}
assert.equal(writes,0);results.push({appearance,resolvedAppearance:appearance,width,states,modelActionPreserved:true,nonReadRequests:writes});await context.close();}}
catch(error){await active?.screenshot({path:out+'/failure.png'}).catch(()=>{});throw error;}finally{await browser.close();await new Promise(r=>server.server.close(r));await new Promise(r=>server.evidenceUpstream.server.close(r));await writeFile(out+'/report.json',JSON.stringify({status:results.length===10?'passed':'failed',sourceSha:process.env.QELLY_SCREEN_EVIDENCE_SHA,results,boundary:'Existing controlled Decision engine fixture; UI only. Existing complete range/selection/keyboard/failure suites remain required.'},null,2));}
