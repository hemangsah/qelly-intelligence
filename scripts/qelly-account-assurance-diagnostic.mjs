import {assuranceBindings} from './qelly-account-assurance-bindings.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {startServer} from './release-a5-evidence-server.mjs';
const out='preview/account-assurance-diagnostic',source=process.env.QELLY_SCREEN_EVIDENCE_SHA;
assert.match(source,/^[a-f0-9]{40}$/);await mkdir(out,{recursive:true});
const routes=[['security-setup','renderSecuritySetup','Authenticator MFA is unavailable'],['passkey-center','renderPasskeyCenter','Passkeys are unavailable'],['account-recovery','renderAccountRecovery','Supported recovery path']];
const expected=process.env.QELLY_ASSURANCE_EXPECT;assert.ok(['baseline','candidate'].includes(expected));const bindings=[];for(const binding of assuranceBindings[expected]){const path=binding.path,bytes=await readFile('apps/web/public/'+path);assert.deepEqual(bytes,await readFile('dist/frontend/'+path));assert.equal(createHash('sha256').update(bytes).digest('hex'),binding.sha256);bindings.push(binding);}
const server=await startServer({port:0,host:'127.0.0.1'}),browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}),results=[];let active;
try{
 for(const appearance of ['dark','light'])for(const width of [1440,768,390,320]){
  const context=await browser.newContext({viewport:{width,height:900},colorScheme:appearance,reducedMotion:'reduce',serviceWorkers:'block'});let writes=0;
  await context.addInitScript(a=>localStorage.setItem('qelly.theme-intelligence.v2',JSON.stringify({version:2,appearance:a})),appearance);
  await context.route('**/*',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.request().method())){writes++;return r.abort();}return r.continue();});
  await context.route('**/api/v1/preferences/layout',async r=>{const response=await r.fetch();await r.fulfill({response,json:{...await response.json(),appearance}});});
  const page=active=await context.newPage();page.setDefaultTimeout(30000);
  await page.goto(`http://127.0.0.1:${server.port}/#/about-qelly`,{waitUntil:'domcontentloaded'});await page.locator('.q-about-v2-page').waitFor();await page.waitForLoadState('load');
  await page.waitForFunction(a=>document.documentElement.dataset.appReady==='true'&&document.documentElement.dataset.brandReady==='true'&&document.documentElement.dataset.resolvedAppearance===a,appearance);await page.locator('.qelly-opening').waitFor({state:'hidden'});
  for(const [route,exportName,heading] of routes){
   await page.evaluate(async ({route,exportName})=>{
    const main=document.querySelector('#main');history.replaceState(null,'','#/'+route);Object.assign(main.dataset,{v53Route:route,productionRoute:route,worldclassRoute:route,pageKind:'access',v53Family:'theme-security'});window.__assuranceNavigation=[];
    const mod=await import('/assets/routes/'+route+'.mjs');await mod[exportName](main,{pageHead:(eyebrow,title,description)=>`<header class="q-page-head"><div><p class="q-eyebrow">${eyebrow}</p><h1>${title}</h1><p>${description}</p></div></header>`,navigate:r=>window.__assuranceNavigation.push(r)});
   },{route,exportName});await page.getByRole('heading',{name:heading,exact:true}).waitFor();await page.evaluate(()=>document.fonts.ready);
   const measurement=await page.evaluate(()=>{
    const root=document.querySelector('#main > .q-page'),visible=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return r.width>0&&r.height>0&&s.visibility==='visible'&&s.display!=='none';};
    const texts=[...root.querySelectorAll('p,li,small,strong,span,button,a')].filter(e=>visible(e)&&e.textContent.trim()&&![...e.children].some(c=>c.textContent.trim())).map(e=>({tag:e.tagName,className:e.className,text:e.textContent.trim(),font:Number.parseFloat(getComputedStyle(e).fontSize)}));
    const fontRules=[];const elements=[...root.querySelectorAll('p,li,small,strong,span,button,a')].filter(visible);const visit=(list,asset)=>{for(const rule of list){if(rule.selectorText&&rule.style.getPropertyValue('font-size')){let matches=false;try{matches=elements.some(e=>e.matches(rule.selectorText));}catch{}if(matches)fontRules.push({asset,selector:rule.selectorText,size:rule.style.getPropertyValue('font-size'),priority:rule.style.getPropertyPriority('font-size')});}else if(rule.cssRules){if(rule.constructor.name==='CSSMediaRule'&&!matchMedia(rule.conditionText).matches)continue;visit(rule.cssRules,asset);}}};for(const sheet of document.styleSheets)try{visit(sheet.cssRules,new URL(sheet.href,location.href).pathname);}catch{}
    const surfaces=[...root.querySelectorAll('section,.q-empty-state,.q-boundary-empty')].filter(visible).map(e=>{const s=getComputedStyle(e);return{className:e.className,borders:[s.borderTopWidth,s.borderRightWidth,s.borderBottomWidth,s.borderLeftWidth],shadow:s.boxShadow};});
    const buttons=[...root.querySelectorAll('button')].map(e=>({text:e.textContent.trim(),height:e.getBoundingClientRect().height,disabled:e.disabled}));
    return{heading:root.querySelector('h1').textContent,texts,fontRules,surfaces,buttons,overflow:document.documentElement.scrollWidth>innerWidth+1,capabilityState:root.dataset.capabilityState||null};
   });
   assert.equal(measurement.overflow,false);if(expected==='candidate'){assert.ok(measurement.texts.every(t=>Number.isFinite(t.font)&&t.font>=14),JSON.stringify(measurement.texts.filter(t=>t.font<14)));assert.ok(measurement.texts.every(t=>!/Cloudflare|Supabase|canonical|local-runtime|previous interface|server ceremony|production API|endpoint/i.test(t.text)));}assert.ok(measurement.texts.length>=5);assert.ok(measurement.surfaces.length>=2);assert.equal(measurement.buttons.length,route==='passkey-center'?2:0);
   for(const surface of measurement.surfaces){assert.deepEqual(surface.borders,['0px','0px','0px','0px']);assert.equal(surface.shadow,'none');}
   for(const button of measurement.buttons)assert.ok(button.height>=44);
   const navigation=[];if(route==='passkey-center'){for(const [selector,target] of [['[data-account]','account-session'],['[data-market]','market']]){await page.locator(selector).press('Enter');navigation.push(target);}assert.deepEqual(await page.evaluate(()=>window.__assuranceNavigation),navigation);}
   const image=`${route}-${appearance}-${width}.png`;await page.screenshot({path:out+'/'+image,fullPage:true});const bytes=await readFile(out+'/'+image);results.push({route,appearance,width,...measurement,navigation,writes,image:{file:image,sha256:createHash('sha256').update(bytes).digest('hex'),width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)}});
  }assert.equal(writes,0);await context.close();
 }
 const report={schema:'qelly.account-assurance.diagnostic/1.0',status:'passed',expected,source,bindings,contexts:24,results,browserVersion:browser.version(),presenterFixture:true,realSignedInSessionTested:false,securityOperationsSubmitted:false,productionAccepted:false};await writeFile(out+'/report.json',JSON.stringify(report,null,2));
 // A compact text diagnostic survives an artifact-service outage. It grants no
 // independent publication or visual acceptance; PNGs still require upload.
 const rules=[...new Map(results.flatMap(r=>r.fontRules).map(r=>[JSON.stringify(r),r])).values()];
 console.log('QELLY_ASSURANCE_COMPACT '+JSON.stringify({schema:report.schema,source,bindings,contexts:24,browserVersion:report.browserVersion,presenterFixture:true,realSignedInSessionTested:false,securityOperationsSubmitted:false,independentPublicationPassed:false,productionAccepted:false,fontRules:rules,results:results.map(({route,appearance,width,texts,surfaces,buttons,overflow,navigation,writes,image})=>({route,appearance,width,minimumFont:Math.min(...texts.map(t=>t.font)),smallText:texts.filter(t=>t.font<14),engineeringCopyOccurrences:texts.filter(t=>/Cloudflare|Supabase|canonical|local-runtime|previous interface|earlier local|server ceremony|production API|endpoint/i.test(t.text)).length,surfaces,buttons,overflow,navigation,writes,image}))}));
}catch(e){await writeFile(out+'/failure.json',JSON.stringify({message:e.message,stack:e.stack}));await active?.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});throw e;}finally{await browser.close();await new Promise(r=>server.server.close(r));await new Promise(r=>server.evidenceUpstream.server.close(r));}
