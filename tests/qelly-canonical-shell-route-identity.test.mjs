import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {canonicalRouteName,parseHashRoute} from '../apps/web/public/assets/hash-route-state.mjs';
import {routeDefinitions} from '../apps/web/public/assets/route-registry.mjs';
import {prepaintRouteResolverScript,prepaintRouteTitles,prepaintRouteContexts} from '../scripts/public-shell-convergence.mjs';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const cases=[['#/quant-calculator?source=legacy','calculator-center'],['#/methodology/verify','qelly-verify'],['#/evidence-methodology','qelly-verify'],['#/market?view=evidence-methodology','qelly-verify'],['#/market?view=qelly-verify','qelly-verify'],['#/market?view=decision-maker','decision-provenance'],['#/status','platform-readiness'],['#/asset/QI-CRYPTO-BTC','asset'],['#/calculator-detail/risk-reward?state=abc','calculator-detail'],['','market'],['#/','market'],['#/%ZZ','market']];
test('generated prepaint parser shares exact alias and canonical route identity',()=>{
 const window={};runInNewContext(prepaintRouteResolverScript(),{window,URLSearchParams},{contextCodeGeneration:{strings:false,wasm:false}});
 for(const [hash,route] of [...cases,...routeDefinitions.map(x=>['#/'+x.route,x.route])]){assert.equal(window.__QELLY_PREPAINT_RESOLVE_ROUTE__(hash),route,hash);assert.equal(canonicalRouteName(hash),route,hash);}
 assert.equal(parseHashRoute('#/market?view=evidence-methodology').query.get('view'),'methodology');
 assert.equal(parseHashRoute('#/quant-calculator?source=legacy').query.get('source'),'legacy');
});
test('actual prepaint bootstrap and header show canonical alias titles before hydration',async()=>{
 const bootstrap=await read('apps/web/public/assets/qelly-prepaint-bootstrap.js'),header=await read('apps/web/public/assets/qelly-prepaint-header.js');
 const titles=prepaintRouteTitles(),contexts=prepaintRouteContexts();
 for(const [hash,route] of cases){const root={dataset:{},style:{}},titleNode={textContent:'Qelly'},categoryNode={textContent:'Qelly'},nav={querySelector(s){return s==='[data-q-product-page-title]'?titleNode:categoryNode;}},document={documentElement:root,title:'fallback',querySelector:s=>s==='.q-product-header[data-qelly-current-shell="true"]'?nav:null},window={__QELLY_PREPAINT_ROUTE_TITLES__:titles,__QELLY_PREPAINT_ROUTE_CONTEXTS__:contexts},ctx={window,document,location:{hash},URLSearchParams,matchMedia:()=>({matches:false}),localStorage:{getItem:()=>null}};
 runInNewContext(prepaintRouteResolverScript(),ctx);runInNewContext(bootstrap,ctx);runInNewContext(header,ctx);
 assert.equal(root.dataset.prepaintRoute,route,hash);assert.equal(document.title,titles[route]);assert.equal(titleNode.textContent,contexts[route].shortTitle);assert.equal(categoryNode.textContent,contexts[route].categoryLabel);}
});
test('runtime header and production shell use the same identity resolver',async()=>{for(const path of ['apps/web/public/assets/qelly-public-runtime.mjs','apps/web/public/assets/qelly-production-shell.mjs']){const s=await read(path);assert.match(s,/import \{canonicalRouteName\} from '\.\/hash-route-state\.mjs'/);assert.match(s,/canonicalRouteName\(location\.hash\)/);}});
