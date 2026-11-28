import{chromium}from'playwright';import assert from'node:assert/strict';import{mkdir,writeFile}from'node:fs/promises';import{startServer}from'./release-a5-evidence-server.mjs';
const out='preview/um-specialist-surface-e2e';await mkdir(out,{recursive:true});
const routes=[
  {hash:'event-calendar',root:'.q-ec-page',surfaces:'.q-ec-hero,.q-ec-hero>aside,.q-ec-boundary,.q-ec-snapshot article,.q-ec-market-calendar,.q-ec-workbench,.q-ec-gates,.q-ec-guide,.q-ec-outcomes,.q-ec-timeline,.q-ec-handoffs,.q-ec-receipt dl div',focus:'[data-ec-provenance]',truth:/No connected calendar feed/},
  {hash:'filing-workspace',root:'.q-fw-page',surfaces:'.q-fw-hero,.q-fw-hero>aside,.q-fw-boundary,.q-fw-snapshot article,.q-fw-workbench,.q-fw-gates,.q-fw-guide,.q-fw-change,.q-fw-protocol,.q-fw-handoffs,.q-fw-receipt dl div',focus:'[data-fw-route="decision-provenance"]',truth:/Original filing corpus unavailable/},
  {hash:'comparison-lab',root:'.q-cl-page',surfaces:'.q-cl-hero,.q-cl-hero>aside,.q-cl-boundary,.q-cl-snapshot article,.q-cl-workbench,.q-cl-gates,.q-cl-contributions,.q-cl-method,.q-cl-protocol,.q-cl-handoffs,.q-cl-criterion,.q-cl-score,.q-cl-receipt dl div',focus:'[data-cl-provenance]',truth:/No connected comparison dataset/}
];
const server=await startServer({port:0,host:'127.0.0.1'}),browser=await chromium.launch({headless:true,executablePath:process.env.QELLY_BROWSER_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}),results=[];let active;
try{
 for(const route of routes)for(const appearance of['dark','light'])for(const width of[1440,390]){
  const context=await browser.newContext({viewport:{width,height:900},colorScheme:appearance,reducedMotion:'reduce',serviceWorkers:'block'});
  await context.addInitScript(a=>localStorage.setItem('qelly.theme-intelligence.v2',JSON.stringify({version:2,appearance:a})),appearance);
  let writes=0;await context.route('**/*',r=>{const m=r.request().method();if(['GET','HEAD','OPTIONS'].includes(m))return r.continue();writes++;return r.abort();});
  await context.route('**/api/v1/preferences/layout',async r=>{const m=r.request().method();if(!['GET','HEAD','OPTIONS'].includes(m)){writes++;return r.abort();}const response=await r.fetch();return r.fulfill({response,json:{...await response.json(),appearance}});});
  await context.route('https://www.tradingview-widget.com/embed-widget/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>External widget geometry only</title><body>External widget geometry only</body>'}));
  const page=active=await context.newPage();await page.goto('http://127.0.0.1:'+server.port+'/#/'+route.hash,{waitUntil:'domcontentloaded'});
  await page.locator(route.root).waitFor();await page.waitForFunction(a=>document.documentElement.dataset.resolvedAppearance===a,appearance);await page.waitForFunction(()=>document.documentElement.dataset.appReady==='true'&&document.documentElement.dataset.brandReady==='true');await page.locator('.qelly-opening').waitFor({state:'hidden'});console.log('QELLY_UM_CONTEXT_READY '+JSON.stringify({route:route.hash,appearance,width}));
  const text=await page.locator(route.root).innerText();assert.match(text,route.truth);assert.doesNotMatch(text,/governed-(filing|comparison)|mission-control-v\d|wave\s+[a-z]+|PR\s*#\d+|\b[0-9a-f]{40}\b/i);
  const surfaces=await page.locator(route.surfaces).evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0).map(n=>{const s=getComputedStyle(n);return{className:String(n.className),border:[s.borderTopWidth,s.borderRightWidth,s.borderBottomWidth,s.borderLeftWidth],radius:s.borderRadius,shadow:s.boxShadow};}));
  assert.ok(surfaces.length>=10,route.hash);for(const s of surfaces){assert.deepEqual(s.border,['0px','0px','0px','0px'],route.hash+' '+s.className);assert.equal(s.radius,'0px',route.hash+' '+s.className);assert.equal(s.shadow,'none',route.hash+' '+s.className);}
  const focus=page.locator(route.focus).first();await focus.focus();const focusState=await focus.evaluate(n=>({outline:parseFloat(getComputedStyle(n).outlineWidth),height:n.getBoundingClientRect().height}));assert.ok(focusState.outline>=2);assert.ok(focusState.height>=44);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false);assert.equal(writes,0);
  const shot=route.hash+'-'+appearance+'-'+width+'.png';await page.screenshot({path:out+'/'+shot,fullPage:true});
  results.push({route:route.hash,appearance,width,surfaces:surfaces.length,focus:focusState,overflow,writes,screenshot:shot});await context.close();active=null;
 }
}catch(error){await active?.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});throw error;}
finally{const status=results.length===12?'passed':'failed';await writeFile(out+'/report.json',JSON.stringify({status,sourceSha:process.env.QELLY_SCREEN_EVIDENCE_SHA,results,routeLogicChanged:false,newProviders:false,numericalLogicChanged:false,productionAccepted:false},null,2)+'\n');await browser.close();await new Promise(r=>server.server.close(r));await new Promise(r=>server.evidenceUpstream.server.close(r));console.log(JSON.stringify({status,cases:results.length}));}
