import assert from 'node:assert/strict';

export function validateCandidateManifest(manifest){
 assert.equal(manifest.schema,'qelly.uiux-global-candidate/1');
 assert.match(manifest.productionBase,/^[a-f0-9]{40}$/);
 assert.equal(Object.keys(manifest.sourceGroups).length,6);
 for(const sha of Object.values(manifest.sourceGroups))assert.match(sha,/^[a-f0-9]{40}$/);
 const files=Object.entries(manifest.productFiles);
 assert.equal(files.length,52);
 assert.equal(new Set(files.map(([path])=>path)).size,52);
 for(const [path,sha] of files){
  assert.ok(path.startsWith('apps/web/public/')||path.startsWith('scripts/')||path.startsWith('tests/'),path);
  assert.ok(!manifest.forbiddenDiffPrefixes.some(prefix=>path.startsWith(prefix)),path);
  assert.match(sha,/^[a-f0-9]{40}$/);
 }
 const gates=Object.entries(manifest.mandatoryUnchanged);
 assert.equal(gates.length,14);
 assert.equal(new Set(gates.map(([path])=>path)).size,14);
 for(const [path,sha] of gates){assert.ok(!manifest.productFiles[path],'mandatory gate cannot also be a product candidate '+path);assert.match(sha,/^[a-f0-9]{40}$/);}
 assert.equal(manifest.expected.routeCount,72);
 assert.equal(manifest.expected.appearanceContexts,manifest.expected.routeCount*2*2);
 assert.equal(manifest.expected.accessibilityContexts,manifest.expected.routeCount*2*2);
 assert.equal(manifest.expected.upFocusedContexts,96);
 assert.equal(manifest.productionAccepted,false);
 return true;
}
export function validateDiffPaths(paths,manifest,qualificationFiles=[]){
 const allowed=new Set([...Object.keys(manifest.productFiles),...qualificationFiles]);
 assert.equal(new Set(paths).size,paths.length,'duplicate diff paths');
 for(const path of paths){
  assert.ok(!manifest.forbiddenDiffPrefixes.some(prefix=>path.startsWith(prefix)),'forbidden candidate diff '+path);
  assert.ok(allowed.has(path),'unmanifested candidate diff '+path);
 }
 for(const path of Object.keys(manifest.productFiles))assert.ok(paths.includes(path),'missing product candidate '+path);
 return true;
}
