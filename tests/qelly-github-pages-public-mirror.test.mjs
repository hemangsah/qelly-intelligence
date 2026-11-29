import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';

const read=path=>readFile(new URL(`../${path}`,import.meta.url),'utf8');

test('the user-authorized private hosting policy retires the unavailable GitHub Pages publisher only',async()=>{
  const policy=JSON.parse(await read('docs/operations/qelly-hosting-policy.json'));
  assert.equal(policy.repositoryVisibility,'private');assert.equal(policy.paidUsageBudgetUsd,0);
  assert.equal(policy.canonicalHost,'https://terminal.qellyintelligence.com');
  assert.equal(policy.githubPages.status,'retired');assert.equal(policy.githubPages.requiredReleaseTarget,false);assert.equal(policy.githubPages.userAuthorized,true);
  assert.equal(policy.releaseIdentity.supabaseRequired,true);assert.equal(policy.releaseIdentity.independentReadBackRequired,true);assert.equal(policy.securityChecksRequired,true);
  await assert.rejects(access(new URL('../.github/workflows/github-pages-mirror.yml',import.meta.url)),{code:'ENOENT'});
  for(const name of ['public-runtime.yml','canonical-hash-route-production-gate.yml','browser-e2e.yml','security.yml','production-foundation-services.yml'])assert.ok((await read('.github/workflows/'+name)).length>0);
});

test('frontend builder has an explicit no-auth GitHub public mirror mode',async()=>{
  const source=await read('scripts/build-frontend.mjs');
  assert.match(source,/githubPagesMirror=process\.env\.QELLY_GITHUB_PAGES_MIRROR==='true'/);
  assert.match(source,/mirrorMode:githubPagesMirror\?'github-pages-public':null/);
  assert.match(source,/authentication:!staticVisualPreview&&!githubPagesMirror/);
  assert.match(source,/cloudSync:!staticVisualPreview&&!githubPagesMirror/);
  assert.match(source,/protectedWrites:!staticVisualPreview&&!githubPagesMirror/);
  assert.match(source,/artifact:staticVisualPreview\?'static-frontend':githubPagesMirror\?'github-pages-public-mirror'/);
});

test('mirror bootstrap keeps public routes local and hands private identity/workspace routes to Cloudflare',async()=>{
  const source=await read('apps/web/public/assets/qelly-github-pages-mirror.mjs');
  assert.match(source,/mirrorMode==='github-pages-public'/);
  assert.match(source,/LOCAL_PUBLIC_ROUTES/);
  assert.match(source,/CANONICAL_ONLY_ROUTES/);
  assert.match(source,/'auth-login'/);
  assert.match(source,/'account-session'/);
  assert.match(source,/'live-markets'/);
  assert.match(source,/location\.replace\(target\)/);
  assert.doesNotMatch(source,/document\.cookie|localStorage.*token|SameSite=None|supabase.*key/i);
});

test('Cloudflare API middleware grants GitHub only safe read CORS, never mutation trust',async()=>{
  const source=await read('functions/api/v1/_middleware.js');
  assert.match(source,/GITHUB_PUBLIC_MIRROR_ORIGIN='https:\/\/hemangsah\.github\.io'/);
  assert.match(source,/mirrorSafeMethod=.*GET.*HEAD.*OPTIONS/);
  assert.match(source,/github_mirror_read_only/);
  assert.match(source,/'Access-Control-Allow-Methods':'GET,HEAD,OPTIONS'/);
  assert.match(source,/'Cross-Origin-Resource-Policy':'cross-origin'/);
  assert.match(source,/requireOrigin\(request,env\)/);
  assert.doesNotMatch(source,/Access-Control-Allow-Methods':'GET,HEAD,POST/);
});

test('mirror finalizer preserves GitHub runtime base but canonicalizes SEO to Cloudflare',async()=>{
  const source=await read('scripts/finalize-github-pages-mirror.mjs');
  assert.match(source,/MIRROR_URL='https:\/\/hemangsah\.github\.io\/qelly-intelligence'/);
  assert.match(source,/CANONICAL_URL='https:\/\/terminal\.qellyintelligence\.com'/);
  assert.match(source,/noindex,follow,noarchive/);
  assert.match(source,/qelly-github-pages-mirror\.mjs/);
  assert.match(source,/await rm\(path\.join\(directory,'_routes\.json'\),\{force:true\}\)/);
});
