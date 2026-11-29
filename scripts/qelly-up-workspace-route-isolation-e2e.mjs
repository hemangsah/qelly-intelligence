import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {startServer} from './release-a5-evidence-server.mjs';

const out='preview/up-workspace-route-isolation-e2e';
await mkdir(out,{recursive:true});
const server=await startServer({port:0,host:'127.0.0.1'});
const origin='http://127.0.0.1:'+server.port;
let browser,active;
const results=[];
const specs=[
 {route:'about-qelly',root:'.q-about-v2-page',targets:'.q-about-v2-page h1'},
 {route:'alert-center',root:'.q-ar-page',targets:'.q-ar-hero,.q-ar-snapshot article,.q-ar-workbench,.q-ar-live-row'},
 {route:'notification-center',root:'.q-nt-page',targets:'.q-nt-hero,.q-nt-snapshot article,.q-nt-workbench'},
 {route:'screener-lab',root:'.q-sc-page',targets:'.q-sc-hero,.q-sc-snapshot article,.q-sc-workbench'}
];
const styles=['/assets/routes/portfolio-analytics-v2.css','/assets/routes/workspace-watchlist-v2.css','/assets/routes/import-center-v2.css','/assets/research-workspace-v2.css','/assets/routes/alert-rules-v2.css','/assets/routes/notification-triage-v2.css','/assets/routes/screener-lab-v2.css'];
async function visit(page,spec,appearance){
 await page.evaluate(route=>{location.hash='/'+route;},spec.route);
 await page.locator(spec.root).waitFor();
 await page.locator('.qelly-opening').waitFor({state:'hidden'});
 await page.waitForFunction(a=>document.documentElement.dataset.resolvedAppearance===a,appearance);
 await page.evaluate(()=>document.fonts.ready);
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const snapshot=await page.evaluate(({root,targets})=>{
  const visible=n=>n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0;
  const surfaces=[...document.querySelectorAll(targets)].filter(visible).map(n=>{
   const s=getComputedStyle(n);
   return {display:s.display,radius:s.borderRadius,shadow:s.boxShadow,font:s.fontSize,color:s.color,background:s.backgroundColor};
  });
  return {overflow:document.documentElement.scrollWidth>innerWidth+1,rootCount:document.querySelectorAll(root).length,surfaces};
 },spec);
 assert.equal(snapshot.overflow,false,spec.route);
 assert.equal(snapshot.rootCount,1,spec.route);
 assert.ok(snapshot.surfaces.length>0,spec.route);
 if(spec.route!=='about-qelly')for(const s of snapshot.surfaces){assert.equal(s.radius,'0px',JSON.stringify(s));assert.equal(s.shadow,'none',JSON.stringify(s));}
 return snapshot;
}
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.QELLY_BROWSER_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 for(const appearance of ['dark','light'])for(const width of [1440,768,390,320]){
  const context=await browser.newContext({viewport:{width,height:900},colorScheme:appearance,reducedMotion:'reduce',serviceWorkers:'block'});
  await context.addInitScript(a=>localStorage.setItem('qelly.theme-intelligence.v2',JSON.stringify({version:2,appearance:a})),appearance);
  const blocked=[];
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(!['GET','HEAD','OPTIONS'].includes(req.method())){blocked.push(req.method+' '+url.pathname);return route.abort();}
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/api/v1/preferences/layout'){const response=await route.fetch();return route.fulfill({response,json:{...await response.json(),appearance}});}
   return route.continue();
  });
  const page=active=await context.newPage();
  try{
   await page.goto(origin+'/#/about-qelly',{waitUntil:'domcontentloaded'});
   const before={};
   for(const spec of specs)before[spec.route]=await visit(page,spec,appearance);
   // Retain every private/public workspace stylesheet simultaneously; no private data is loaded.
   for(const path of styles)await page.addStyleTag({url:origin+path});
   await page.evaluate(()=>{document.documentElement.dataset.qellyResearch='v2';});
   const after={};
   for(const spec of [...specs].reverse()){
    after[spec.route]=await visit(page,spec,appearance);
    assert.deepEqual(after[spec.route],before[spec.route],'Style isolation changed '+spec.route+' '+appearance+' '+width);
   }
   assert.equal(blocked.length,0,JSON.stringify(blocked));
   await page.screenshot({path:out+'/isolation-'+appearance+'-'+width+'.png',fullPage:true});
   results.push({appearance,width,before,after,protectedWrites:0,preloadedStyles:styles.length,publicRoutes:specs.length});
  }finally{await context.close();active=null;}
 }
}finally{
 await browser?.close();
 await new Promise(resolve=>server.server.close(resolve));
 await server.evidenceUpstream?.server?.close?.();
 await writeFile(out+'/report.json',JSON.stringify({status:results.length===8?'passed':'failed',sourceSha:process.env.QELLY_SCREEN_EVIDENCE_SHA||process.env.GITHUB_SHA,results,privateAuthenticatedStatesTested:false,productionAccepted:false},null,2));
}
assert.equal(results.length,8);
