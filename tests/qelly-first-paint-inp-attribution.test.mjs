import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=await readFile(new URL('../scripts/qelly-first-paint-stability.mjs',import.meta.url),'utf8');
const marker='await page.addInitScript(()=>{';
const start=source.lastIndexOf(marker)+marker.length;
const end=source.indexOf('\n      });',start);
assert.ok(start>marker.length&&end>start);
function install({supported=true}={}){
  const callbacks=new Map(),window={};
  class Observer{
    static supportedEntryTypes=['event'];
    constructor(callback){this.callback=callback;}
    observe({type}){if(type==='event'&&!supported)throw Error('Unavailable');callbacks.set(type,this.callback);}
  }
  runInNewContext(source.slice(start,end),{window,PerformanceObserver:Observer,addEventListener:()=>{}});
  return {state:window.__QELLY_PERF_SIGNALS__,send:entries=>callbacks.get('event')?.({getEntries:()=>entries})};
}
const event=(interactionId,duration,extra={})=>({interactionId,duration,startTime:10,processingStart:30,processingEnd:60,name:'click',...extra});
test('INP phases belong to the selected maximum event for the interaction',()=>{
  const f=install();
  f.send([event(1,80),event(1,240,{name:'pointerup'}),event(2,100)]);
  assert.equal(f.state.webVitals.inpMs,240);
  assert.equal(f.state.webVitals.interactionCount,2);
  assert.deepEqual(JSON.parse(JSON.stringify(f.state.inpAttribution)),{eventType:'pointerup',durationMs:240,inputDelayMs:20,processingMs:30,estimatedPresentationDelayMs:190});
  f.send([event(1,120)]);assert.equal(f.state.inpAttribution.durationMs,240);
});
test('attribution tracks the same percentile rather than the largest outlier',()=>{
  const f=install();
  f.send(Array.from({length:50},(_,i)=>event(i+1,i===0?500:i===1?200:80)));
  assert.equal(f.state.webVitals.inpMs,200);
  assert.equal(f.state.inpAttribution.durationMs,200);
});
test('missing or invalid phases remain unavailable and no event payload is retained',()=>{
  const f=install();
  f.send([event(1,208,{processingStart:undefined,name:'unexpected-value',target:{value:'private'},key:'private'})]);
  assert.equal(f.state.webVitals.inpMs,208);
  assert.deepEqual(JSON.parse(JSON.stringify(f.state.inpAttribution)),{eventType:'other',durationMs:208,inputDelayMs:null,processingMs:null,estimatedPresentationDelayMs:null});
  assert.ok(!JSON.stringify(f.state.inpAttribution).includes('private'));
  assert.equal(install({supported:false}).state.inpAttribution,null);
});
test('quantized event duration cannot produce a negative presentation delay',()=>{
  const f=install();f.send([event(1,48)]);
  assert.equal(f.state.inpAttribution.estimatedPresentationDelayMs,0);
});
