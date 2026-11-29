import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_LOCAL_FILE_BYTES,MAX_CSV_CHARACTERS,MAX_SOURCE_CHARACTERS,boundedSourceName,csvLimitError} from '../apps/web/public/assets/routes/import-center-input-contract.mjs';

test('preserve both existing file and staging bounds',()=>{
 assert.equal(MAX_LOCAL_FILE_BYTES,2097152);
 assert.equal(MAX_CSV_CHARACTERS,200000);
 assert.equal(MAX_SOURCE_CHARACTERS,120);
});
test('reject empty and whitespace-only text',()=>{
 for(const value of ['', '   ', '\n\t'])assert.match(csvLimitError(value),/Enter CSV text/);
});
test('accept exact ASCII text limit and reject one beyond',()=>{
 assert.equal(csvLimitError('x'.repeat(200000)),null);
 assert.match(csvLimitError('x'.repeat(200001)),/200,000-character/);
});
test('count Unicode code points rather than UTF-16 units for CSV',()=>{
 assert.equal(csvLimitError('😀'.repeat(200000)),null);
 assert.match(csvLimitError('😀'.repeat(200001)),/200,000-character/);
 assert.match(csvLimitError('😀'.repeat(199999)+'ab'),/200,000-character/);
});
test('preserve short source names and bound longer names',()=>{
 assert.equal(boundedSourceName('watchlist.csv'),'watchlist.csv');
 assert.equal(boundedSourceName(''),'local-import.csv');
 assert.equal(boundedSourceName('x'.repeat(125)+'.csv'),'x'.repeat(120));
});
test('avoid splitting Unicode pairs at the staging service boundary',()=>{
 assert.equal(boundedSourceName('x'.repeat(119)+'😀.csv'),'x'.repeat(119));
 assert.equal(boundedSourceName('😀'.repeat(61)).length,120);
 assert.equal(boundedSourceName('😀'.repeat(61)),'😀'.repeat(60));
});
