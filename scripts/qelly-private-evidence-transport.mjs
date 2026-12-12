import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile,writeFile,mkdir,mkdtemp,stat,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,relative,sep,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const repo='hemangsah/qelly-intelligence',maxBytes=2_000_000_000,maxExpanded=4_000_000_000;
export function identity(env){
 assert.equal(env.GITHUB_REPOSITORY,repo);assert.match(env.GITHUB_SHA,/^[a-f0-9]{40}$/);const source=env.QELLY_EVIDENCE_SOURCE_SHA||env.QELLY_SCREEN_EVIDENCE_SHA||env.GITHUB_SHA;assert.match(source,/^[a-f0-9]{40}$/);
 assert.match(env.GITHUB_RUN_ID,/^[1-9][0-9]*$/);assert.match(env.GITHUB_RUN_ATTEMPT,/^[1-9][0-9]*$/);assert.ok(Number.isSafeInteger(Number(env.GITHUB_RUN_ID)));assert.ok(Number.isSafeInteger(Number(env.GITHUB_RUN_ATTEMPT)));
 assert.match(env.QELLY_EVIDENCE_GROUP,/^[a-z0-9][a-z0-9-]{0,59}$/);
 // Scheduled evidence is admitted only for the existing production Security Analysis workflow.
 if(env.GITHUB_EVENT_NAME==='schedule'){
  assert.equal(env.GITHUB_WORKFLOW,'Security Analysis');
  assert.equal(env.GITHUB_REF,'refs/heads/release/qelly-global-public-beta');
  assert.equal(source,env.GITHUB_SHA);
 }else assert.ok(['workflow_dispatch','push','pull_request'].includes(env.GITHUB_EVENT_NAME));
 return {repository:repo,source,run:Number(env.GITHUB_RUN_ID),attempt:Number(env.GITHUB_RUN_ATTEMPT),group:env.QELLY_EVIDENCE_GROUP};
}
export function safeName(name){assert.match(name,/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,199}$/);assert.ok(!name.includes('..'));return name;}
export function tagFor(id){return `ui-evidence-run-${id.run}-attempt-${id.attempt}-${id.source.slice(0,12)}-${id.group}`;}
export function assetRedirect(value){const u=new URL(value);assert.equal(u.protocol,'https:');assert.ok(['release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(u.hostname));assert.equal(u.port,'');assert.equal(u.username,'');assert.equal(u.password,'');return u;}
export function anonymousAssetDenied(status){return status===403||status===404;}
export function validateRelease(release,id){assert.equal(release.tag_name,tagFor(id));assert.equal(release.target_commitish,id.source);assert.equal(release.draft,false);assert.equal(release.prerelease,true);assert.ok(Number.isSafeInteger(release.id)&&release.id>0);return true;}
export function selectPatternAssets(assets,pattern){assert.equal(typeof pattern,'string');const wildcard=pattern.endsWith('*'),prefix=wildcard?pattern.slice(0,-1):pattern;safeName(prefix);assert.ok(!prefix.includes('*'));assert.equal(new Set(assets.map(x=>x.name)).size,assets.length);const matches=assets.filter(x=>x.name.endsWith('.zip')).filter(x=>wildcard?x.name.slice(0,-4).startsWith(prefix):x.name===prefix+'.zip');assert.ok(matches.length>0,'Required pattern evidence absent');assert.ok(matches.length<100);return matches.sort((a,b)=>a.name.localeCompare(b.name));}
const hash=b=>createHash('sha256').update(b).digest('hex');
async function fileHash(path){const h=createHash('sha256');for await(const chunk of createReadStream(path))h.update(chunk);return h.digest('hex');}
export const packageArchivePython=String.raw`import sys,zipfile,pathlib,hashlib,json,stat,glob,os,shutil
spec=json.loads(sys.argv[1]);manifest=json.loads(sys.argv[3]);files={};search=[]
allowed=[pathlib.Path(p).resolve() for p in spec['allowed']]
assert len(spec['paths'])>0
for pattern in spec['paths']:
 assert isinstance(pattern,str) and pattern and not pattern.startswith('!')
 assert '?' not in pattern and '[' not in pattern and '**' not in pattern
 prefix=pattern.split('*',1)[0]
 search_root=pathlib.Path(prefix).parent if '*' in pattern else pathlib.Path(pattern)
 if '*' not in pattern and not search_root.is_dir(): search_root=search_root.parent
 search_root=search_root.resolve();search.append(search_root)
 assert any(search_root==p or p in search_root.parents for p in allowed)
 for match in sorted(glob.glob(pattern)):
  p=pathlib.Path(match);assert not p.is_symlink()
  rows=sorted(p.rglob('*')) if p.is_dir() else [p]
  for row in rows:
   assert not row.is_symlink()
   if row.is_dir(): continue
   assert row.is_file()
   absolute=row.resolve();assert any(p==absolute or p in absolute.parents for p in allowed)
   if not spec['includeHidden'] and any(part.startswith('.') for part in row.relative_to(search_root).parts): continue
   files[str(absolute)]=absolute
root=pathlib.Path(os.path.commonpath([str(p) for p in search]))
if not files:
 print(json.dumps({'files':0,'empty':True}));sys.exit(0)
assert len(files)<=10000 and sum(p.stat().st_size for p in files.values())<=4000000000
def digest(path):
 h=hashlib.sha256()
 with path.open('rb') as f:
  for part in iter(lambda:f.read(1048576),b''): h.update(part)
 return h.hexdigest()
rows=sorted([(p.relative_to(root).as_posix(),p) for p in files.values()])
for name,p in rows:
 assert all(part not in ['', '.', '..'] for part in name.split('/')) and not name.startswith('/') and chr(92) not in name and ':' not in name
 assert name!='.qelly-evidence-manifest.json'
manifest['files']=[{'path':n,'bytes':p.stat().st_size,'sha256':digest(p)} for n,p in rows]
encoded=(json.dumps(manifest,sort_keys=True)+'\n').encode()
with zipfile.ZipFile(sys.argv[2],'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for name,p in rows:
  i=zipfile.ZipInfo(name,(1980,1,1,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;i.external_attr=0o100644<<16
  with p.open('rb') as f,z.open(i,'w') as target: shutil.copyfileobj(f,target,1048576)
 i=zipfile.ZipInfo('.qelly-evidence-manifest.json',(1980,1,1,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;i.external_attr=0o100644<<16;z.writestr(i,encoded)
print(json.dumps({'files':len(rows),'manifestSha256':hashlib.sha256(encoded).hexdigest()}))
`;
export const extractArchivePython=String.raw`import sys,zipfile,pathlib,stat,json,hashlib,os
dest=pathlib.Path(sys.argv[2]);expected=json.loads(sys.argv[3])
assert not dest.exists(), 'Refuse to merge or overwrite existing evidence'
with zipfile.ZipFile(sys.argv[1]) as z:
 rows=z.infolist();names=[r.filename for r in rows]
 assert 1<len(rows)<=10001 and len(names)==len(set(names))
 assert sum(r.file_size for r in rows)<=4000000000
 for r in rows:
  n=r.filename
  assert not n.startswith('/') and '\\' not in n and ':' not in n and all(p not in ['', '.', '..'] for p in n.split('/'))
  assert r.compress_type==zipfile.ZIP_DEFLATED and not (r.flag_bits&1) and not r.is_dir()
  assert stat.S_ISREG(r.external_attr>>16) and r.file_size<=4000000000
 assert names.count('.qelly-evidence-manifest.json')==1
 manifest=json.loads(z.read('.qelly-evidence-manifest.json'))
 assert set(manifest)==set(expected)|{'files'}
 for k,v in expected.items(): assert manifest[k]==v, k
 assert isinstance(manifest['files'],list) and 0<len(manifest['files'])<=10000
 listed=[r['path'] for r in manifest['files']]
 assert len(set(listed))==len(listed) and set(listed)==set(names)-{'.qelly-evidence-manifest.json'}
 for row in manifest['files']:
  assert set(row)=={'path','bytes','sha256'}
  data=z.read(row['path']);assert len(data)==row['bytes'] and hashlib.sha256(data).hexdigest()==row['sha256']
 # All metadata, paths, decompression/CRC and hashes pass before creating destination.
 dest.parent.mkdir(parents=True,exist_ok=True)
 assert dest.parent.resolve()==dest.parent.absolute(), 'Symlinked destination ancestors forbidden'
 dest.mkdir()
 for row in manifest['files']:
  path=dest/row['path'];path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(z.read(row['path']))
 print(json.dumps({'files':len(listed),'manifestSha256':hashlib.sha256(z.read('.qelly-evidence-manifest.json')).hexdigest()}))
`;
async function run(){
 const [mode,nameArg,pathArg]=process.argv.slice(2);assert.ok(['upload','download'].includes(mode));const pattern=process.env.QELLY_EVIDENCE_PATTERN||'',name=pattern?'pattern-selection':safeName(nameArg),id=identity(process.env);assert.ok(pathArg);assert.ok(process.env.GH_TOKEN);assert.ok(process.env.RUNNER_TEMP);assert.ok(process.env.GITHUB_WORKSPACE);assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),id.source,'Only exact checked-out source may publish or verify evidence');
 const event=JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH,'utf8'));if(event.pull_request){assert.equal(id.source,event.pull_request.head.sha);if(mode==='upload')assert.equal(event.pull_request.head.repo.full_name,repo,'External pull requests cannot publish private evidence');}else assert.equal(id.source,process.env.GITHUB_SHA);
 const base=`https://api.github.com/repos/${repo}`,headers={authorization:'Bearer '+process.env.GH_TOKEN,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},tag=tagFor(id),assetName=name+'.zip';
 const scratch=await mkdtemp(join(process.env.RUNNER_TEMP,'private-evidence-')),zipPath=join(scratch,'bundle.zip');
 const get=async(path,allow404=false)=>{const response=await fetch(base+path,{headers,signal:AbortSignal.timeout(60000)});if(response.status===404&&allow404)return null;assert.equal(response.status,200,path);return response.json();};
 assert.equal((await get('')).private,true,'Private evidence requires a private repository');
 const mutate=async(url,options,label)=>{const r=await fetch(url,{...options,signal:AbortSignal.timeout(180000)}),raw=await r.text();await writeFile(join(scratch,label+'-raw.json'),JSON.stringify({status:r.status,responseText:raw})+'\n');console.log('QELLY_PRIVATE_EVIDENCE_MUTATION '+JSON.stringify({operation:label,status:r.status,responseText:raw}));assert.equal(r.status,201,'Stop after any rejected/ambiguous write; do not replay');return JSON.parse(raw);};
 let release=await get('/releases/tags/'+encodeURIComponent(tag),mode==='upload');
 if(pattern){assert.equal(mode,'download');assert.equal(nameArg,'');validateRelease(release,id);const assets=await get('/releases/'+release.id+'/assets?per_page=100');assert.ok(assets.length<100);const matches=selectPatternAssets(assets,pattern);for(const asset of matches){const selected=asset.name.slice(0,-4),destination=matches.length===1?resolve(pathArg):join(resolve(pathArg),safeName(selected));console.log(execFileSync('node',[process.argv[1],'download',selected,destination],{encoding:'utf8',maxBuffer:2000000,env:{...process.env,QELLY_EVIDENCE_PATTERN:''}}).trim());}console.log('QELLY_PRIVATE_PATTERN_DOWNLOAD '+JSON.stringify({...id,pattern,matches:matches.map(x=>x.name),layout:matches.length===1?'direct':'separate-named-directories',productionAccepted:false}));return;}
 if(mode==='upload'){
  const workspace=await realpath(process.env.GITHUB_WORKSPACE),temp=await realpath(process.env.RUNNER_TEMP),paths=pathArg.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(x=>resolve(x)),root=JSON.stringify({paths,allowed:[workspace,temp],includeHidden:process.env.QELLY_EVIDENCE_INCLUDE_HIDDEN==='true'});assert.ok(['true','false',undefined].includes(process.env.QELLY_EVIDENCE_INCLUDE_HIDDEN));assert.ok(['error','warn','ignore',undefined].includes(process.env.QELLY_EVIDENCE_IF_EMPTY));
  const packageCode=packageArchivePython;
  const packed=JSON.parse(execFileSync('python3',['-c',packageCode,root,zipPath,JSON.stringify({schema:'qelly.private-evidence-bundle/2.0',...id,name,productionAccepted:false})],{encoding:'utf8',maxBuffer:1000000}));if(packed.empty){assert.ok(['warn','ignore'].includes(process.env.QELLY_EVIDENCE_IF_EMPTY),'Required evidence input is empty');console.log('QELLY_PRIVATE_EVIDENCE_EMPTY '+JSON.stringify({...id,name,ifEmpty:process.env.QELLY_EVIDENCE_IF_EMPTY}));return;}const size=(await stat(zipPath)).size;assert.ok(size>0&&size<maxBytes);const digest=await fileHash(zipPath);
  if(!release)release=await mutate(base+'/releases',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({tag_name:tag,target_commitish:id.source,name:'Private UI evidence '+id.run+' / '+id.group,body:'Verification evidence only. No product release or production acceptance is asserted.',draft:false,prerelease:true,make_latest:'false',generate_release_notes:false})},'create-release');
  validateRelease(release,id);const assets=await get('/releases/'+release.id+'/assets?per_page=100');assert.ok(assets.length<100,'Stop before asset pagination is needed');assert.ok(!assets.some(x=>x.name===assetName),'Never overwrite or replay an evidence upload');
  const url=new URL(release.upload_url.replace(/\{.*$/,''));assert.equal(url.origin,'https://uploads.github.com');assert.equal(url.pathname,`/repos/${repo}/releases/${release.id}/assets`);assert.equal(url.username,'');assert.equal(url.password,'');url.searchParams.set('name',assetName);
  const asset=await mutate(url,{method:'POST',headers:{...headers,'content-type':'application/zip','content-length':String(size)},body:createReadStream(zipPath),duplex:'half'},'upload-asset');assert.equal(asset.state,'uploaded');assert.equal(asset.size,size);assert.equal(asset.digest,'sha256:'+digest);
  console.log('QELLY_PRIVATE_EVIDENCE_UPLOAD '+JSON.stringify({...id,name,releaseId:release.id,assetId:asset.id,bytes:size,sha256:digest,...packed,productionAccepted:false}));
 }else{
  validateRelease(release,id);const ref=await get('/git/ref/tags/'+encodeURIComponent(tag));assert.equal(ref.object.type,'commit');assert.equal(ref.object.sha,id.source);const assets=await get('/releases/'+release.id+'/assets?per_page=100');assert.ok(assets.length<100);const matches=assets.filter(x=>x.name===assetName);assert.equal(matches.length,1);const asset=matches[0];assert.equal(asset.state,'uploaded');assert.equal(asset.content_type,'application/zip');assert.ok(asset.size>0&&asset.size<maxBytes);assert.match(asset.digest,/^sha256:[a-f0-9]{64}$/);
  const r=await fetch(base+'/releases/assets/'+asset.id,{headers:{...headers,accept:'application/octet-stream'},redirect:'manual',signal:AbortSignal.timeout(60000)});let response=r;if(r.status!==200){assert.equal(r.status,302);response=await fetch(assetRedirect(r.headers.get('location')),{redirect:'error',signal:AbortSignal.timeout(180000)});assert.equal(response.status,200);}const handle=await import('node:fs/promises').then(fs=>fs.open(zipPath,'wx'));let length=0;try{for await(const chunk of response.body){length+=chunk.length;assert.ok(length<=asset.size);let at=0;while(at<chunk.length){const w=await handle.write(chunk,at,chunk.length-at);assert.ok(w.bytesWritten>0);at+=w.bytesWritten;}}}finally{await handle.close();}assert.equal(length,asset.size);const digest=await fileHash(zipPath);assert.equal('sha256:'+digest,asset.digest);
  const destination=resolve(pathArg),workspace=await realpath(process.env.GITHUB_WORKSPACE),temp=await realpath(process.env.RUNNER_TEMP);assert.ok([workspace,temp].some(p=>destination.startsWith(p+sep)),'Evidence destination must be inside the cloud workspace or runner temp');
  const extractCode=extractArchivePython;
  const verified=JSON.parse(execFileSync('python3',['-c',extractCode,zipPath,destination,JSON.stringify({schema:'qelly.private-evidence-bundle/2.0',...id,name,productionAccepted:false})],{encoding:'utf8',maxBuffer:1000000}));const anonymous=await fetch(base+'/releases/assets/'+asset.id,{headers:{accept:'application/octet-stream'},redirect:'manual',signal:AbortSignal.timeout(60000)});await anonymous.body?.cancel();assert.ok(anonymousAssetDenied(anonymous.status),'Private release asset must deny anonymous retrieval');
  console.log('QELLY_PRIVATE_EVIDENCE_DOWNLOAD '+JSON.stringify({...id,name,releaseId:release.id,assetId:asset.id,bytes:length,sha256:digest,...verified,anonymousDenied:true,productionAccepted:false}));
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await run();
