import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../project-state/uiux/',import.meta.url);
const evidenceSha='450ce08a20b54c97242a8ccd8ddfef6d821acb36',currentProductionSha='6b1ed0e5aa8373c2a2fc11dcdcb64426ce8c8320';
const json=async name=>JSON.parse(await readFile(new URL(name,root),'utf8'));

test('Post-PR572 UI/UX audit preserves historical evidence while reconciling current production',async()=>{
 const [defects,style,perf,theme,versions,paint]=await Promise.all(['QELLY_UIUX_DEFECT_REGISTER.json','QELLY_UIUX_STYLE_OWNERSHIP.json','QELLY_UIUX_PERFORMANCE_BASELINE.json','QELLY_UIUX_THEME_MATRIX.json','QELLY_UIUX_VERSION_LABEL_AUDIT.json','QELLY_UIUX_FIRST_PAINT_AUDIT.json'].map(json));
 for(const artifact of [defects,style,perf,theme,versions,paint]){
  assert.equal(artifact.baseline.sha,evidenceSha);
  assert.equal(artifact.currentProduction.sha,currentProductionSha);
  assert.equal(artifact.currentProduction.evidenceBaselineSha,evidenceSha);
  assert.equal(artifact.currentProduction.uiRuntimeSourceChangedSinceEvidenceBaseline,false);
  assert.equal(artifact.currentProduction.exactProductionBrowserRecertification,'not-claimed-by-this-audit');
 }
 assert.equal(theme.routes.length,72);assert.equal(new Set(theme.routes.map(x=>x.route)).size,72);assert.equal(theme.evidence.renderCount,288);assert.equal(theme.evidence.accessibilityChecks,288);
 assert.equal(paint.synchronousRegistryIdentity.routes,72);assert.equal(paint.browserStability.coveredRouteCount+paint.browserStability.missingRouteCount,72);assert.equal(paint.browserStability.scenarios,20);assert.equal(paint.status,'not-exhaustive');assert.equal(paint.repeatEvidence.coverageExpanded,false);
 assert.equal(perf.repeatMeasurements.length,4);assert.ok(perf.repeatMeasurements.every(x=>x.maxInpMs>perf.masterTargets.inpMs));assert.equal(perf.evaluation.inp,'confirmed-needs-remediation');
 assert.ok(style.stylesheetLinks.count>=30);assert.equal(style.canonicalProductionContract.length,6);
 assert.equal(versions.sourceSweep.routeModuleFiles,77);assert.equal(versions.sourceSweep.result,'no-confirmed-user-facing-engineering-label-hit');
 assert.equal(defects.counts.confirmedProductP0,0);assert.equal(defects.counts.releaseAssuranceP0,1);assert.equal(defects.counts.releaseAssuranceP0Resolved,1);
 assert.equal(defects.items.find(x=>x.id==='REL-001').status,'resolved-production-proven');
 assert.equal(defects.items.find(x=>x.id==='REL-002').status,'fix-merged-native-schedule-proof-pending');
});

test('route audit retains exactly one historical evidence row per route without claiming manual recertification',async()=>{
 const csv=await readFile(new URL('QELLY_UIUX_ROUTE_AUDIT.csv',root),'utf8'),lines=csv.trim().split(/\r?\n/);assert.equal(lines.length,73);
 const routes=lines.slice(1).map(line=>line.match(/^"([^"]+)"/)?.[1]);assert.equal(new Set(routes).size,72);
 assert.ok(lines.slice(1).every(line=>line.includes('"not-recertified"')));
 assert.ok(lines.slice(1).every(line=>line.endsWith('"'+evidenceSha+'"')));
});
