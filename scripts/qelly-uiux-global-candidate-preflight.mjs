import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {routeDefinitions} from '../apps/web/public/assets/route-registry.mjs';
import {uiuxCandidateManifest as manifest} from './qelly-uiux-global-candidate-manifest.mjs';
import {validateCandidateManifest,validateDiffPaths} from './qelly-uiux-global-candidate-contract.mjs';

const run=(args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
validateCandidateManifest(manifest);
const head=run(['rev-parse','HEAD']);
assert.match(head,/^[a-f0-9]{40}$/);
assert.equal(run(['merge-base',head,manifest.productionBase]),manifest.productionBase,'candidate must descend directly from accepted production base');
const qualificationFiles=[
 'scripts/qelly-uiux-global-candidate-manifest.mjs',
 'scripts/qelly-uiux-global-candidate-contract.mjs',
 'scripts/qelly-uiux-global-candidate-preflight.mjs',
 'tests/qelly-uiux-global-candidate-contract.test.mjs',
 'scripts/qelly-private-evidence-anonymous-denial.mjs',
 'scripts/qelly-private-evidence-transport.mjs',
 'tests/qelly-private-evidence-anonymous-denial.test.mjs',
 'scripts/qelly-uiux-global-qualification-fast-preflight.mjs',
 'scripts/qelly-uiux-release-evidence-contract.mjs',
 'tests/qelly-uiux-release-evidence-contract.test.mjs',
 'scripts/qelly-uiux-release-evidence-postflight.mjs',
 'scripts/qelly-tool-library-batch.mjs'
];
const diff=run(['diff','--name-only',manifest.productionBase+'...'+head]).split('\n').filter(Boolean).sort();
validateDiffPaths(diff,manifest,qualificationFiles);
for(const [path,expected] of Object.entries(manifest.productFiles)){
 assert.equal(run(['hash-object',path]),expected,'candidate blob drift '+path);
}
for(const [path,expected] of Object.entries(manifest.mandatoryUnchanged)){
 assert.equal(run(['hash-object',path]),expected,'mandatory gate drift '+path);
}
assert.equal(routeDefinitions.length,manifest.expected.routeCount,'canonical route count');
assert.equal(new Set(routeDefinitions.map(x=>x.route)).size,manifest.expected.routeCount,'unique canonical routes');
const appearances=['dark','light'],viewports=['desktop','mobile'];
const matrix=routeDefinitions.flatMap(r=>appearances.flatMap(a=>viewports.map(v=>r.route+'/'+a+'/'+v)));
assert.equal(new Set(matrix).size,manifest.expected.appearanceContexts);
assert.equal(matrix.length,manifest.expected.appearanceContexts);
console.log(JSON.stringify({status:'passed',head,productionBase:manifest.productionBase,productFiles:Object.keys(manifest.productFiles).length,routeCount:routeDefinitions.length,appearanceContexts:matrix.length,accessibilityContexts:manifest.expected.accessibilityContexts,upFocusedContexts:manifest.expected.upFocusedContexts,productionAccepted:false}));
