import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('all114 inherited Browser measurements and independent validators retain their exact source',async()=>{
 const source=(await read('.github/workflows/browser-e2e.yml')).replace(/\r\n/g,'\n'),contract=JSON.parse(await read('docs/operations/qelly-evidence-nontransport-step-contract.json'));
 const blocks=/^      - [\s\S]*?(?=^      - |^  [a-z][a-z-]*:|$(?![\s\S]))/gm;
 const steps=[...source.matchAll(blocks)].map(x=>x[0]).filter(x=>!x.includes('uses: ./.github/actions/private-evidence-')&&!x.includes('qelly-private-evidence-receipts.mjs')).map(x=>({name:x.split('\n')[0].replace(/^      - name: /,''),sha256:createHash('sha256').update(x.trimEnd()).digest('hex')}));
 assert.equal(contract.originalSteps,114);assert.equal(steps.length,116);assert.deepEqual(steps.slice(0,114),contract.steps);
 const verifier=source.split('  verify-published-evidence:')[1].split('  publish-independent-receipts:')[0];
 assert.match(verifier,/contents: read/);assert.doesNotMatch(verifier,/contents: write|private-evidence-upload/);
 assert.equal((verifier.match(/uses: \.\/\.github\/actions\/private-evidence-download/g)||[]).length,15);assert.equal((verifier.match(/qelly-private-evidence-receipts\.mjs collect/g)||[]).length,15);
 assert.match(source,/needs: verify-published-evidence/);assert.match(source,/QELLY_EVIDENCE_SOURCE_SHA: \$\{\{ github\.event\.pull_request\.head\.sha \|\| github\.sha \}\}/);
});
test('required upload owners use private evidence and keep exact source pinning',async()=>{
 for(const name of ['ci.yml','live-terminal.yml','public-runtime.yml','canonical-hash-route-production-gate.yml','production-parity.yml','test-diagnostics.yml','action-runner-compatibility.yml']){const s=await read('.github/workflows/'+name);assert.doesNotMatch(s,/uses: actions\/(upload|download)-artifact@/);assert.match(s,/QELLY_EVIDENCE_SOURCE_SHA/);assert.match(s,/private-evidence-upload/);assert.match(s,/ref: \$\{\{ github\.event\.pull_request\.head\.sha \|\| github\.sha \}\}/);}
});
