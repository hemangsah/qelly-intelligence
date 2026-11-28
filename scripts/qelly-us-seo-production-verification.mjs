import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {startServer} from './release-a5-evidence-server.mjs';

const out='preview/us-seo-production-verification';await mkdir(out,{recursive:true});
const base='https://terminal.qellyintelligence.com';
const fetchText=async path=>{const r=await fetch(base+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});assert.equal(r.status,200,path);return r.text();};

const html=await fetchText('/');
assert.match(html,/<title>Qelly Intelligence · Verifiable Market Intelligence<\/title>/);
assert.match(html,/<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">/);
assert.match(html,/<link rel="canonical" href="https:\/\/terminal\.qellyintelligence\.com\/">/);
assert.match(html,/<meta property="og:title" content="Qelly Intelligence · Verifiable Market Intelligence">/);
assert.match(html,/<meta property="og:url" content="https:\/\/terminal\.qellyintelligence\.com\/">/);
assert.match(html,/<meta property="og:image" content="https:\/\/terminal\.qellyintelligence\.com\/social\/qelly-social-preview\.png">/);
assert.match(html,/<meta name="twitter:card" content="summary_large_image">/);
assert.match(html,/<meta name="twitter:image" content="https:\/\/terminal\.qellyintelligence\.com\/social\/qelly-social-preview\.png">/);
assert.equal((html.match(/data-qelly-public-schema="true"/g)||[]).length,1);
assert.match(html,/"@type":"WebSite"/);assert.match(html,/"@type":"SoftwareApplication"/);
assert.doesNotMatch(html,/stale\.example|noindex,nofollow/);

const robots=await fetchText('/robots.txt');
assert.match(robots,/Sitemap: https:\/\/terminal\.qellyintelligence\.com\/sitemap\.xml/);
for(const path of ['/api/','/auth/','/account/','/saved-calculations/','/secure-import/','/quarantine-review/','/delivery-operations/'])assert.match(robots,new RegExp('Disallow: '+path.replaceAll('/','\\/')));

const sitemap=await fetchText('/sitemap.xml');
const locations=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);assert.equal(locations.length,49);assert.equal(new Set(locations).size,49);
for(const location of locations){const u=new URL(location);assert.equal(u.origin,base);assert.equal(u.search,'');assert.equal(u.hash,'');assert.doesNotMatch(u.pathname,/\/(?:api|auth(?:-[a-z-]+)?|account(?:-[a-z-]+)?|saved-calculations?|secure-import|quarantine-review|delivery-operations)(?:\/|$)/i);}
assert.equal(locations.filter(x=>x.startsWith(base+'/calculators/')).length,37);
assert.equal(locations.filter(x=>x.startsWith(base+'/research/assets/')).length,6);

const manifestResponse=await fetch(base+'/manifest.webmanifest',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});assert.equal(manifestResponse.status,200);const manifest=await manifestResponse.json();
assert.equal(manifest.name,'Qelly Intelligence');assert.equal(manifest.short_name,'Qelly');assert.equal(manifest.background_color,'#171116');assert.equal(manifest.theme_color,'#6F1838');assert.equal(manifest.icons.length,3);
for(const icon of manifest.icons){const response=await fetch(new URL(icon.src,base+'/manifest.webmanifest'),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});assert.equal(response.status,200,icon.src);const b=Buffer.from(await response.arrayBuffer());assert.ok(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),icon.src);}

const socialResponse=await fetch(base+'/social/qelly-social-preview.png',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});assert.equal(socialResponse.status,200);const social=Buffer.from(await socialResponse.arrayBuffer());assert.ok(social.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));assert.equal(social.readUInt32BE(16),1200);assert.equal(social.readUInt32BE(20),630);

const server=await startServer({port:0,host:'127.0.0.1'}),browser=await chromium.launch({headless:true,executablePath:process.env.QELLY_BROWSER_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']}),about=[];let active;
try{
 for(const appearance of ['dark','light'])for(const width of [1440,390]){
  const context=await browser.newContext({viewport:{width,height:900},colorScheme:appearance,reducedMotion:'reduce',serviceWorkers:'block'});
  await context.addInitScript(a=>localStorage.setItem('qelly.theme-intelligence.v2',JSON.stringify({version:2,appearance:a})),appearance);
  let protectedWrites=0,fixturePreferenceWrites=0;
  await context.route('**/*',async route=>{const req=route.request(),method=req.method(),url=new URL(req.url());if(url.origin==='http://127.0.0.1:'+server.port&&url.pathname==='/api/v1/preferences/layout'&&method==='PUT'){fixturePreferenceWrites++;return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({appearance})});}if(!['GET','HEAD','OPTIONS'].includes(method)){protectedWrites++;return route.abort();}return route.continue();});
  await context.route('**/api/v1/preferences/layout',async route=>{const method=route.request().method();if(method==='PUT'){fixturePreferenceWrites++;return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({appearance})});}const response=await route.fetch();return route.fulfill({response,json:{...await response.json(),appearance}});});
  const page=active=await context.newPage();await page.goto('http://127.0.0.1:'+server.port+'/#/about-qelly',{waitUntil:'domcontentloaded'});await page.locator('.q-about-v2-page').waitFor();await page.waitForFunction(a=>document.documentElement.dataset.resolvedAppearance===a,appearance);await page.waitForFunction(()=>document.documentElement.dataset.appReady==='true'&&document.documentElement.dataset.brandReady==='true');await page.locator('.qelly-opening').waitFor({state:'hidden'});
  assert.equal(await page.getByRole('heading',{name:'About Qelly',exact:true}).count(),1);
  const text=await page.locator('.q-about-v2-page').innerText();assert.match(text,/From market signal to an explainable human decision\./);assert.match(text,/Read-only/);assert.match(text,/no trading or custody/i);assert.match(text,/No invented fallback market values\./);assert.doesNotMatch(text,/governed-.*-v\d|mission-control-v\d|wave\s+[a-z]+|PR\s*#\d+|\b[0-9a-f]{40}\b/i);
  const targets=await page.locator('[data-route-target]').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.getAttribute('data-route-target')).filter(Boolean))]);for(const required of ['feature-universe','news-research','market','research-workspace','asset-intelligence','decision-provenance','qelly-verify'])assert.ok(targets.includes(required),required);
  const verify=page.locator('[data-route-target="qelly-verify"]').first();await verify.focus();const focus=await verify.evaluate(n=>({outline:parseFloat(getComputedStyle(n).outlineWidth),height:n.getBoundingClientRect().height}));assert.ok(focus.outline>=2&&focus.height>=44);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.equal(protectedWrites,0);
  const shot='about-'+appearance+'-'+width+'.png';await page.screenshot({path:out+'/'+shot,fullPage:true});about.push({appearance,width,targets,focus,protectedWrites,fixturePreferenceWrites,screenshot:shot});await context.close();active=null;
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r));await new Promise(r=>server.evidenceUpstream.server.close(r));}
const report={status:about.length===4?'passed':'failed',production:"2f43f258e425dc18135332429f3f5bcff3af6bf2",liveBase:base,canonical:true,openGraph:true,twitter:true,structuredData:true,sitemapUrls:locations.length,calculatorUrls:37,assetResearchUrls:6,manifestIcons:manifest.icons.length,socialPreview:{width:1200,height:630},about,productionAccepted:false};
await writeFile(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log('QELLY_US_SEO_PRODUCTION '+JSON.stringify(report));
