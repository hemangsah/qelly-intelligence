// Presentation preflight mirrors ImportRequest without modifying the server contract.
export const MAX_LOCAL_FILE_BYTES=2*1024*1024;
export const MAX_CSV_CHARACTERS=200000;
export const MAX_SOURCE_CHARACTERS=120;
export function boundedSourceName(value){
 const name=String(value||'local-import.csv');
 // The staging service truncates with String.slice(0,120), so cap UTF-16
 // units and never split a surrogate pair. Display the actual submitted name.
 return name.slice(0,MAX_SOURCE_CHARACTERS).replace(/[\uD800-\uDBFF]$/,'')||'local-import.csv';
}
export function csvLimitError(text){
 if(!text.trim())return 'Enter CSV text before previewing or staging.';
 if(text.length<=MAX_CSV_CHARACTERS)return null;
 if(text.length>MAX_CSV_CHARACTERS*2)return 'CSV text exceeds the 200,000-character staging limit.';
 let count=0;
 for(const character of text)if(++count>MAX_CSV_CHARACTERS)return 'CSV text exceeds the 200,000-character staging limit.';
 return null;
}
