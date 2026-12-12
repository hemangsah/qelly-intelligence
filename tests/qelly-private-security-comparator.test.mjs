import test from 'node:test';import assert from 'node:assert/strict';
import{comparePrivateSecurityEvidence as compare,approvedBaseline,pinnedRules,supplementalGitBlobs,approvedChangedGapReviews}from'../scripts/qelly-private-security-comparator.mjs';
const key=n=>n.toString(16).padStart(64,'0');
function fixture(){const scannedPaths=Array.from({length:1017},(_,i)=>'scripts/file-'+i+'.mjs'),baseline={source:approvedBaseline,exitCode:1,resultSha256:key(999),ruleBundleSha256:'375ae28e447cfee33240430a0caeaafd95a7495baf3f6736b32584b7dd2dccb3',scannedPaths,findings:Array.from({length:1448},(_,i)=>({key:key(i+1)})),errors:Array.from({length:28},(_,i)=>({key:key(i+2000),sourceFileSha256:key(5000+i)}))},candidate={...structuredClone(baseline),source:'020745e6a7083613c9c8b492e0fc1ad2dfdfbc42'};return{baseline,candidate,policy:{schema:'qelly.private-security-nonregression/1.0',baseline:approvedBaseline,candidate:candidate.source,engine:'1.186.0',ruleCommit:pinnedRules,ruleCount:201,ruleBundleSha256:'375ae28e447cfee33240430a0caeaafd95a7495baf3f6736b32584b7dd2dccb3',supplementalGitBlobs,metrics:'off',platformLogin:false,userAuthorizedLegacyBaseline:true,reviewedChangedGapFiles:approvedChangedGapReviews,deletedPaths:[]}};}
test('preserves legacy alert and gap counts without claiming a clean audit',()=>{const x=fixture(),r=compare(x.baseline,x.candidate,x.policy);assert.equal(r.retainedCandidateAlerts,1448);assert.equal(r.codeqlEquivalent,false);assert.equal(r.cleanSecurityAudit,false);});
for(const[name,mutate]of[
 ['new alert',x=>x.candidate.findings.push({key:key(99999)})],
 ['duplicate increase',x=>x.candidate.findings.push(x.candidate.findings[0])],
 ['new parser gap',x=>x.candidate.errors.push({key:key(99999)})],
 ['changed file with a legacy parser gap',x=>x.candidate.errors[0].sourceFileSha256=key(99999)],
 ['missing authorization',x=>x.policy.userAuthorizedLegacyBaseline=false],
 ['moving baseline',x=>x.policy.baseline=x.candidate.source],
 ['wrong candidate',x=>x.candidate.source=approvedBaseline],
 ['wrong rules',x=>x.policy.ruleCommit=approvedBaseline],
 ['wrong bundle',x=>x.policy.ruleBundleSha256=key(5)],
 ['engine change',x=>x.policy.engine='latest'],
 ['telemetry enabled',x=>x.policy.metrics='on'],
 ['platform login enabled',x=>x.policy.platformLogin=true],
 ['unexpected scanner failure',x=>x.candidate.exitCode=2],
 ['truncated scan',x=>x.candidate.scannedPaths=x.candidate.scannedPaths.slice(0,20)],
 ['lost coverage',x=>x.candidate.scannedPaths.pop()],
 ['baseline missing alerts',x=>x.baseline.findings.pop()],
 ['baseline missing parser gap',x=>x.baseline.errors.pop()],
 ['unsafe path',x=>x.candidate.scannedPaths[0]='../secret'],
 ['duplicate scanned path',x=>x.candidate.scannedPaths[0]=x.candidate.scannedPaths[1]],
])test('rejects '+name,()=>{const x=fixture();mutate(x);assert.throws(()=>compare(x.baseline,x.candidate,x.policy));});
test('permits evidenced deletion while preserving remaining coverage',()=>{const x=fixture();x.policy.deletedPaths.push(x.candidate.scannedPaths.pop());assert.equal(compare(x.baseline,x.candidate,x.policy).introducedFindings,0);});
test('permits alert and parser-gap removal without erasing baseline inventory',()=>{const x=fixture();x.candidate.findings.pop();x.candidate.errors.pop();const r=compare(x.baseline,x.candidate,x.policy);assert.equal(r.retainedCandidateAlerts,1447);assert.equal(r.candidateScanGaps,27);assert.equal(r.baselineAlerts,1448);});

test('permits only the exact reviewed changed legacy parser gap',()=>{const x=fixture(),review=approvedChangedGapReviews[0];x.baseline.errors[0]={key:x.baseline.errors[0].key,path:review.path,sourceFileSha256:review.baselineSha256};x.candidate.errors[0]={...x.baseline.errors[0],sourceFileSha256:review.candidateSha256};const r=compare(x.baseline,x.candidate,x.policy);assert.equal(r.reviewedChangedScanGaps,1);assert.deepEqual(r.reviewedChangedScanGapPaths,[review.path]);});
test('reviewed changed gap remains fail-closed for any other candidate hash',()=>{const x=fixture(),review=approvedChangedGapReviews[0];x.baseline.errors[0]={key:x.baseline.errors[0].key,path:review.path,sourceFileSha256:review.baselineSha256};x.candidate.errors[0]={...x.baseline.errors[0],sourceFileSha256:'f'.repeat(64)};assert.throws(()=>compare(x.baseline,x.candidate,x.policy),/candidate hash mismatch/);});
test('candidate cannot replace the immutable changed-gap review registry',()=>{const x=fixture();x.policy.reviewedChangedGapFiles=[];assert.throws(()=>compare(x.baseline,x.candidate,x.policy),/review registry is immutable/);});

test('pins the canonical audited SQS supplemental rule path',()=>{assert.equal(supplementalGitBlobs['typescript/aws-cdk/security/audit/awscdk-sqs-unencryptedqueue.yml'],'fd336478c4da071fd45ed50bedb7ceefcae4912f');assert.equal(Object.prototype.hasOwnProperty.call(supplementalGitBlobs,'typescript/aws-cdk/security/awscdk-sqs-unencryptedqueue.yml'),false);});
test('rejects the non-canonical SQS supplemental rule path',()=>{const x=fixture(),value=x.policy.supplementalGitBlobs['typescript/aws-cdk/security/audit/awscdk-sqs-unencryptedqueue.yml'];x.policy.supplementalGitBlobs={...x.policy.supplementalGitBlobs};delete x.policy.supplementalGitBlobs['typescript/aws-cdk/security/audit/awscdk-sqs-unencryptedqueue.yml'];x.policy.supplementalGitBlobs['typescript/aws-cdk/security/awscdk-sqs-unencryptedqueue.yml']=value;assert.throws(()=>compare(x.baseline,x.candidate,x.policy));});
