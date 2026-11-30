import assert from'node:assert/strict';import{createHash}from'node:crypto';import{execFileSync}from'node:child_process';import{readFile,readdir,stat}from'node:fs/promises';import path from'node:path';import{PNG}from'pngjs';import{routeDefinitions}from'../apps/web/public/assets/route-registry.mjs';import{pathToFileURL}from'node:url';import{validateSourceBinding,validateScreenEvidence,validateAccessibilityEvidence,validateScreenBatchAuthentication}from'./qelly-uiux-release-evidence-contract.mjs';
const root=process.cwd(),head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim(),'','Tracked checkout must be clean');
const readJson=async p=>JSON.parse(await readFile(path.join(root,p),'utf8'));
const [buildInfo,releaseInfo,checksums,screen,screenLog,a11y]=await Promise.all([
 readJson('dist/frontend/BUILD_INFO.json'),readJson('dist/frontend/qelly-release.json'),readJson('preview/release-a5-all-screens/checksums.json'),readJson('preview/release-a5-all-screens/manifest.json'),readJson('preview/RELEASE_A5_ALL_SCREENS_LOG.json'),readJson('validation/RELEASE_A5_ACCESSIBILITY_REGRESSION.json')
]);
validateSourceBinding({head,buildInfo,releaseInfo,checksums});assert.deepEqual(screenLog,screen,'aggregate and published screen logs must match exactly');
validateScreenEvidence(screen,routeDefinitions);validateAccessibilityEvidence(a11y,routeDefinitions);
const distRoutes=(await import(pathToFileURL(path.join(root,'dist/frontend/assets/route-registry.mjs')).href+'?head='+head)).routeDefinitions;assert.deepEqual(distRoutes.map(r=>({route:r.route,public:r.public===true})),routeDefinitions.map(r=>({route:r.route,public:r.public===true})),'built route registry drift');
const sha=b=>createHash('sha256').update(b).digest('hex'),screenDir=path.join(root,'preview/release-a5-all-screens');
const seen=new Set();
for(const row of screen.renders){const absolute=path.resolve(root,row.file),relative=path.relative(root,absolute);assert.ok(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative),row.route+' screenshot path escape');assert.ok(absolute.startsWith(screenDir+path.sep),row.route+' screenshot outside evidence directory');assert.ok(!seen.has(absolute),row.route+' duplicate screenshot file');seen.add(absolute);const bytes=await readFile(absolute);const image=PNG.sync.read(bytes,{checkCRC:true});assert.equal(image.width,row.dimensions.width,row.route+' decoded width');assert.ok(image.height>0,row.route+' decoded height');}
assert.equal(seen.size,288);
const entries=await readdir(screenDir,{withFileTypes:true}),batchNames=entries.filter(x=>x.isFile()&&/^batch-\d{3}-\d{3}\.json$/.test(x.name)).map(x=>x.name).sort();assert.ok(batchNames.length>0,'screen batch manifests');
const batches=[];for(const name of batchNames){const batch=JSON.parse(await readFile(path.join(screenDir,name),'utf8'));validateScreenBatchAuthentication(batch,routeDefinitions);batches.push(batch);}
const bounds=batches.map(b=>[b.start,b.end]);assert.equal(bounds[0][0],0,'first batch start');assert.equal(bounds.at(-1)[1],72,'final batch end');for(let i=1;i<bounds.length;i++)assert.equal(bounds[i][0],bounds[i-1][1],'contiguous batch bounds');
assert.equal(batches.reduce((n,b)=>n+b.renderCount,0),288,'batch render denominator');
const actualFiles=entries.filter(x=>x.isFile()&&x.name!=='checksums.json').map(x=>x.name).sort(),listed=Object.keys(checksums.files).sort();assert.deepEqual(listed,actualFiles,'screen checksum file set');
for(const name of listed){const bytes=await readFile(path.join(screenDir,name));assert.equal(sha(bytes),checksums.files[name],name+' checksum');}
const archive=path.join(root,'preview','QELLY_ALL_SCREENS_'+head.slice(0,12)+'.zip');assert.equal((await stat(archive)).isFile(),true,'exact-head all-screen archive');
const readme=await readFile(path.join(screenDir,'README.md'),'utf8');assert.ok(readme.includes('Exact source commit: `'+head+'`'),'screen README exact head');
console.log(JSON.stringify({status:'passed',head,routes:72,screens:288,accessibilityChecks:288,decodedPngs:seen.size,checksumFiles:listed.length,batches:batchNames.length,productionAccepted:false}));
