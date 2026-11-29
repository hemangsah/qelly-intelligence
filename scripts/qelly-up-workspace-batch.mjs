import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import {mkdir,readFile,readdir,stat,writeFile,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';

// Run only in a fresh checkout with the existing locked dependencies, matched Chromium
// and built frontend. This does not replace Browser E2E or independent evidence read-back.
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.match(head,/^[a-f0-9]{40}$/);
for(const key of ['GITHUB_SHA','QELLY_SCREEN_EVIDENCE_SHA','QELLY_EVIDENCE_SOURCE_SHA']){
 if(process.env[key])assert.equal(process.env[key],head,key+' must bind to exact checkout');
}
assert.equal((await stat('dist/frontend/index.html')).isFile(),true,'Build the frontend before running this batch');
assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim(),'','Tracked checkout must remain clean');
for(const file of ['BUILD_INFO.json','qelly-release.json']){
 const built=JSON.parse(await readFile(path.join('dist/frontend',file),'utf8'));
 assert.equal(built.releaseSha,head,file+' must identify exact checked-out source');
}
const specs=[
 ['portfolio-analytics-workspace','portfolio-analytics-workspace-e2e',8,'writes'],
 ['watchlist-row-workspace','watchlist-row-workspace-e2e',8,'writes'],
 ['import-local-file-current','import-local-file-current-e2e',8,'outgoingWrites'],
 ['import-staging-workspace','import-staging-workspace-e2e',8,'outgoingWrites'],
 ['research-artifact-list','research-artifact-list-e2e',8,'outgoingWrites'],
 ['research-editorial-notebook','research-editorial-notebook-e2e',8,'writes'],
 ['research-notebook-editorial','research-notebook-editorial-e2e',8,'writes'],
 ['alert-rules-operational-boundary','alert-rules-operational-boundary-e2e',8,'writes'],
 ['attention-workspaces','attention-workspaces-e2e',16,'protectedWrites'],
 ['up-workspace-route-isolation','up-workspace-route-isolation-e2e',8,'protectedWrites']
];
const output='preview/up-workspace-batch';
const evidence=specs.map(([,folder])=>path.join('preview',folder));
for(const dir of [output,...evidence]){
 try{await lstat(dir);throw Error('Refusing to reuse or overwrite prior evidence: '+dir);}
 catch(error){if(error.code!=='ENOENT')throw error;}
}
await mkdir(output,{recursive:true});
const receipts=[];
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const widths=[1440,768,390,320],appearances=['dark','light'];
try{
 for(const [name,folder,count,writeField] of specs){
  const command='scripts/qelly-'+name+'-e2e.mjs';
  const result=spawnSync(process.execPath,[command],{stdio:'inherit',timeout:15*60*1000,env:{...process.env,QELLY_SCREEN_EVIDENCE_SHA:head,QELLY_EVIDENCE_SOURCE_SHA:head}});
  if(result.error)throw result.error;
  assert.equal(result.status,0,command+' failed');
  const dir=path.join('preview',folder),reportBytes=await readFile(path.join(dir,'report.json')),report=JSON.parse(reportBytes);
  assert.equal(report.status,'passed',folder);assert.equal(report.sourceSha,head,folder);
  assert.equal(report.productionAccepted,false,folder);assert.equal(report.results.length,count,folder);
  const routes=count===16?['alert-center','notification-center']:[''];
  const expected=routes.flatMap(route=>appearances.flatMap(appearance=>widths.map(width=>[route,appearance,width].join('/')))).sort();
  const actual=report.results.map(row=>{assert.equal(row[writeField],0,folder+' forwarded writes');return [count===16?row.route:'',row.appearance,row.width].join('/');}).sort();
  assert.deepEqual(actual,expected,folder+' context matrix');
  const names=(await readdir(dir)).filter(n=>n.endsWith('.png')).sort();
  assert.equal(names.length,count,folder+' image count');
  assert.ok(!names.some(n=>/fail/i.test(n)),folder+' contains failure images');
  const images=[];
  for(const name of names){
   const bytes=await readFile(path.join(dir,name));
   assert.ok(bytes.length>24&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),name+' PNG signature');
   assert.ok(bytes.readUInt32BE(16)>0&&bytes.readUInt32BE(20)>0,name+' PNG dimensions');
   images.push({name,bytes:bytes.length,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),sha256:sha256(bytes)});
  }
  receipts.push({suite:name,contexts:count,reportSha256:sha256(reportBytes),images});
 }
}finally{
 await writeFile(path.join(output,'report.json'),JSON.stringify({status:receipts.length===specs.length?'passed':'failed',sourceSha:head,receipts,productionAccepted:false,independentReadbackCompleted:false},null,2));
}
assert.equal(receipts.length,specs.length);
console.log(JSON.stringify({status:'passed',suites:receipts.length,contexts:receipts.reduce((n,r)=>n+r.contexts,0),productionAccepted:false}));
