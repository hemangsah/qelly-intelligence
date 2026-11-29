import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const workflow=async(name)=>readFile(new URL(`../.github/workflows/${name}`,import.meta.url),'utf8');

test('canonical hash-route gate retains convergence diagnostics after an early stop',async()=>{
  const source=await workflow('canonical-hash-route-production-gate.yml');
  assert.match(source,/node scripts\/wait-for-cloudflare-runtime-convergence\.mjs/);
  assert.match(source,/dist\/live-public-verification\/http/);
  assert.match(source,/if-no-files-found: error/);
});

test('live-terminal gate retains convergence diagnostics after an early stop',async()=>{
  const source=await workflow('live-terminal.yml');
  assert.match(source,/node scripts\/wait-for-cloudflare-runtime-convergence\.mjs/);
  assert.match(source,/dist\/live-public-verification\/http/);
  assert.match(source,/if-no-files-found: error/);
});

test('retired mirror cannot replace required canonical convergence diagnostics',async()=>{
  const source=await workflow('live-terminal.yml');
  assert.match(source,/node scripts\/wait-for-cloudflare-runtime-convergence\.mjs/);
  assert.match(source,/dist\/live-public-verification\/http/);
  assert.match(source,/if-no-files-found: error/);
  assert.doesNotMatch(source,/MIRROR_URL|github-live-markets/);
  const policy=JSON.parse(await readFile(new URL('../docs/operations/qelly-hosting-policy.json',import.meta.url),'utf8'));
  assert.equal(policy.githubPages.status,'retired');assert.equal(policy.githubPages.userAuthorized,true);assert.equal(policy.releaseIdentity.supabaseRequired,true);
});
