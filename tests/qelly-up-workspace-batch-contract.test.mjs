import test from 'node:test';
import assert from 'node:assert/strict';
import {expectedContextKeys,validateBatchReport,validateScreenshotNames} from '../scripts/qelly-up-workspace-batch-contract.mjs';

const head='a'.repeat(40);
const setup=(count=8)=>{
 const options={head,count,writeField:'writes',folder:'test',prefix:'import'};
 const results=expectedContextKeys(count).map(key=>{
  const [route,appearance,width]=key.split('/');
  return {route,appearance,width:Number(width),writes:0};
 });
 return {options,report:{status:'passed',sourceSha:head,productionAccepted:false,results}};
};
test('accept exact 8 and 16 context matrices',()=>{
 for(const count of [8,16]){
  const {options,report}=setup(count);
  validateBatchReport(report,options);
 }
});
for(const [label,mutate] of [
 ['failed status',r=>r.status='failed'],
 ['wrong head',r=>r.sourceSha='b'.repeat(40)],
 ['false production claim',r=>r.productionAccepted=true],
 ['missing state',r=>r.results.pop()],
 ['duplicate state',r=>r.results[0]=r.results[1]],
 ['forwarded write',r=>r.results[0].writes=1],
 ['missing write counter',r=>delete r.results[0].writes],
 ['wrong appearance',r=>r.results[0].appearance='system'],
 ['wrong width',r=>r.results[0].width=321],
]){
 test('reject '+label,()=>{const {options,report}=setup();mutate(report);assert.throws(()=>validateBatchReport(report,options));});
}
test('reject incorrect route identity',()=>{const {options,report}=setup(16);report.results[0].route='about-qelly';assert.throws(()=>validateBatchReport(report,options));});
for(const count of [8,16]){
 test('require exact image names '+count,()=>{
  const {options,report}=setup(count);
  const names=report.results.map(row=>(count===16?row.route:options.prefix)+'-'+row.appearance+'-'+row.width+'.png');
  validateScreenshotNames(names,options);
  for(const changed of [names.slice(1),[...names,'failed.png'],[...names.slice(1),names[1]],[...names.slice(1),'unknown.png']]){
   assert.throws(()=>validateScreenshotNames(changed,options));
  }
 });
}
