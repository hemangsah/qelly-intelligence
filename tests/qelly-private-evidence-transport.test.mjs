import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,writeFile,readFile,access} from 'node:fs/promises';
import {tmpdir,platform} from 'node:os';
import {join} from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import {identity,safeName,tagFor,assetRedirect,validateRelease,extractArchivePython,packageArchivePython,selectPatternAssets} from '../scripts/qelly-private-evidence-transport.mjs';
const env={GITHUB_REPOSITORY:'hemangsah/qelly-intelligence',GITHUB_SHA:'a'.repeat(40),GITHUB_RUN_ID:'123',GITHUB_RUN_ATTEMPT:'2',QELLY_EVIDENCE_GROUP:'assurance-candidate',GITHUB_EVENT_NAME:'workflow_dispatch'},id=identity(env);
test('source/run/attempt/group identity gives a deterministic non-product tag',()=>assert.equal(tagFor(id),'ui-evidence-run-123-attempt-2-aaaaaaaaaaaa-assurance-candidate'));
for(const [key,value] of [['GITHUB_REPOSITORY','other/public'],['GITHUB_SHA','x'.repeat(40)],['GITHUB_RUN_ID','0'],['GITHUB_RUN_ATTEMPT','1.5'],['QELLY_EVIDENCE_GROUP','../other'],['GITHUB_EVENT_NAME','pull_request_target']])test('reject invalid identity '+key,()=>assert.throws(()=>identity({...env,[key]:value})));
for(const name of ['../escape','a/b','a\\b','a..b','-x','a:b'])test('reject unsafe bundle name '+name,()=>assert.throws(()=>safeName(name)));
test('accept bounded evidence filename',()=>assert.equal(safeName('qelly-candidate-abc.123'),'qelly-candidate-abc.123'));
for(const value of ['http://release-assets.githubusercontent.com/x','https://evil.example/x','https://user:pass@release-assets.githubusercontent.com/x','https://release-assets.githubusercontent.com:444/x'])test('reject credential or foreign redirect '+value,()=>assert.throws(()=>assetRedirect(value)));
test('accept allowlisted HTTPS asset redirect without credentials',()=>assert.equal(assetRedirect('https://release-assets.githubusercontent.com/x?signature=not-real').hostname,'release-assets.githubusercontent.com'));
const release={id:123,tag_name:tagFor(id),target_commitish:id.source,draft:false,prerelease:true};
test('validate private evidence prerelease identity',()=>assert.equal(validateRelease(release,id),true));
for(const [key,value] of [['target_commitish','b'.repeat(40)],['draft',true],['prerelease',false],['tag_name','v1.0'],['id',0]])test('reject mismatched release '+key,()=>assert.throws(()=>validateRelease({...release,[key]:value},id)));
const expected={schema:'qelly.private-evidence-bundle/1.0',...id,name:'synthetic',productionAccepted:false};
const make=String.raw`import sys,zipfile,pathlib,json,hashlib,stat
case=sys.argv[2];manifest=json.loads(sys.argv[3]);data=b'proof';path='nested/evidence.txt'
manifest['files']=[{'path':path,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()}]
if case in ['source','run','attempt','group']: manifest[case]='wrong'
if case=='digest': manifest['files'][0]['sha256']='0'*64
if case=='length': manifest['files'][0]['bytes']=999
if case=='acceptance': manifest['productionAccepted']=True
if case=='manifest-extra': manifest['unsupported']=True
if case=='missing': manifest['files'].append({'path':'missing.txt','bytes':1,'sha256':'0'*64})
if case=='traversal': path='../escape.txt';manifest['files'][0]['path']=path
if case=='absolute': path='/escape.txt';manifest['files'][0]['path']=path
if case=='backslash': path='nested'+chr(92)+'escape.txt';manifest['files'][0]['path']=path
if case=='drive': path='C:/escape.txt';manifest['files'][0]['path']=path
with zipfile.ZipFile(sys.argv[1],'w') as z:
 i=zipfile.ZipInfo(path,(1980,1,1,0,0,0));i.compress_type=zipfile.ZIP_STORED if case=='compression' else zipfile.ZIP_DEFLATED;i.external_attr=((stat.S_IFLNK|0o777) if case=='symlink' else (stat.S_IFREG|0o644))<<16;z.writestr(i,data)
 i=zipfile.ZipInfo('.qelly-evidence-manifest.json',(1980,1,1,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;i.external_attr=(stat.S_IFREG|0o644)<<16;z.writestr(i,json.dumps(manifest))
 if case=='duplicate': z.writestr('nested/evidence.txt',data)
 if case=='extra': z.writestr('other.txt',b'x')
`;
test('cloud archive round-trip and 17 malformed/unsafe archives fail before extraction',{skip:platform()==='win32'},async()=>{
 const root=await mkdtemp(join(tmpdir(),'qelly-archive-test-'));
 for(const name of ['valid','source','run','attempt','group','digest','length','acceptance','manifest-extra','missing','traversal','absolute','backslash','drive','compression','symlink','duplicate','extra']){
  const zip=join(root,name+'.zip'),dest=join(root,name);execFileSync('python3',['-c',make,zip,name,JSON.stringify(expected)],{stdio:'pipe'});
  const result=spawnSync('python3',['-c',extractArchivePython,zip,dest,JSON.stringify(expected)],{encoding:'utf8'});
  if(name==='valid'){assert.equal(result.status,0,result.stderr);assert.equal(await readFile(join(dest,'nested/evidence.txt'),'utf8'),'proof');}
  else{assert.notEqual(result.status,0,name);assert.equal(await access(dest).then(()=>true,()=>false),false,name);}
 }
});

