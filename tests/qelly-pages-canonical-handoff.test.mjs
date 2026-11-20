import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const policy=JSON.parse(await readFile(new URL('../docs/operations/qelly-hosting-policy.json',import.meta.url),'utf8'));
const mirror=await readFile(new URL('../apps/web/public/assets/qelly-github-pages-mirror.mjs',import.meta.url),'utf8');
const finalizer=await readFile(new URL('../scripts/finalize-github-pages-mirror.mjs',import.meta.url),'utf8');

test('canonical Cloudflare hosting and independent release identity remain required after authorized mirror retirement',()=>{
  assert.equal(policy.canonicalHost,'https://terminal.qellyintelligence.com');assert.equal(policy.deploymentProvider,'Cloudflare Pages');
  assert.equal(policy.githubPages.status,'retired');assert.equal(policy.githubPages.requiredReleaseTarget,false);assert.equal(policy.githubPages.userAuthorized,true);
  assert.equal(policy.releaseIdentity.supabaseRequired,true);assert.equal(policy.releaseIdentity.independentReadBackRequired,true);assert.equal(policy.evidence.fullBrowserPublicationRequired,true);assert.equal(policy.securityChecksRequired,true);
});

test('public mirror keeps Cloudflare as canonical authority for private routes and SEO',()=>{
  assert.match(mirror,/canonicalSiteUrl/);
  assert.match(mirror,/github-pages-public/);
  assert.match(mirror,/LOCAL_PUBLIC_ROUTES/);
  assert.match(mirror,/CANONICAL_ONLY_ROUTES/);
  assert.match(mirror,/auth-login/);
  assert.match(mirror,/account-session/);
  assert.match(mirror,/location\.replace\(target\)/);
  assert.match(finalizer,/CANONICAL_URL='https:\/\/terminal\.qellyintelligence\.com'/);
  assert.match(finalizer,/noindex,follow,noarchive/);
  assert.match(finalizer,/qelly-github-pages-mirror\.mjs/);
});
