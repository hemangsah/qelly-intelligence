import assert from 'node:assert/strict';

export const VIEWPORTS=['desktop','mobile'],APPEARANCES=['dark','light'];
export const matrixKey=(route,viewport,appearance)=>route+'/'+viewport+'/'+appearance;
export function expectedEvidenceKeys(routes){
 assert.equal(routes.length,72,'canonical route count');
 assert.equal(new Set(routes.map(r=>r.route)).size,72,'canonical route uniqueness');
 return routes.flatMap(r=>VIEWPORTS.flatMap(v=>APPEARANCES.map(a=>matrixKey(r.route,v,a)))).sort();
}
export function validateSourceBinding({head,buildInfo,releaseInfo,checksums}){
 assert.match(head,/^[a-f0-9]{40}$/);
 assert.equal(buildInfo.releaseSha,head,'BUILD_INFO source identity');
 assert.equal(releaseInfo.releaseSha,head,'qelly-release source identity');
 assert.equal(checksums.commitSha,head,'screen package source identity');
 return true;
}
const validateMatrix=(rows,routes,{kind})=>{
 const expected=expectedEvidenceKeys(routes);
 assert.equal(rows.length,expected.length,kind+' row count');
 const actual=rows.map(row=>matrixKey(row.route,row.viewport,row.appearance)).sort();
 assert.deepEqual(actual,expected,kind+' exact route/viewport/appearance matrix');
 return expected;
};
export function validateScreenEvidence(manifest,routes){
 assert.equal(manifest.status,'passed');
 assert.equal(manifest.routeCount,72);
 assert.equal(manifest.viewportCount,2);
 assert.equal(manifest.themeCount,2);
 assert.equal(manifest.duplicateCount,0);
 assert.equal(manifest.expectedRenderCount,288);
 assert.equal(manifest.renderCount,288);
 assert.equal(manifest.passed,288);
 assert.equal(manifest.failed,0);
 assert.deepEqual(manifest.missing,[]);
 validateMatrix(manifest.renders,routes,{kind:'screen'});
 for(const row of manifest.renders){
  assert.equal(row.status,'passed',row.route);
  assert.equal(row.resolvedAppearance,row.appearance,row.route);
  assert.ok(typeof row.file==='string'&&row.file.length>0,row.route+' screenshot path');
  assert.ok(row.dimensions?.width===(row.viewport==='desktop'?1440:390),row.route+' screenshot viewport width');
 }
 return true;
}
export function validateAccessibilityEvidence(log,routes){
 assert.equal(log.status,'passed');
 assert.equal(log.routeCount,72);
 assert.equal(log.viewportCount,2);
 assert.equal(log.themeCount,2);
 assert.equal(log.duplicateCount,0);
 assert.equal(log.expectedChecks,288);
 assert.equal(log.checks,288);
 assert.equal(log.passed,288);
 assert.equal(log.failed,0);
 validateMatrix(log.results,routes,{kind:'accessibility'});
 const authByRoute=new Map(routes.map(r=>[r.route,r.public!==true]));
 for(const row of log.results){
  assert.equal(row.status,'passed',row.route);
  assert.deepEqual(row.criticalFailures,[],row.route);
  assert.equal(row.resolvedAppearance,row.appearance,row.route);
  assert.equal(row.authenticated,authByRoute.get(row.route),row.route+' auth-state fixture');
  assert.ok(row.checks?.overflow<=1,row.route+' horizontal overflow');
 }
 return true;
}
