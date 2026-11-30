import test from 'node:test';
import assert from 'node:assert/strict';
import {uiuxCandidateManifest} from '../scripts/qelly-uiux-global-candidate-manifest.mjs';
import {validateCandidateManifest,validateDiffPaths} from '../scripts/qelly-uiux-global-candidate-contract.mjs';

test('accept canonical global candidate manifest with Verify Asset Dossier Calculator Indicator and Formula convergence',()=>assert.equal(validateCandidateManifest(uiuxCandidateManifest),true));
test('reject route cardinality drift',()=>{const x=structuredClone(uiuxCandidateManifest);x.expected.routeCount=71;assert.throws(()=>validateCandidateManifest(x));});
test('reject missing mandatory qualification gate',()=>{const x=structuredClone(uiuxCandidateManifest);delete x.mandatoryUnchanged[Object.keys(x.mandatoryUnchanged)[0]];assert.throws(()=>validateCandidateManifest(x));});
test('reject malformed mandatory gate hash',()=>{const x=structuredClone(uiuxCandidateManifest);x.mandatoryUnchanged[Object.keys(x.mandatoryUnchanged)[0]]='bad';assert.throws(()=>validateCandidateManifest(x));});
test('reject false production acceptance',()=>{const x=structuredClone(uiuxCandidateManifest);x.productionAccepted=true;assert.throws(()=>validateCandidateManifest(x));});
test('reject backend product file',()=>{const x=structuredClone(uiuxCandidateManifest);delete x.productFiles[Object.keys(x.productFiles)[0]];x.productFiles['src/unsafe.mjs']='a'.repeat(40);assert.throws(()=>validateCandidateManifest(x));});
test('reject unmanifested diff',()=>assert.throws(()=>validateDiffPaths([...Object.keys(uiuxCandidateManifest.productFiles),'apps/web/public/unknown.css'],uiuxCandidateManifest)));
test('reject missing candidate file',()=>assert.throws(()=>validateDiffPaths(Object.keys(uiuxCandidateManifest.productFiles).slice(1),uiuxCandidateManifest)));
test('allow only declared qualification files beside product candidate',()=>assert.equal(validateDiffPaths([...Object.keys(uiuxCandidateManifest.productFiles),'scripts/qelly-uiux-global-candidate-preflight.mjs'],uiuxCandidateManifest,['scripts/qelly-uiux-global-candidate-preflight.mjs']),true));
