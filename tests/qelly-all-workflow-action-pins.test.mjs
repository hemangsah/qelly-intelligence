import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
const root=new URL('../.github/workflows/',import.meta.url);
test('every remote workflow action is immutable, including optional and dispatch jobs',async()=>{
  const failures=[];
  for(const name of await readdir(root)){
    if(!/\.ya?ml$/.test(name))continue;
    const source=await readFile(new URL(name,root),'utf8');
    for(const match of source.matchAll(/\buses:\s*([\w.-]+\/[\w./-]+)@([^\s#]+)/g))if(!/^[0-9a-f]{40}$/.test(match[2]))failures.push(`${name}: ${match[1]}@${match[2]}`);
  }
  assert.deepEqual(failures,[]);
});
test('approved private security gate retains pinned rules, least privilege and independent readback',async()=>{
 const source=await readFile(new URL('security.yml',root),'utf8');
 assert.ok(!source.includes('codeql-action'));assert.ok(!source.includes('security-events: write'));assert.ok(!source.includes('continue-on-error'));
 assert.match(source,/semgrep==1\.186\.0/);assert.match(source,/a5ad1714f00c9f7fde980cab0ea1d6dc6d414fd2/);assert.match(source,/ref: 2f43f258e425dc18135332429f3f5bcff3af6bf2/);
 assert.match(source,/QELLY_SECURITY_SOURCE_SHA:/);assert.match(source,/QELLY_EVIDENCE_SOURCE_SHA:/);assert.match(source,/SEMGREP_SEND_METRICS: 'off'/);
 for(const job of ['analyze','publish-security-review','verify-security-review'])assert.ok(source.includes('  '+job+':'));
 assert.match(source,/node scripts\/qelly-private-security-review-bundle\.mjs verify/);assert.match(source,/node scripts\/qelly-private-security-qualification\.mjs/);
 const policy=JSON.parse(await readFile(new URL('../../docs/operations/qelly-hosting-policy.json',root),'utf8'));assert.equal(policy.securityPolicy.userAuthorized,true);assert.equal(policy.securityPolicy.legacyAlerts,1448);assert.equal(policy.securityPolicy.legacyScanGaps,28);assert.equal(policy.securityPolicy.codeqlEquivalent,false);
});
