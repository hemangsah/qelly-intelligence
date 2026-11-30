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
 const authByRoute=new Map(routes.map(r=>[r.route,r.public!==true]));
 const publicByRoute=new Map(routes.map(r=>[r.route,r.public===true]));
 for(const row of manifest.renders){
  assert.equal(row.status,'passed',row.route);
  assert.equal(row.resolvedAppearance,row.appearance,row.route);
  assert.equal(row.public,publicByRoute.get(row.route),row.route+' public route identity');
  assert.equal(row.authenticatedFixture,authByRoute.get(row.route),row.route+' visual auth-state fixture');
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

export function validateScreenBatchAuthentication(batch,routes){
 assert.equal(batch.registryRouteCount,72,'batch registry route count');
 assert.ok(Number.isInteger(batch.start)&&Number.isInteger(batch.end)&&batch.start>=0&&batch.end>batch.start&&batch.end<=72,'batch bounds');
 assert.equal(batch.routeCount,batch.end-batch.start,'batch route count');
 assert.equal(batch.renderCount,batch.routeCount*4,'batch render count');
 assert.equal(batch.authenticationEvidence?.anonymousConfigAuthenticated,false,'anonymous preflight');
 assert.equal(batch.authenticationEvidence?.authenticatedConfigAuthenticated,true,'authenticated config preflight');
 assert.equal(batch.authenticationEvidence?.authenticatedStatusAuthenticated,true,'authenticated status preflight');
 assert.ok(typeof batch.authenticationEvidence?.fixtureSession==='string'&&batch.authenticationEvidence.fixtureSession.length>0,'fixture session');
 const routeMap=new Map(routes.map(r=>[r.route,r.public===true]));
 for(const row of batch.results){
  assert.ok(routeMap.has(row.route),'unknown batch route '+row.route);
  const isPublic=routeMap.get(row.route);
  assert.equal(row.public,isPublic,row.route+' batch public identity');
  assert.equal(row.authenticatedFixture,!isPublic,row.route+' batch auth fixture');
 }
 return true;
}
