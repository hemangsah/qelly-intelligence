import test from 'node:test';
import assert from 'node:assert/strict';
import{expectedEvidenceKeys,validateSourceBinding,validateScreenEvidence,validateAccessibilityEvidence,validateScreenBatchAuthentication}from'../scripts/qelly-uiux-release-evidence-contract.mjs';
const routes=Array.from({length:72},(_,i)=>({route:'route-'+i,public:i%3!==0}));
const keys=expectedEvidenceKeys(routes);
const rows=()=>keys.map(key=>{const[route,viewport,appearance]=key.split('/');return{route,viewport,appearance,resolvedAppearance:appearance,status:'passed',public:routes.find(r=>r.route===route).public===true,authenticatedFixture:routes.find(r=>r.route===route).public!==true,file:'preview/'+route+'__'+viewport+'__'+appearance+'.png',dimensions:{width:viewport==='desktop'?1440:390},criticalFailures:[],authenticated:routes.find(r=>r.route===route).public!==true,checks:{overflow:0}}});
const screen=()=>({status:'passed',routeCount:72,viewportCount:2,themeCount:2,duplicateCount:0,expectedRenderCount:288,renderCount:288,passed:288,failed:0,missing:[],renders:rows()});
const a11y=()=>({status:'passed',routeCount:72,viewportCount:2,themeCount:2,duplicateCount:0,expectedChecks:288,checks:288,passed:288,failed:0,results:rows()});
test('accept exact source binding',()=>assert.equal(validateSourceBinding({head:'a'.repeat(40),buildInfo:{releaseSha:'a'.repeat(40)},releaseInfo:{releaseSha:'a'.repeat(40)},checksums:{commitSha:'a'.repeat(40)}}),true));
for(const field of ['buildInfo','releaseInfo','checksums'])test('reject wrong '+field+' source identity',()=>{const x={head:'a'.repeat(40),buildInfo:{releaseSha:'a'.repeat(40)},releaseInfo:{releaseSha:'a'.repeat(40)},checksums:{commitSha:'a'.repeat(40)}};const key=field==='checksums'?'commitSha':'releaseSha';x[field][key]='b'.repeat(40);assert.throws(()=>validateSourceBinding(x));});
test('accept exact screen matrix',()=>assert.equal(validateScreenEvidence(screen(),routes),true));
test('accept exact accessibility matrix',()=>assert.equal(validateAccessibilityEvidence(a11y(),routes),true));
for(const [label,mutate] of[
 ['missing screen',x=>{x.renders.pop();x.renderCount=287;x.passed=287;}],
 ['duplicate screen',x=>{x.renders[0]=x.renders[1];}],
 ['wrong screen appearance',x=>{x.renders[0].resolvedAppearance='light';}],
 ['screen failure',x=>{x.renders[0].status='failed';}],
 ['screen missing path',x=>{x.renders[0].file='';}],
 ['screen wrong width',x=>{x.renders[0].dimensions.width=999;}],
])test('reject '+label,()=>{const x=screen();mutate(x);assert.throws(()=>validateScreenEvidence(x,routes));});
for(const [label,mutate] of[
 ['missing accessibility state',x=>{x.results.pop();x.checks=287;x.passed=287;}],
 ['duplicate accessibility state',x=>{x.results[0]=x.results[1];}],
 ['accessibility failure',x=>{x.results[0].criticalFailures=['broken'];}],
 ['wrong authenticated fixture',x=>{x.results[0].authenticated=!x.results[0].authenticated;}],
 ['accessibility overflow',x=>{x.results[0].checks.overflow=2;}],
])test('reject '+label,()=>{const x=a11y();mutate(x);assert.throws(()=>validateAccessibilityEvidence(x,routes));});

const batch=()=>({start:0,end:10,routeCount:10,registryRouteCount:72,renderCount:40,authenticationEvidence:{anonymousConfigAuthenticated:false,authenticatedConfigAuthenticated:true,authenticatedStatusAuthenticated:true,identityMode:'fixture',fixtureSession:'session-1'},results:rows().filter(x=>Number(x.route.split('-')[1])<10)});
test('accept visual batch auth preflight and fixture ownership',()=>assert.equal(validateScreenBatchAuthentication(batch(),routes),true));
for(const [label,mutate] of[
 ['anonymous preflight drift',x=>x.authenticationEvidence.anonymousConfigAuthenticated=true],
 ['authenticated config drift',x=>x.authenticationEvidence.authenticatedConfigAuthenticated=false],
 ['authenticated status drift',x=>x.authenticationEvidence.authenticatedStatusAuthenticated=false],
 ['missing fixture session',x=>x.authenticationEvidence.fixtureSession=''],
 ['route auth fixture drift',x=>x.results[0].authenticatedFixture=!x.results[0].authenticatedFixture],
 ['route public identity drift',x=>x.results[0].public=!x.results[0].public],
])test('reject batch '+label,()=>{const x=batch();mutate(x);assert.throws(()=>validateScreenBatchAuthentication(x,routes));});