test('cloud packaging preserves single-directory and multiline LCA layouts, glob and hidden-file policy',{skip:platform()==='win32'},async()=>{
 const {mkdir}=await import('node:fs/promises');const root=await mkdtemp(join(tmpdir(),'qelly-package-test-'));await mkdir(join(root,'preview/a'),{recursive:true});await mkdir(join(root,'validation'));await writeFile(join(root,'preview/a/frame.txt'),'frame');await writeFile(join(root,'preview/a/.hidden.txt'),'hidden');await writeFile(join(root,'preview/SCREEN.zip'),'synthetic');await writeFile(join(root,'validation/report.json'),'{}');
 const cases=[
  {name:'single',paths:[join(root,'preview/a')],hidden:false,files:['frame.txt']},
  {name:'hidden',paths:[join(root,'preview/a')],hidden:true,files:['.hidden.txt','frame.txt']},
  {name:'multi',paths:[join(root,'preview/a'),join(root,'validation/report.json')],hidden:false,files:['preview/a/frame.txt','validation/report.json']},
  {name:'glob',paths:[join(root,'preview/SCREEN*.zip'),join(root,'preview/a')],hidden:false,files:['SCREEN.zip','a/frame.txt']}
 ];
 for(const row of cases){const zip=join(root,row.name+'.zip'),dest=join(root,'extract-'+row.name);const result=JSON.parse(execFileSync('python3',['-c',packageArchivePython,JSON.stringify({paths:row.paths,allowed:[root],includeHidden:row.hidden}),zip,JSON.stringify(expected)],{encoding:'utf8'}));assert.equal(result.files,row.files.length);const valid=spawnSync('python3',['-c',extractArchivePython,zip,dest,JSON.stringify(expected)],{encoding:'utf8'});assert.equal(valid.status,0,valid.stderr);for(const path of row.files)assert.equal(await access(join(dest,path)).then(()=>true,()=>false),true);}
 const empty=JSON.parse(execFileSync('python3',['-c',packageArchivePython,JSON.stringify({paths:[join(root,'absent*')],allowed:[root],includeHidden:false}),join(root,'empty.zip'),JSON.stringify(expected)],{encoding:'utf8'}));assert.equal(empty.empty,true);assert.equal(await access(join(root,'empty.zip')).then(()=>true,()=>false),false);
 for(const pattern of ['/etc/passwd',join(root,'**/frame.txt'),'!'+join(root,'preview/a')]){const invalid=spawnSync('python3',['-c',packageArchivePython,JSON.stringify({paths:[pattern],allowed:[root],includeHidden:false}),join(root,'bad.zip'),JSON.stringify(expected)],{encoding:'utf8'});assert.notEqual(invalid.status,0,pattern);}
});

test('bind PR evidence to the exact checked-out head instead of the synthetic merge commit',()=>assert.equal(identity({...env,GITHUB_SHA:'b'.repeat(40),QELLY_EVIDENCE_SOURCE_SHA:env.GITHUB_SHA}).source,env.GITHUB_SHA));
test('reject unsafe integer run identity',()=>assert.throws(()=>identity({...env,GITHUB_RUN_ID:'99999999999999999999'})));
const patternAssets=[{name:'qelly-fixture.zip'},{name:'qelly-fixture-second.zip'}];
test('an exact single pattern match preserves direct extraction layout',()=>assert.deepEqual(selectPatternAssets(patternAssets,'qelly-fixture').map(x=>x.name),['qelly-fixture.zip']));
test('multiple trailing-wildcard matches retain separately named bundle directories',()=>assert.deepEqual(selectPatternAssets(patternAssets,'qelly-fixture*').map(x=>x.name),['qelly-fixture-second.zip','qelly-fixture.zip']));
for(const p of ['*','qelly-*bad','../qelly*','qelly/?','absent*'])test('reject unsafe or missing artifact pattern '+p,()=>assert.throws(()=>selectPatternAssets(patternAssets,p)));
test('reject ambiguous duplicate bundle names',()=>assert.throws(()=>selectPatternAssets([patternAssets[0],patternAssets[0]],'qelly-fixture')));
