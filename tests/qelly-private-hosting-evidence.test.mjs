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


function browserJobBlocks(source){
 source=source.replace(/\r\n/g,'\n');
 const start=source.indexOf('\njobs:\n');assert.ok(start>=0,'Browser workflow jobs are present');
 const jobs=source.slice(start+7),rows=[...jobs.matchAll(/^  ([a-z][a-z-]+):\s*$/gm)];
 return new Map(rows.map((row,index)=>[row[1],jobs.slice(row.index,rows[index+1]?.index??jobs.length)]));
}
function browserCheckoutStep(block){
 const steps=[...block.matchAll(/^      - [\s\S]*?(?=^      - |$(?![\s\S]))/gm)].map(row=>row[0]);
 const checkout=steps.filter(step=>/^\s*(?:- )?uses: actions\/checkout@/m.test(step));
 assert.equal(checkout.length,1,'Each evidence job has one checkout');return checkout[0];
}
function assertEveryBrowserCheckout(source,event,head,githubSha){
 const blocks=browserJobBlocks(source),binding='${{ github.event.pull_request.head.sha || github.sha }}';
 assert.deepEqual([...blocks.keys()].sort(),['capture-and-package','publish-independent-receipts','verify-published-evidence']);
 assert.ok(source.includes('QELLY_EVIDENCE_SOURCE_SHA: '+binding));
 for(const name of ['capture-and-package','verify-published-evidence','publish-independent-receipts']){
  const block=blocks.get(name),step=browserCheckoutStep(block),ref=step.match(/^ {10}ref: ([^\r\n]*)$/m)?.[1];
  let checkedOut=githubSha;
  if(ref==='${{ env.QELLY_EVIDENCE_SOURCE_SHA }}')checkedOut=event==='pull_request'?head:githubSha;
  else if(ref==='${{ env.QELLY_SCREEN_EVIDENCE_SHA }}'){assert.ok(block.includes('QELLY_SCREEN_EVIDENCE_SHA: '+binding));checkedOut=event==='pull_request'?head:githubSha;}
  else if(ref!==undefined&&ref!=='${{ github.sha }}')assert.fail(name+' has an unqualified source expression');
  assert.equal(checkedOut,event==='pull_request'?head:githubSha,name+' must use the exact evidence source');
 }
}
test('every Browser evidence checkout binds PR head rather than merge SHA and supports push/manual',async()=>{
 const source=await read('.github/workflows/browser-e2e.yml');
 assertEveryBrowserCheckout(source,'pull_request','a'.repeat(40),'b'.repeat(40));
 for(const event of ['push','workflow_dispatch'])assertEveryBrowserCheckout(source,event,null,'c'.repeat(40));
});
test('removing or replacing the ref of any Browser evidence job rejects its PR merge checkout',async()=>{
 const source=await read('.github/workflows/browser-e2e.yml');
 for(const[name,block]of browserJobBlocks(source))for(const replacement of ['', '          ref: ${{ github.sha }}\n']){
  const step=browserCheckoutStep(block),mutantStep=step.replace(/^ {10}ref: [^\r\n]*\r?\n/m,replacement);assert.notEqual(mutantStep,step,name);
  const mutant=source.replace(block,block.replace(step,mutantStep));
  assert.throws(()=>assertEveryBrowserCheckout(mutant,'pull_request','a'.repeat(40),'b'.repeat(40)),name+' rejects PR merge checkout');
 }
});
