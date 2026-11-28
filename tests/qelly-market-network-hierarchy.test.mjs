import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('Live Markets puts chart workbench before mission and coverage without changing source logic',async()=>{
  const [source,css]=await Promise.all([read('apps/web/public/assets/routes/market-network.mjs'),read('apps/web/public/assets/routes/market-network-v2.css')]);
  const status=source.indexOf('<section class="q-mn-status-grid"'),workbench=source.indexOf('<section class="q-mn-workbench"'),mission=source.indexOf('<section class="q-mn-mission"'),coverage=source.indexOf('<section class="q-mn-coverage-shell"');
  assert.ok(workbench>0&&status>workbench&&mission>status&&coverage>mission);
  for(const phrase of ['Cross-asset display','Live source board','Data reliability','TRADINGVIEW · DISPLAY ONLY','Qelly has not generated prices, candles, volume or market movement'])assert.equal(source.includes(phrase),true,phrase);
  assert.equal(source.includes("api('/api/v1/market/network')"),true);
  assert.equal((source.match(/main\.querySelectorAll\('\.q-mn-view-switch \[data-network-view\]'\)/g)||[]).length,2);
  assert.equal(source.includes("main.querySelectorAll('[data-network-view]')"),false);
  assert.equal(css.includes('UJ hierarchy correction'),true);
  assert.equal(css.includes('.q-mn-status-grid{display:flex!important'),true);
  assert.equal(css.includes('.q-mn-mission{gap:28px;border:0!important'),true);
  assert.equal(css.includes('.q-mn-coverage-shell{padding:20px 0;border:0!important'),true);
});
