import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('sovereign motion uses one reveal observer and ignores text-only/ripple mutation churn',async()=>{
 const source=await read('apps/web/public/assets/qelly-sovereign-motion.js');
 assert.equal((source.match(/new IntersectionObserver/g)||[]).length,1);
 assert.match(source,/let revealObserver = null/);
 assert.match(source,/pendingMotionScopes = new Set/);
 assert.match(source,/record\.addedNodes/);
 assert.match(source,/node\.nodeType !== 1/);
 assert.match(source,/q-button-ripple/);
 assert.match(source,/dataset\.motionBound === 'true'/);
 assert.match(source,/dataset\.magneticBound === 'true'/);
 assert.doesNotMatch(source,/new MutationObserver\(scheduleMotion\)/);
});

test('runtime performance observer removes global signal listener and supports clean reinstall',async()=>{
 const source=await read('apps/web/public/assets/runtime-performance-observer.mjs');
 assert.match(source,/let runtimeSignalHandler=null/);
 assert.match(source,/removeEventListener\('qelly:runtime-signal',runtimeSignalHandler\)/);
 assert.match(source,/state\.installed=false/);
 const priorWindow=globalThis.window,priorPO=globalThis.PerformanceObserver,priorCE=globalThis.CustomEvent;
 const listeners=new Map(),calls={add:0,remove:0};
 globalThis.window={
  addEventListener(type,handler){calls.add++;listeners.set(type,handler);},
  removeEventListener(type,handler){calls.remove++;if(listeners.get(type)===handler)listeners.delete(type);},
  dispatchEvent(event){listeners.get(event.type)?.(event);return true;}
 };
 globalThis.CustomEvent=class{constructor(type,{detail}={}){this.type=type;this.detail=detail;}};
 globalThis.PerformanceObserver=class{static supportedEntryTypes=[];observe(){}disconnect(){}};
 try{
  const mod=await import(new URL('../apps/web/public/assets/runtime-performance-observer.mjs?lifecycle='+Date.now(),import.meta.url));
  mod.installRuntimePerformanceObserver();assert.equal(mod.runtimePerformanceSnapshot().installed,true);assert.equal(listeners.has('qelly:runtime-signal'),true);
  listeners.get('qelly:runtime-signal')({detail:{feature:'fixture',action:'one',state:'ok',surface:'test'}});assert.equal(mod.runtimePerformanceSnapshot().signals.at(-1).feature,'fixture');
  mod.disconnectRuntimePerformanceObserver();assert.equal(mod.runtimePerformanceSnapshot().installed,false);assert.equal(listeners.has('qelly:runtime-signal'),false);assert.equal(calls.remove,1);
  mod.installRuntimePerformanceObserver();assert.equal(mod.runtimePerformanceSnapshot().installed,true);assert.equal(listeners.has('qelly:runtime-signal'),true);assert.equal(calls.add,2);
  mod.disconnectRuntimePerformanceObserver();
 }finally{globalThis.window=priorWindow;globalThis.PerformanceObserver=priorPO;globalThis.CustomEvent=priorCE;}
});
