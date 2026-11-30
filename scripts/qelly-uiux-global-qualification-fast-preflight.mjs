import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';

const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.match(head,/^[a-f0-9]{40}$/);
assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim(),'','Tracked checkout must be clean');

const unitTests=[
 'tests/qelly-uiux-global-candidate-contract.test.mjs',
 'tests/qelly-private-evidence-anonymous-denial.test.mjs',
 'tests/qelly-import-center-input-contract.test.mjs',
 'tests/qelly-up-workspace-batch-contract.test.mjs',
 'tests/qelly-uiux-release-evidence-contract.test.mjs'
];
const test=spawnSync(process.execPath,['--test',...unitTests],{stdio:'inherit',env:{...process.env}});
if(test.error)throw test.error;
assert.equal(test.status,0,'Pure candidate contract tests failed');

const gate=spawnSync(process.execPath,['scripts/qelly-uiux-global-candidate-preflight.mjs'],{stdio:'inherit',env:{...process.env}});
if(gate.error)throw gate.error;
assert.equal(gate.status,0,'Global candidate exact-head preflight failed');

console.log(JSON.stringify({
 status:'passed',
 head,
 pureContractFiles:unitTests.length,
 browserExecuted:false,
 securityExecuted:false,
 privateEvidenceReadbackExecuted:false,
 productionAccepted:false
}));
