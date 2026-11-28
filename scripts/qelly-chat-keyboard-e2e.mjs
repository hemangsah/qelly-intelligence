import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { startServer } from './release-a5-evidence-server.mjs';

const out='preview/chat-keyboard-e2e';
await mkdir(out,{recursive:true});
const server=await startServer({port:0,host:'127.0.0.1'});
const browser=await chromium.launch({headless:true,executablePath:process.env.QELLY_BROWSER_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
const results=[],specialistReceiptResults=[],specialistReceiptFailures=[];
try{
  for(const route of ['mt5-report-analyzer','decision-provenance','news-research']){
    for(const width of [1440,390,320])for(const appearance of ['dark','light']){
      const context=await browser.newContext({viewport:{width,height:900},colorScheme:appearance,reducedMotion:'reduce',serviceWorkers:'block'});
      await context.addInitScript(value=>localStorage.setItem('qelly.theme-intelligence.v2',JSON.stringify({version:2,appearance:value})),appearance);
      const page=await context.newPage();let posts=0,appearanceControlInitiallyDisabled=null;const pageErrors=[];
      page.on('pageerror',error=>pageErrors.push(error.message));
      await context.route('**/api/v1/user/layout-preferences',async route=>{
        if(route.request().method()!=='GET')return route.continue();
        const response=await route.fetch();const preferences=await response.json();
        await route.fulfill({response,json:{...preferences,appearance}});
      });
      page.on('request',request=>{if(request.method()==='POST'&&new URL(request.url()).pathname==='/api/v1/intelligence/chat')posts++;});
      try{
        await page.goto(`http://127.0.0.1:${server.port}/#/${route}`,{waitUntil:'domcontentloaded'});
        await page.locator('main#main h1').waitFor({state:'visible',timeout:30000});
        await page.locator('[data-q-ai-launcher]').waitFor({state:'attached'});
        const trigger=page.locator('[data-v8-appearance]');
        await trigger.waitFor({state:'visible'});
        if(await page.locator('html').getAttribute('data-resolved-appearance')!==appearance){
          await page.getByRole('button',{name:'Switch to '+appearance+' appearance',exact:true}).click();
        }
        await page.waitForFunction(value=>document.documentElement.dataset.resolvedAppearance===value,appearance);
        await page.waitForFunction(()=>document.documentElement.dataset.appReady==='true'&&document.documentElement.dataset.brandReady==='true');
        await page.locator('.qelly-opening').waitFor({state:'hidden'});
        let workspacePresentation=null;
        if(route==='news-research'){
          workspacePresentation=await page.locator('.q-chat-workspace').evaluate(root=>({modes:root.querySelectorAll('[data-chat-mode]').length,internalStorageLabel:root.innerText.includes('browser_session_only'),surfaces:[...root.querySelectorAll('.q-chat-hero,.q-chat-mode-grid,.q-chat-mode-card,.q-chat-evidence-panel,.q-chat-dataset-grid article,.q-chat-runtime dl div,.q-chat-handoff,.q-ad-slot')].map(e=>{const s=getComputedStyle(e);return {shadow:s.boxShadow,borders:[s.borderTopWidth,s.borderRightWidth,s.borderBottomWidth,s.borderLeftWidth]};}),overflow:document.documentElement.scrollWidth>innerWidth}));
          assert.ok(await page.locator('.q-chat-workspace .q-ad-slot').count()>0,'Reserved advertising surface must remain present');assert.equal(workspacePresentation.modes,8);assert.equal(workspacePresentation.internalStorageLabel,false);assert.equal(workspacePresentation.overflow,false);assert.ok(workspacePresentation.surfaces.length>=12);
          for(const e of workspacePresentation.surfaces){assert.equal(e.shadow,'none');assert.deepEqual(e.borders,['0px','0px','0px','0px']);}
        }
        // An isolated page control reproduces the dock hit-test collision without sending a message.
        const clearanceGeometry=await page.evaluate(()=>{
          document.dispatchEvent(new CustomEvent('qelly:chat-clearance',{detail:{state:'clear'}}));
          const launcher=document.querySelector('[data-q-ai-launcher]'),box=launcher.getBoundingClientRect(),bottom=parseFloat(getComputedStyle(launcher).bottom)||0;
          const control=document.createElement('button');control.id='chat-control-clearance-fixture';control.textContent='Page control under dock';
          Object.assign(control.style,{position:'fixed',left:((innerWidth-box.width)/2+10)+'px',top:(innerHeight-bottom-box.height+5)+'px',width:'160px',height:'44px',zIndex:'2'});
          document.querySelector('main#main').append(control);return{left:parseFloat(control.style.left)+20,top:parseFloat(control.style.top)+20};
        });
        await page.waitForFunction(()=>document.querySelector('.q-ai-root').dataset.clearance==='interactive');
        await page.waitForFunction(()=>{const s=getComputedStyle(document.querySelector('[data-q-ai-launcher]'));return Number(s.opacity)===0&&s.pointerEvents==='none';});
        const clearance=await page.evaluate(({left,top})=>{const launcher=document.querySelector('[data-q-ai-launcher]'),style=getComputedStyle(launcher);return{state:launcher.closest('.q-ai-root').dataset.clearance,opacity:Number(style.opacity),pointerEvents:style.pointerEvents,tabIndex:launcher.tabIndex,ariaHidden:launcher.getAttribute('aria-hidden'),controlHit:document.elementFromPoint(left,top)?.id==='chat-control-clearance-fixture'};},clearanceGeometry);
        assert.equal(clearance.controlHit,true,'Page control must receive pointer hit-testing when dock is blocked');assert.equal(clearance.tabIndex,-1);assert.equal(clearance.ariaHidden,'true');
        await page.locator('#chat-control-clearance-fixture').evaluate(node=>node.remove());
        await page.evaluate(()=>{const fixture=document.createElement('button');fixture.id='chat-preexisting-inert-fixture';fixture.inert=true;fixture.textContent='Inert fixture';document.body.append(fixture);});
        await page.evaluate(()=>{const modal=document.createElement('dialog');modal.id='chat-native-modal-fixture';modal.innerHTML='<button>Native modal fixture</button>';document.body.append(modal);modal.showModal();});
        await page.locator('#chat-native-modal-fixture button').focus();
        await page.keyboard.press('Control+/');
        assert.equal(await page.locator('[data-q-ai-assistant]').evaluate(node=>node.hidden),true,'Chat must defer to an open native modal');
        await page.keyboard.press('Escape');
        await page.waitForFunction(()=>!document.querySelector('#chat-native-modal-fixture').open);
        await page.locator('#chat-native-modal-fixture').evaluate(node=>node.remove());
        appearanceControlInitiallyDisabled=await trigger.evaluate(node=>node.disabled);
        await page.waitForFunction(()=>{const button=document.querySelector('[data-v8-appearance]');return button&&!button.disabled;});
        await trigger.focus();
        assert.equal(await trigger.evaluate(node=>node===document.activeElement),true,'Prior control must own focus before opening Chat');
        await page.keyboard.press('Control+/');
        const panel=page.locator('[data-q-ai-assistant]');
        await panel.waitFor({state:'visible'});
        await page.waitForFunction(()=>document.activeElement?.matches('[data-q-ai-form] textarea'));
        assert.equal(await panel.getAttribute('aria-modal'),String(width<=640));
        const panelFit=await panel.evaluate(node=>{const h=node.querySelector('.q-ai-header'),r=node.getBoundingClientRect();return {width:r.width,viewport:innerWidth,client:node.clientWidth,scroll:node.scrollWidth,headerClient:h.clientWidth,headerScroll:h.scrollWidth,closeRight:node.querySelector('[data-q-ai-close]').getBoundingClientRect().right,panelRight:r.right};});
        assert.ok(panelFit.width<=panelFit.viewport+1);assert.ok(panelFit.scroll<=panelFit.client+1);assert.ok(panelFit.headerScroll<=panelFit.headerClient+1);assert.ok(panelFit.closeRight<=panelFit.panelRight+1);

        const backgroundInert=()=>page.locator('main#main').evaluate(node=>!!node.closest('[inert]'));
        assert.equal(await backgroundInert(),width<=640);
        const composerGeometry=async(label)=>{
          const geometry=await panel.evaluate(node=>{
            const rect=(selector)=>{const element=selector===':scope'?node:node.querySelector(selector),box=element.getBoundingClientRect();return {top:box.top,bottom:box.bottom,left:box.left,right:box.right,height:box.height,visible:getComputedStyle(element).display!=='none'};};
            return {panel:rect(':scope'),thread:rect('.q-ai-thread'),composer:rect('.q-ai-composer'),input:rect('.q-ai-composer textarea'),send:rect('[data-q-ai-send]'),footer:rect(':scope > footer')};
          });
          assert.ok(geometry.input.height>=48,`${label}: usable input height`);
          assert.ok(geometry.composer.top>=geometry.thread.bottom-1,`${label}: composer clears the thread ${JSON.stringify(geometry)}`);
          for(const control of [geometry.input,geometry.send]){
            assert.ok(control.top>=geometry.composer.top-1&&control.bottom<=geometry.composer.bottom+1,`${label}: composer contains its controls`);
            assert.ok(control.left>=geometry.panel.left-1&&control.right<=geometry.panel.right+1,`${label}: controls stay inside the panel`);
          }
          assert.ok(geometry.composer.bottom<=geometry.panel.bottom+1,`${label}: composer stays visible`);
          if(geometry.footer.visible)assert.ok(geometry.footer.top>=geometry.composer.bottom-1,`${label}: footer clears composer`);
          return geometry;
        };
        const geometryStates=[];
        geometryStates.push(await composerGeometry('welcome'));
        const composerInput=panel.locator('[data-q-ai-form] textarea'),minimumHeight=await composerInput.evaluate(e=>e.getBoundingClientRect().height);
        await composerInput.fill('First research line\nSecond research line\nThird research line\nFourth research line\nFifth research line\nSixth research line');
        const grown=await composerGeometry('typed multiline');assert.ok(grown.input.height>minimumHeight+40);assert.ok(grown.input.height<=160.5);
        await composerInput.fill('Long bounded draft '.repeat(120).slice(0,2400));const bounded=await composerGeometry('bounded long draft');assert.ok(bounded.input.height<=160.5);
        await page.setViewportSize({width,height:420});await page.waitForFunction(()=>{const input=document.querySelector('[data-q-ai-form] textarea'),panel=input.closest('.q-ai-assistant'),thread=panel.querySelector('.q-ai-thread'),composer=panel.querySelector('.q-ai-composer'),footer=panel.querySelector(':scope > footer'),i=input.getBoundingClientRect(),p=panel.getBoundingClientRect(),t=thread.getBoundingClientRect(),c=composer.getBoundingClientRect();return i.height>=52&&i.height<=85&&c.top>=t.bottom-1&&c.bottom<=p.bottom+1&&(getComputedStyle(footer).display==='none'||footer.getBoundingClientRect().bottom<=p.bottom+1);},null,{timeout:3000});
        const shortViewport=await composerGeometry('short viewport draft');assert.ok(shortViewport.input.height>=52&&shortViewport.input.height<=85);
        await page.setViewportSize({width,height:900});await composerInput.fill('');const reset=await composerGeometry('empty draft reset');assert.ok(reset.input.height<=52.5);
        const composerGrowth={typedMultiline:true,longDraftBounded:true,shortViewportBounded:true,emptyReset:true,minimumHeight,grownHeight:grown.input.height,boundedHeight:bounded.input.height,shortHeight:shortViewport.input.height,resetHeight:reset.input.height};

        await panel.locator('[data-q-ai-datasets]').click();
        geometryStates.push(await composerGeometry('evidence open'));
        await panel.locator('[data-q-ai-datasets]').click();
        // Isolated no-message fixture reproduces the optional row hidden after an answer.
        await panel.locator('.q-ai-suggestions').evaluate(node=>{node.hidden=true;});
        geometryStates.push(await composerGeometry('suggestions hidden'));
        await panel.locator('[data-q-ai-datasets]').click();
        geometryStates.push(await composerGeometry('suggestions hidden, evidence open'));
        await panel.locator('[data-q-ai-datasets]').click();
        await panel.locator('.q-ai-suggestions').evaluate(node=>{node.hidden=false;});
        await panel.locator('[data-q-ai-form] textarea').focus();
        if(width<=640){
          for(const key of ['Tab','Shift+Tab'])for(let n=0;n<35;n++){
            await page.keyboard.press(key);
            assert.equal(await panel.evaluate(node=>node.contains(document.activeElement)),true,'Mobile focus must stay inside chat');
          }
          await page.setViewportSize({width:1440,height:900});
          await page.waitForFunction(()=>document.querySelector('[data-q-ai-assistant]').getAttribute('aria-modal')==='false');
          assert.equal(await backgroundInert(),false);
          await page.setViewportSize({width,height:900});
          await page.waitForFunction(()=>document.querySelector('[data-q-ai-assistant]').getAttribute('aria-modal')==='true');
          assert.equal(await backgroundInert(),true);
        }
        await page.screenshot({path:`${out}/${route}-${width}-${appearance}-open.png`,fullPage:true});
        await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
        assert.equal(await trigger.evaluate(node=>node===document.activeElement),true,'Escape must return focus to the prior control');
        assert.equal(await backgroundInert(),false);
        assert.equal(await page.locator('#chat-preexisting-inert-fixture').evaluate(node=>node.inert),true,'Chat must preserve preexisting inert state');
        await page.keyboard.press('Control+/');await panel.waitFor({state:'visible'});
        await page.locator('[data-q-ai-close]').click();await panel.waitFor({state:'hidden'});
        assert.equal(await trigger.evaluate(node=>node===document.activeElement),true,'Close button must restore focus');
        assert.equal(await backgroundInert(),false);
        await page.keyboard.press('Control+/');await page.keyboard.press('Escape');
        await page.waitForTimeout(80);
        assert.equal(await trigger.evaluate(node=>node===document.activeElement),true,'A cancelled opening timer must not steal restored focus');
        assert.equal(posts,0,'Keyboard checks must send no chat messages');
        // Restore the same production renderer's answered state without a POST.
        // Citations and Retry expose six actions, unlike the welcome-only state.
        await page.evaluate(()=>sessionStorage.setItem('qelly.intelligence.chat.v1',JSON.stringify([{role:'assistant',content:'Isolated restored-answer containment fixture. '+('unbroken_observation_locator_'.repeat(20)),sources:[{id:'fixture',title:'Fixture citation',url:'https://example.invalid/fixture',truthState:'delayed',observedAt:null,observedDate:'2026-10-05',observationTimePrecision:'date'}],truthState:'model_unavailable_fallback',retryable:true,mode:'ask',asset:'BTC',timeframe:'15m'}])));
        await page.reload({waitUntil:'domcontentloaded'});
        await page.locator('[data-q-ai-launcher]').waitFor({state:'attached'});
        await page.keyboard.press('Control+/');await panel.waitFor({state:'visible'});
        const message=panel.locator('.q-ai-message--assistant');await message.waitFor({state:'visible'});
        await panel.getByRole('button',{name:'Copy citations',exact:true}).waitFor({state:'visible'});
        const containment=await message.evaluate(node=>{
          const rect=node.getBoundingClientRect(),thread=node.closest('.q-ai-thread');
          return {threadWidth:thread.clientWidth,threadScrollWidth:thread.scrollWidth,messageWidth:node.clientWidth,messageScrollWidth:node.scrollWidth,controls:[...node.querySelectorAll('.q-ai-message-tools button')].map(button=>{const box=button.getBoundingClientRect();return {label:button.textContent,left:box.left,right:box.right,height:box.height,clientWidth:button.clientWidth,scrollWidth:button.scrollWidth};}),left:rect.left,right:rect.right};
        });
        assert.ok(containment.threadScrollWidth<=containment.threadWidth+1,'Restored answer must not create horizontal thread scrolling');
        assert.ok(containment.messageScrollWidth<=containment.messageWidth+1,'Restored message content must fit its card');
        assert.equal(containment.controls.length,6);
        const presentation=await panel.evaluate(node=>{
          const style=e=>{const s=getComputedStyle(e);return {borders:[s.borderTopWidth,s.borderRightWidth,s.borderBottomWidth,s.borderLeftWidth],fontSize:Number.parseFloat(s.fontSize),shadow:s.boxShadow};};
          return {message:style(node.querySelector('.q-ai-message--assistant')),copy:style(node.querySelector('.q-ai-message-copy')),composer:style(node.querySelector('textarea')),header:style(node.querySelector('.q-ai-header')),controls:[...node.querySelectorAll('.q-ai-message-tools button')].map(e=>({height:e.getBoundingClientRect().height,...style(e)}))};
        });
        for(const item of [presentation.message,presentation.header,presentation.composer,...presentation.controls])assert.deepEqual(item.borders,['0px','0px','0px','0px']);
        assert.equal(presentation.message.shadow,'none');assert.ok(presentation.copy.fontSize>=16);assert.ok(presentation.composer.fontSize>=16);for(const control of presentation.controls)assert.ok(control.height>=44);

        for(const control of containment.controls){assert.ok(control.left>=containment.left-1&&control.right<=containment.right+1,control.label+' stays within its message');assert.ok(control.scrollWidth<=control.clientWidth+1,control.label+' text is not clipped');}
        await message.locator('.q-ai-message-sources summary').click();
        const citationText=await message.locator('.q-ai-message-sources').innerText();
        assert.match(citationText,/reference date 2026-10-05 · exact publication time unavailable/);
        assert.doesNotMatch(citationText,/2026-10-05T16:00/);
        await page.screenshot({path:`${out}/${route}-${width}-${appearance}-restored-answer.png`,fullPage:true});
        assert.equal(posts,0,'Restored answer acceptance must send no Chat request');
        const newConversation=panel.getByRole('button',{name:'New',exact:true});await newConversation.waitFor({state:'visible'});await newConversation.click();assert.equal(await panel.locator('.q-ai-message').count(),0);assert.equal(await panel.locator('.q-ai-welcome').isVisible(),true);await page.waitForFunction(()=>document.querySelector('.q-ai-thread').scrollTop===0);assert.equal(posts,0);

        results.push({route,width,appearance,status:'passed',posts,composerGeometryStates:geometryStates.length,appearanceControlInitiallyDisabled,workspacePresentation,composerGrowth,messageContainmentChecks:1,referenceDateCases:1,controlClearance:clearance,containment,presentation,newConversationAccessible:true,panelFit});
      }catch(error){
        const diagnostic={route,width,appearance,status:'failed',error:String(error.message),pageErrors,appearanceControlInitiallyDisabled,focus:await page.evaluate(()=>({activeTag:document.activeElement?.tagName,activeLabel:document.activeElement?.getAttribute('aria-label'),appearanceDisabled:document.querySelector('[data-v8-appearance]')?.disabled})),resolvedAppearance:await page.locator('html').getAttribute('data-resolved-appearance')};
        results.push(diagnostic);console.error(JSON.stringify(diagnostic));
        await page.screenshot({path:`${out}/${route}-${width}-${appearance}-failed.png`,fullPage:true}).catch(()=>{});
        throw error;
      }finally{await context.close();}
    }
  }
  // Exercise the actual instrument brief, including evidence that contains no controls.
  // These six cases extend the original 18 Chat cases; none of those cases is replaced.
  for(const width of [1440,390,320])for(const appearance of ['dark','light']){
    const context=await browser.newContext({viewport:{width,height:900},colorScheme:appearance,reducedMotion:'reduce',serviceWorkers:'block'});
    await context.addInitScript(value=>localStorage.setItem('qelly.theme-intelligence.v2',JSON.stringify({version:2,appearance:value})),appearance);
    const page=await context.newPage(),pageErrors=[],fixturePreferenceWriteRequests=[],fixturePreferencePromises=[];
    const fixtureOrigin='http://127.0.0.1:'+server.port,preferencePath='/api/v1/preferences/layout';
    const isPreferenceFixture=url=>url.href===fixtureOrigin+preferencePath;
    assert.equal(isPreferenceFixture(new URL(fixtureOrigin+preferencePath)),true);
    for(const rejected of [fixtureOrigin+preferencePath+'?x=1',fixtureOrigin+preferencePath+'/extra',fixtureOrigin+'/api/v1/user/layout-preferences','https://terminal.qellyintelligence.com'+preferencePath,'http://127.0.0.1:'+((server.port%65535)+1)+preferencePath])assert.equal(isPreferenceFixture(new URL(rejected)),false,rejected);
    let protectedWrites=0,fixturePreferenceWrites=0,appearanceControlInitiallyDisabled=null,appearanceFallbackClicked=false,readiness=null,stage='navigate';
    page.on('pageerror',error=>pageErrors.push(error.message));
    await context.route('**/*',async request=>{
      const url=new URL(request.request().url()),method=request.request().method();
      const preferenceFixture=isPreferenceFixture(url);
      if(!['GET','HEAD'].includes(method)){
        if(!preferenceFixture||method!=='PUT'){protectedWrites++;return request.abort('blockedbyclient');}
        fixturePreferenceWrites++;
        const record={method,origin:url.origin,path:url.pathname,transport:'isolated-loopback-fixture',responseStatus:null};fixturePreferenceWriteRequests.push(record);
        const pending=(async()=>{const response=await request.fetch({maxRedirects:0});record.responseStatus=response.status();assert.equal(response.url(),fixtureOrigin+preferencePath);assert.ok(record.responseStatus<300||record.responseStatus>=400,'Isolated preference writes must not redirect');return request.fulfill({response});})();
        fixturePreferencePromises.push(pending);return pending;
      }
      if(method==='GET'&&preferenceFixture){
        const response=await request.fetch({maxRedirects:0});assert.equal(response.url(),fixtureOrigin+preferencePath);assert.ok(response.status()<300||response.status()>=400,'Isolated preference reads must not redirect');const preferences=await response.json();return request.fulfill({response,json:{...preferences,appearance}});
      }
      return request.continue();
    });
    const moveTarget=async selector=>{
      const delta=await page.locator(selector).evaluate(node=>{const launcher=document.querySelector('[data-q-ai-launcher]'),box=launcher.getBoundingClientRect(),bottom=Number.parseFloat(getComputedStyle(launcher).bottom)||0;return node.getBoundingClientRect().top-(innerHeight-bottom-box.height+4);});
      await page.mouse.move(5,450);await page.mouse.wheel(0,delta);
      await page.waitForFunction(selector=>{const launcher=document.querySelector('[data-q-ai-launcher]'),box=launcher.getBoundingClientRect(),bottom=Number.parseFloat(getComputedStyle(launcher).bottom)||0,dock={left:(innerWidth-box.width)/2,right:(innerWidth+box.width)/2,top:innerHeight-bottom-box.height,bottom:innerHeight-bottom},target=document.querySelector(selector)?.getBoundingClientRect();return target&&Math.min(dock.right,target.right)-Math.max(dock.left,target.left)>1&&Math.min(dock.bottom,target.bottom)-Math.max(dock.top,target.top)>1;},selector,{timeout:10000});
    };
    const collision=async selector=>{
      await moveTarget(selector);
      await page.waitForFunction(()=>document.querySelector('.q-ai-root').dataset.clearance==='content'&&Number(getComputedStyle(document.querySelector('[data-q-ai-launcher]')).opacity)===0,{},{timeout:10000});
      return page.locator(selector).evaluate(node=>{
        const root=document.querySelector('.q-ai-root'),launcher=root.querySelector('[data-q-ai-launcher]'),box=launcher.getBoundingClientRect(),style=getComputedStyle(launcher),bottom=Number.parseFloat(style.bottom)||0,target=node.getBoundingClientRect(),dock={left:(innerWidth-box.width)/2,right:(innerWidth+box.width)/2,top:innerHeight-bottom-box.height,bottom:innerHeight-bottom};
        const overlapWidth=Math.min(dock.right,target.right)-Math.max(dock.left,target.left),overlapHeight=Math.min(dock.bottom,target.bottom)-Math.max(dock.top,target.top),hit=document.elementFromPoint((Math.max(dock.left,target.left)+Math.min(dock.right,target.right))/2,(Math.max(dock.top,target.top)+Math.min(dock.bottom,target.bottom))/2);
        return{state:root.dataset.clearance,opacity:Number(style.opacity),pointerEvents:style.pointerEvents,tabIndex:launcher.tabIndex,ariaHidden:launcher.getAttribute('aria-hidden'),overlapWidth,overlapHeight,evidenceReceivesHit:!!hit&&!!hit.closest('.q-ai-receipt,.q-ai-ledger')};
      });
    };
    try{
      await page.goto('http://127.0.0.1:'+server.port+'/#/asset-intelligence',{waitUntil:'domcontentloaded'});
      stage='receipt-readiness';
      await page.locator('main#main h1').waitFor({state:'visible',timeout:30000});
      await page.locator('.q-ai-receipt').waitFor({state:'visible',timeout:30000});
      await page.locator('[data-q-ai-launcher]').waitFor({state:'attached'});
      stage='appearance-control';const trigger=page.locator('[data-v8-appearance]');await trigger.waitFor({state:'visible'});appearanceControlInitiallyDisabled=await trigger.evaluate(node=>node.disabled);
      if(await page.locator('html').getAttribute('data-resolved-appearance')!==appearance){stage='appearance-click';await page.getByRole('button',{name:'Switch to '+appearance+' appearance',exact:true}).click();appearanceFallbackClicked=true;}
      stage='appearance-readiness';await page.waitForFunction(value=>document.documentElement.dataset.resolvedAppearance===value,appearance);
      stage='application-readiness';await page.waitForFunction(()=>document.documentElement.dataset.appReady==='true'&&document.documentElement.dataset.brandReady==='true');await page.locator('.qelly-opening').waitFor({state:'hidden'});
      readiness=await page.locator('html').evaluate(node=>({resolvedAppearance:node.dataset.resolvedAppearance,appReady:node.dataset.appReady==='true',brandReady:node.dataset.brandReady==='true'}));assert.equal(readiness.resolvedAppearance,appearance);assert.equal(readiness.appReady,true);assert.equal(readiness.brandReady,true);
      const features=page.locator('button[aria-controls="q-feature-navigation"]');if(await features.getAttribute('aria-expanded')==='true')await features.click();
      await page.getByLabel('Working thesis',{exact:true}).fill('audit'.repeat(72));await page.getByLabel('Invalidation condition',{exact:true}).fill('verify'.repeat(60));
      stage='receipt-collision';
      let receipt=await collision('.q-ai-receipt dl div:last-child dd');
      for(const state of [receipt]){assert.equal(state.state,'content');assert.equal(state.opacity,0);assert.equal(state.pointerEvents,'none');assert.equal(state.tabIndex,-1);assert.equal(state.ariaHidden,'true');assert.equal(state.evidenceReceivesHit,true);assert.ok(state.overlapWidth>1&&state.overlapHeight>1);}
      stage='keyboard-shortcut';await page.keyboard.press('Control+/');const panel=page.locator('[data-q-ai-assistant]');await panel.waitFor({state:'visible'});assert.equal(await panel.locator('[data-q-ai-form] textarea').inputValue(),'');await panel.locator('[data-q-ai-close]').click();await panel.waitFor({state:'hidden'});
      // Closing Chat restores form focus and may scroll the document. Re-establish
      // the actual collision and bind the recorded geometry to the following PNG.
      stage='receipt-image';receipt=await collision('.q-ai-receipt dl div:last-child dd');
      for(const state of [receipt]){assert.equal(state.state,'content');assert.equal(state.opacity,0);assert.equal(state.pointerEvents,'none');assert.equal(state.tabIndex,-1);assert.equal(state.ariaHidden,'true');assert.equal(state.evidenceReceivesHit,true);assert.ok(state.overlapWidth>1&&state.overlapHeight>1);}
      const image='asset-receipt-'+width+'-'+appearance+'.png',png=await page.screenshot({path:out+'/'+image,fullPage:false});
      stage='ledger-collision';const ledger=await collision('.q-ai-ledger article:first-child');assert.equal(ledger.evidenceReceivesHit,true);assert.equal(ledger.pointerEvents,'none');assert.equal(ledger.ariaHidden,'true');assert.equal(ledger.tabIndex,-1);
      stage='dock-restoration';
      await moveTarget('.q-ai-lenses h2');
      await page.waitForFunction(()=>document.querySelector('.q-ai-root').dataset.clearance==='clear'&&Number(getComputedStyle(document.querySelector('[data-q-ai-launcher]')).opacity)===1,{},{timeout:10000});
      const restored=await page.locator('[data-q-ai-launcher]').evaluate(node=>({state:node.closest('.q-ai-root').dataset.clearance,opacity:Number(getComputedStyle(node).opacity),tabIndex:node.tabIndex,ariaHidden:node.getAttribute('aria-hidden')}));assert.equal(restored.tabIndex,0);assert.equal(restored.ariaHidden,'false');
      stage='write-boundary';await Promise.all(fixturePreferencePromises);assert.equal(protectedWrites,0);assert.deepEqual(pageErrors,[]);assert.equal(fixturePreferenceWrites,fixturePreferenceWriteRequests.length);
      specialistReceiptResults.push({source:process.env.QELLY_SCREEN_EVIDENCE_SHA,route:'asset-intelligence',width,height:900,appearance,status:'passed',readiness,appearanceControlInitiallyDisabled,appearanceFallbackClicked,protectedWrites,fixturePort:server.port,fixturePreferenceWrites,fixturePreferenceWriteRequests,pageErrors,receipt,ledger,restored,shortcutOpenedWhileHidden:true,screenshot:{file:image,width,height:900,sha256:createHash('sha256').update(png).digest('hex')}});
    }catch(error){
      const attrs=await page.evaluate(()=>{const root=document.documentElement,button=document.querySelector('[data-v8-appearance]'),opening=document.querySelector('.qelly-opening');return{route:location.hash,documentReady:document.readyState,resolvedAppearance:root.dataset.resolvedAppearance??null,appReady:root.dataset.appReady??null,brandReady:root.dataset.brandReady??null,appearanceButton:button?{disabled:button.disabled,ariaLabel:button.getAttribute('aria-label'),title:button.getAttribute('title')}:null,openingHidden:!opening||opening.hidden||getComputedStyle(opening).display==='none'||getComputedStyle(opening).visibility==='hidden'};}).catch(()=>({unavailable:true}));
      const diagnostic={specialistReceiptCase:'failed',source:process.env.QELLY_SCREEN_EVIDENCE_SHA,width,appearance,stage,error:String(error.message),pageErrors,protectedWrites,fixturePort:server.port,fixturePreferenceWrites,fixturePreferenceWriteRequests,appearanceControlInitiallyDisabled,appearanceFallbackClicked,readiness,attrs};specialistReceiptFailures.push(diagnostic);console.error(JSON.stringify(diagnostic));
      await page.screenshot({path:out+'/asset-receipt-'+width+'-'+appearance+'-failed.png',fullPage:true}).catch(()=>{});throw error;
    }finally{await context.close();}
  }

}finally{
  const status=results.length===18&&results.every(item=>item.status==='passed')&&specialistReceiptResults.length===6&&specialistReceiptResults.every(item=>item.status==='passed')&&specialistReceiptFailures.length===0?'passed':'failed';
  await writeFile(`${out}/report.json`,JSON.stringify({schema:'qelly.chat.keyboard-acceptance/1.0',releaseSha:process.env.QELLY_SCREEN_EVIDENCE_SHA||null,fixture:'isolated browser fixture; no chat messages sent',cases:results.length,expectedCases:18,results,specialistReceiptCases:specialistReceiptResults.length,expectedSpecialistReceiptCases:6,specialistReceiptResults,specialistReceiptFailures,status},null,2)+'\n');
  console.log(JSON.stringify({chatKeyboardCases:results.length,status}));
  await browser.close();await new Promise(resolve=>server.server.close(resolve));
  await new Promise(resolve=>server.evidenceUpstream.server.close(resolve));
}
