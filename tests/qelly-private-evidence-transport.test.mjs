import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,writeFile,readFile,access} from 'node:fs/promises';
import {tmpdir,platform} from 'node:os';
import {join} from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import {identity,safeName,tagFor,assetRedirect,anonymousAssetDenied,validateRelease,extractArchivePython,packageArchivePython,selectPatternAssets} from '../scripts/qelly-private-evidence-transport.mjs';
const env={GITHUB_REPOSITORY:'hemangsah/qelly-intelligence',GITHUB_SHA:'a'.repeat(40),GITHUB_RUN_ID:'123',GITHUB_RUN_ATTEMPT:'2',QELLY_EVIDENCE_GROUP:'assurance-candidate',GITHUB_EVENT_NAME:'workflow_dispatch'},id=identity(env);
test('source/run/attempt/group identity gives a deterministic non-product tag',()=>assert.equal(tagFor(id),'ui-evidence-run-123-attempt-2-aaaaaaaaaaaa-assurance-candidate'));
for(const [key,value] of [['GITHUB_REPOSITORY','other/public'],['GITHUB_SHA','x'.repeat(40)],['GITHUB_RUN_ID','0'],['GITHUB_RUN_ATTEMPT','1.5'],['QELLY_EVIDENCE_GROUP','../other'],['GITHUB_EVENT_NAME','pull_request_target']])test('reject invalid identity '+key,()=>assert.throws(()=>identity({...env,[key]:value})));
for(const name of ['../escape','a/b','a\\b','a..b','-x','a:b'])test('reject unsafe bundle name '+name,()=>assert.throws(()=>safeName(name)));
test('accept bounded evidence filename',()=>assert.equal(safeName('qelly-candidate-abc.123'),'qelly-candidate-abc.123'));
for(const value of ['http://release-assets.githubusercontent.com/x','https://evil.example/x','https://user:pass@release-assets.githubusercontent.com/x','https://release-assets.githubusercontent.com:444/x'])test('reject credential or foreign redirect '+value,()=>assert.throws(()=>assetRedirect(value)));
test('accept allowlisted HTTPS asset redirect without credentials',()=>assert.equal(assetRedirect('https://release-assets.githubusercontent.com/x?signature=not-real').hostname,'release-assets.githubusercontent.com'));
test('anonymous private-release proof accepts only explicit GitHub denial statuses',()=>{for(const status of[403,404])assert.equal(anonymousAssetDenied(status),true,status);for(const status of[200,201,204,301,302,401,429,500])assert.equal(anonymousAssetDenied(status),false,status);});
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

