import assert from 'node:assert/strict';

const widths=[1440,768,390,320],appearances=['dark','light'];
export function expectedContextKeys(count){
 assert.ok(count===8||count===16,'unsupported context count');
 const routes=count===16?['alert-center','notification-center']:[''];
 return routes.flatMap(route=>appearances.flatMap(appearance=>widths.map(width=>[route,appearance,width].join('/')))).sort();
}
export function validateBatchReport(report,{head,count,writeField,folder}){
 assert.equal(report.status,'passed',folder);
 assert.equal(report.sourceSha,head,folder);
 assert.equal(report.productionAccepted,false,folder);
 assert.equal(report.results.length,count,folder);
 const actual=report.results.map(row=>{
  assert.equal(row[writeField],0,folder+' forwarded writes');
  return [count===16?row.route:'',row.appearance,row.width].join('/');
 }).sort();
 assert.deepEqual(actual,expectedContextKeys(count),folder+' context matrix');
}
export function validateScreenshotNames(names,{count,prefix,folder}){
 const expected=expectedContextKeys(count).map(key=>{
  const [route,appearance,width]=key.split('/');
  return (count===16?route:prefix)+'-'+appearance+'-'+width+'.png';
 }).sort();
 assert.deepEqual([...names].sort(),expected,folder+' exact screenshot matrix');
}
