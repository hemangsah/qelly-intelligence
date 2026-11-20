import assert from 'node:assert/strict';
export const approvedBaseline='2f43f258e425dc18135332429f3f5bcff3af6bf2';
export const pinnedRules='a5ad1714f00c9f7fde980cab0ea1d6dc6d414fd2';
function counts(rows){const values=new Map();for(const row of rows){assert.match(row.key,/^[a-f0-9]{64}$/);values.set(row.key,(values.get(row.key)||0)+1);}return values;}
function introduced(baseline,candidate){const remaining=counts(baseline),added=[];for(const row of candidate){if(remaining.get(row.key))remaining.set(row.key,remaining.get(row.key)-1);else added.push(row);}return added;}
function validateArm(arm){
 assert.match(arm.source,/^[a-f0-9]{40}$/);assert.match(arm.resultSha256,/^[a-f0-9]{64}$/);
 assert.ok([0,1,3].includes(arm.exitCode),'Unexpected scanner exit must fail');
 assert.ok(Array.isArray(arm.findings)&&Array.isArray(arm.errors));
 assert.ok(Array.isArray(arm.scannedPaths)&&arm.scannedPaths.length>=900,'Truncated source scan');
 assert.equal(new Set(arm.scannedPaths).size,arm.scannedPaths.length);
 for(const path of arm.scannedPaths)assert.ok(typeof path==='string'&&/^(apps|functions|src|scripts|packages|supabase|tests|\.github)\//.test(path)&&!path.includes('..')&&!path.startsWith('/'));
 counts(arm.findings);counts(arm.errors);for(const row of arm.errors)assert.match(row.sourceFileSha256,/^[a-f0-9]{64}$/,'Every retained scan gap must bind the entire file');
}
export function comparePrivateSecurityEvidence(baseline,candidate,policy){
 assert.equal(policy.schema,'qelly.private-security-nonregression/1.0');
 assert.equal(policy.baseline,approvedBaseline);assert.equal(baseline.source,approvedBaseline);
 assert.equal(policy.ruleCommit,pinnedRules);assert.equal(policy.engine,'1.186.0');assert.equal(policy.metrics,'off');assert.equal(policy.platformLogin,false);
 assert.match(policy.candidate,/^[a-f0-9]{40}$/);assert.equal(candidate.source,policy.candidate);assert.notEqual(candidate.source,approvedBaseline);
 assert.equal(policy.ruleCount,195);assert.equal(policy.ruleBundleSha256,'b99237534b4fc7cb85706c750966d3b8ac4c914b9e2df182a32b48c5e2a1706b');
 assert.equal(policy.userAuthorizedLegacyBaseline,true,'Explicit security policy authorization required');
 validateArm(baseline);validateArm(candidate);
 assert.equal(baseline.findings.length,1448,'Baseline alert inventory must be reconciled');assert.equal(baseline.errors.length,28,'Baseline parser inventory must be reconciled');
 const newFindings=introduced(baseline.findings,candidate.findings),newErrors=introduced(baseline.errors,candidate.errors);
 assert.equal(newFindings.length,0,'New security findings block release');assert.equal(newErrors.length,0,'New scan gaps block release');
 const gapFiles=new Map(baseline.errors.map(row=>[row.key,row.sourceFileSha256]));for(const row of candidate.errors)assert.equal(row.sourceFileSha256,gapFiles.get(row.key),'Changed file with an unresolved scanner gap requires explicit review');
 const scanned=new Set(candidate.scannedPaths);for(const path of baseline.scannedPaths){if(!scanned.has(path))assert.ok(policy.deletedPaths.includes(path),'Unexplained loss of scan coverage');}
 return{schema:'qelly.private-security-nonregression-receipt/1.0',baseline:baseline.source,candidate:candidate.source,engine:policy.engine,ruleCommit:policy.ruleCommit,ruleCount:policy.ruleCount,baselineAlerts:baseline.findings.length,retainedCandidateAlerts:candidate.findings.length,baselineScanGaps:baseline.errors.length,candidateScanGaps:candidate.errors.length,introducedFindings:0,introducedScanGaps:0,cleanSecurityAudit:false,codeqlEquivalent:false,legacyBacklogRetained:true,policyAuthorized:true};
}
