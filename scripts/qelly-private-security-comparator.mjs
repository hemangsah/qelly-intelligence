import assert from 'node:assert/strict';
export const approvedBaseline='2f43f258e425dc18135332429f3f5bcff3af6bf2';
export const pinnedRules='a5ad1714f00c9f7fde980cab0ea1d6dc6d414fd2';
export const supplementalGitBlobs={'typescript/aws-cdk/security/audit/awscdk-bucket-encryption.yml':'54f1567b1ab5c24b25c2e8eb238e7703de72a16c','typescript/aws-cdk/security/audit/awscdk-bucket-enforcessl.yml':'0204da3c9af87f515a2b0ccda15d421b855d16c0','typescript/aws-cdk/security/audit/awscdk-sqs-unencryptedqueue.yml':'fd336478c4da071fd45ed50bedb7ceefcae4912f','typescript/aws-cdk/security/awscdk-bucket-grantpublicaccessmethod.yml':'56867655700723384d281ac1458d8bb45bb610d3','typescript/aws-cdk/security/awscdk-codebuild-project-public.yml':'61b50c383d51ea220b0ee1e27ff672e051d6dd7e','yaml/github-actions/security/audit/third-party-action-not-pinned-to-commit-sha.yml':'1abb49ed0c8711ac7546a1902635b6e46fb2b983'};
export const approvedChangedGapReviews=Object.freeze([Object.freeze({path:'.github/workflows/release-evidence-handoff.yml',baselineSha256:'1ad38198ef1b5646f38edbb54cbe7827ab7aaf891df2aa3df357f3cdb49af4e1',candidateSha256:'86a1d31717407ff32b3d7d4f5e754c46fc2dd06192ecd56fee76257865ad7d9c',reason:'Retained baseline YAML scanner gap reviewed for the private-release handoff repair: read-only workflow_run permissions, exact source/run/attempt and successful Browser jobs, immutable private release digests, exact independent receipt inventory, trusted exact-head Cloudflare check, current-PR revalidation, no screenshot recapture and fail-closed API lookups.'})]);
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
 assert.equal(policy.ruleCount,201);assert.deepEqual(policy.supplementalGitBlobs,supplementalGitBlobs);assert.equal(policy.ruleBundleSha256,'375ae28e447cfee33240430a0caeaafd95a7495baf3f6736b32584b7dd2dccb3');assert.equal(baseline.ruleBundleSha256,policy.ruleBundleSha256);assert.equal(candidate.ruleBundleSha256,policy.ruleBundleSha256);
 assert.equal(policy.userAuthorizedLegacyBaseline,true,'Explicit security policy authorization required');assert.deepEqual(policy.reviewedChangedGapFiles,approvedChangedGapReviews,'Changed-gap review registry is immutable');
 validateArm(baseline);validateArm(candidate);
 assert.equal(baseline.findings.length,1448,'Baseline alert inventory must be reconciled');assert.equal(baseline.errors.length,28,'Baseline parser inventory must be reconciled');
 const newFindings=introduced(baseline.findings,candidate.findings),newErrors=introduced(baseline.errors,candidate.errors);
 assert.equal(newFindings.length,0,'New security findings block release');assert.equal(newErrors.length,0,'New scan gaps block release');
 const gapFiles=new Map(baseline.errors.map(row=>[row.key,row.sourceFileSha256])),reviews=new Map(approvedChangedGapReviews.map(row=>[row.path,row])),reviewed=[];for(const row of candidate.errors){const baselineSha256=gapFiles.get(row.key);if(row.sourceFileSha256===baselineSha256)continue;const review=reviews.get(row.path);assert.ok(review,'Changed file with an unresolved scanner gap requires explicit review');assert.equal(review.baselineSha256,baselineSha256,'Reviewed gap baseline hash mismatch');assert.equal(review.candidateSha256,row.sourceFileSha256,'Reviewed gap candidate hash mismatch');reviewed.push(row.path);}
 const scanned=new Set(candidate.scannedPaths);for(const path of baseline.scannedPaths){if(!scanned.has(path))assert.ok(policy.deletedPaths.includes(path),'Unexplained loss of scan coverage');}
 return{schema:'qelly.private-security-nonregression-receipt/1.0',baseline:baseline.source,candidate:candidate.source,engine:policy.engine,ruleCommit:policy.ruleCommit,ruleCount:policy.ruleCount,baselineAlerts:baseline.findings.length,retainedCandidateAlerts:candidate.findings.length,baselineScanGaps:baseline.errors.length,candidateScanGaps:candidate.errors.length,introducedFindings:0,introducedScanGaps:0,reviewedChangedScanGaps:reviewed.length,reviewedChangedScanGapPaths:reviewed.sort(),cleanSecurityAudit:false,codeqlEquivalent:false,legacyBacklogRetained:true,policyAuthorized:true};
}
