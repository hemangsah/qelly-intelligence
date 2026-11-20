import assert from 'node:assert/strict';import {readFile,writeFile,appendFile,mkdir,realpath} from 'node:fs/promises';import {join,resolve,sep,basename} from 'node:path';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import {brotliCompressSync,brotliDecompressSync,constants} from 'node:zlib';import {pathToFileURL} from 'node:url';import {safeName} from './qelly-private-evidence-transport.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
export function encodeReceiptBundle(bytes){
 assert.ok(Buffer.isBuffer(bytes));assert.ok(bytes.length>0&&bytes.length<=200000,'Receipt bytes exceed the qualified limit');JSON.parse(bytes.toString('utf8'));
 const compressed=brotliCompressSync(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:6}});assert.ok(compressed.length<=201000);const encoded='br1:'+compressed.toString('base64');assert.ok(Buffer.byteLength(encoded)<=270000);const parts=[0,1,2].map(i=>encoded.slice(i*90000,(i+1)*90000));return{parts,sha256:hash(bytes)};
}
export function decodeReceiptBundle(parts,sha256){
 assert.ok(Array.isArray(parts)&&parts.length===3);for(const part of parts){assert.equal(typeof part,'string');assert.ok(Buffer.byteLength(part)<=90000);}
 const value=parts.join('');assert.ok(value.startsWith('br1:'),'Receipt encoding is unqualified');assert.match(sha256||'',/^[a-f0-9]{64}$/);const encoded=value.slice(4);assert.match(encoded,/^[A-Za-z0-9+/]+={0,2}$/);const compressed=Buffer.from(encoded,'base64');assert.equal(compressed.toString('base64'),encoded);assert.ok(compressed.length<=201000);const bytes=brotliDecompressSync(compressed,{maxOutputLength:200000});assert.ok(bytes.length>0&&bytes.length<=200000);assert.equal(hash(bytes),sha256);JSON.parse(bytes.toString('utf8'));return bytes;
}
async function main(){
const mode=process.argv[2],root=process.env.RUNNER_TEMP,source=process.env.QELLY_EVIDENCE_SOURCE_SHA||process.env.QELLY_SCREEN_EVIDENCE_SHA||process.env.GITHUB_SHA;assert.ok(root);assert.match(source,/^[a-f0-9]{40}$/);const file=join(root,'qelly-independent-receipt-bundle.json');
if(mode==='collect'){
 const name=safeName(process.env.RECEIPT_NAME),path=await realpath(resolve(process.env.RECEIPT_PATH)),allowed=await realpath(root);assert.ok(path.startsWith(allowed+sep));const bytes=await readFile(path);assert.ok(bytes.length>0&&bytes.length<200000);assert.ok(JSON.parse(bytes));
 let data;try{data=JSON.parse(await readFile(file));}catch(e){if(e.code!=='ENOENT')throw e;data={source,run:process.env.GITHUB_RUN_ID,attempt:process.env.GITHUB_RUN_ATTEMPT,rows:[]};}assert.equal(data.source,source);assert.equal(data.run,process.env.GITHUB_RUN_ID);assert.equal(data.attempt,process.env.GITHUB_RUN_ATTEMPT);assert.ok(!data.rows.some(x=>x.name===name));data.rows.push({name,filename:safeName(basename(path)),sha256:hash(bytes),base64:bytes.toString('base64')});await writeFile(file,JSON.stringify(data));
}else if(mode==='export'){
 const bytes=await readFile(file),data=JSON.parse(bytes);assert.equal(data.rows.length,15);assert.equal(data.source,source);const packed=encodeReceiptBundle(bytes);for(let i=0;i<3;i++)await appendFile(process.env.GITHUB_OUTPUT,'receipt_bundle_'+i+'='+packed.parts[i]+'\n');await appendFile(process.env.GITHUB_OUTPUT,'receipt_bundle_sha='+packed.sha256+'\n');console.log('QELLY_PRIVATE_READ_ONLY_PUBLICATION '+JSON.stringify({source,run:data.run,attempt:data.attempt,receipts:data.rows.length,bundleSha256:packed.sha256,bytes:bytes.length,encoding:'br1-chunked',environmentChunks:3,maxEnvironmentValueBytes:Math.max(...packed.parts.map(p=>Buffer.byteLength(p))),productionAccepted:false}));
}else if(mode==='publish'){
 const bytes=decodeReceiptBundle([0,1,2].map(i=>process.env['RECEIPT_BUNDLE_'+i]),process.env.RECEIPT_BUNDLE_SHA);const data=JSON.parse(bytes);assert.equal(data.source,source);assert.equal(data.run,process.env.GITHUB_RUN_ID);assert.equal(data.attempt,process.env.GITHUB_RUN_ATTEMPT);assert.equal(data.rows.length,15);assert.equal(new Set(data.rows.map(x=>x.name)).size,15);
 for(const row of data.rows){safeName(row.name);safeName(row.filename);const b=Buffer.from(row.base64,'base64');assert.equal(hash(b),row.sha256);assert.ok(JSON.parse(b));}
 for(const row of data.rows){const dir=join(root,'verified-receipts',row.name);await mkdir(dir,{recursive:true});const path=join(dir,row.filename);await writeFile(path,Buffer.from(row.base64,'base64'));const out=execFileSync('node',['scripts/qelly-private-evidence-transport.mjs','upload',row.name,path],{encoding:'utf8',maxBuffer:2000000,env:{...process.env,QELLY_EVIDENCE_GROUP:'verified-receipts'}});console.log(out.trim());}
}else throw Error('Unknown receipt operation');

}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await main();