import{encodeReceiptBundle,decodeReceiptBundle}from'../scripts/qelly-private-evidence-receipts.mjs';
import{createHash,randomBytes}from'node:crypto';
import{brotliCompressSync}from'node:zlib';
const receiptFixture=Buffer.from(JSON.stringify({source:'a'.repeat(40),run:'123',attempt:'2',rows:Array.from({length:15},(_,i)=>({name:'receipt-'+i,base64:Buffer.from(JSON.stringify({source:'a'.repeat(40),checks:Array.from({length:250},(_,j)=>({name:'check-'+j,passed:true}))})).toString('base64')}))}));
const largeEntropyFixture=Buffer.from(JSON.stringify({value:randomBytes(140000).toString('base64')}));
test('all fifteen large receipts round-trip through bounded environment chunks',()=>{assert.ok(receiptFixture.length>131072&&receiptFixture.length<=200000);const p=encodeReceiptBundle(receiptFixture);assert.equal(p.parts.length,3);assert.ok(p.parts.every(x=>Buffer.byteLength(x)<=90000));assert.deepEqual(decodeReceiptBundle(p.parts,p.sha256),receiptFixture);});
test('incompressible valid receipt JSON is preserved across multiple bounded values',()=>{assert.ok(largeEntropyFixture.length<=200000);const p=encodeReceiptBundle(largeEntropyFixture);assert.ok(p.parts[1].length>0);assert.deepEqual(decodeReceiptBundle(p.parts,p.sha256),largeEntropyFixture);});
test('receipt codec rejects old uncompressed format and a wrong hash',()=>{assert.throws(()=>decodeReceiptBundle([receiptFixture.toString('base64'),'',''],createHash('sha256').update(receiptFixture).digest('hex')));const p=encodeReceiptBundle(receiptFixture);assert.throws(()=>decodeReceiptBundle(p.parts,'0'.repeat(64)));});
test('receipt codec rejects oversized plaintext',()=>assert.throws(()=>encodeReceiptBundle(Buffer.from(JSON.stringify({value:'a'.repeat(200001)})))));
test('receipt codec bounds decompression before parsing',()=>{const b=Buffer.from(JSON.stringify({value:'a'.repeat(210000)}));assert.throws(()=>decodeReceiptBundle(['br1:'+brotliCompressSync(b).toString('base64'),'',''],createHash('sha256').update(b).digest('hex')));});
test('receipt codec rejects malformed compression and base64',()=>{assert.throws(()=>decodeReceiptBundle(['br1:AAAA','',''],'0'.repeat(64)));assert.throws(()=>decodeReceiptBundle(['br1:%%%','',''],'0'.repeat(64)));});
test('receipt codec rejects missing, reordered, oversized and corrupted chunks',()=>{const p=encodeReceiptBundle(largeEntropyFixture);assert.throws(()=>decodeReceiptBundle(p.parts.slice(0,2),p.sha256));assert.throws(()=>decodeReceiptBundle([p.parts[1],p.parts[0],p.parts[2]],p.sha256));assert.throws(()=>decodeReceiptBundle([p.parts[0],'',p.parts[2]],p.sha256));assert.throws(()=>decodeReceiptBundle(['x'.repeat(90001),'',''],p.sha256));const changed=[...p.parts];changed[0]=changed[0].slice(0,-1)+(changed[0].endsWith('A')?'B':'A');assert.throws(()=>decodeReceiptBundle(changed,p.sha256));});

test('Linux reproduces the old receipt environment failure and starts bash with bounded chunks',{skip:platform()!=='linux'},()=>{
 const failed=spawnSync('/bin/bash',['-c','exit 0'],{env:{...process.env,LEGACY_RECEIPT_BUNDLE:receiptFixture.toString('base64')},encoding:'utf8'});assert.equal(failed.error?.code,'E2BIG');
 const code="const c=await import(process.env.CODEC_URL);const b=c.decodeReceiptBundle([0,1,2].map(i=>process.env['RECEIPT_BUNDLE_'+i]),process.env.RECEIPT_BUNDLE_SHA);console.log(b.length)";
 for(const input of[receiptFixture,Buffer.from(JSON.stringify({value:randomBytes(140000).toString('base64')}))]){const p=encodeReceiptBundle(input);const env={...process.env,QELLY_CODEC_CHECK:code,CODEC_URL:new URL('../scripts/qelly-private-evidence-receipts.mjs',import.meta.url).href,RECEIPT_BUNDLE_SHA:p.sha256};for(let i=0;i<3;i++)env['RECEIPT_BUNDLE_'+i]=p.parts[i];const child=spawnSync('/bin/bash',['-c','exec node --input-type=module -e "$QELLY_CODEC_CHECK"'],{env,encoding:'utf8',timeout:10000,maxBuffer:10000});assert.equal(child.error,undefined);assert.equal(child.status,0,child.stderr);assert.equal(Number(child.stdout.trim()),input.length);}
});


// Scheduled security evidence must retain exact production source identity.
const scheduled={...env,GITHUB_EVENT_NAME:'schedule',GITHUB_WORKFLOW:'Security Analysis',GITHUB_REF:'refs/heads/release/qelly-global-public-beta'};
test('scheduled production security transport retains the same immutable identity',()=>assert.deepEqual(identity(scheduled),id));
for(const [key,value] of [['GITHUB_WORKFLOW','Browser E2E'],['GITHUB_REF','refs/heads/main'],['QELLY_EVIDENCE_SOURCE_SHA','b'.repeat(40)],['GITHUB_WORKFLOW',undefined],['GITHUB_REF',undefined]])test('reject scheduled security identity mismatch '+key+' '+value,()=>assert.throws(()=>identity({...scheduled,[key]:value})));
