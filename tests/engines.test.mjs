import {runSelfTests} from '../assets/engines.js';
const results=runSelfTests();
for(const t of results) console.log(`${t.ok?'PASS':'FAIL'} — ${t.name}${t.error?`: ${t.error}`:''}`);
if(results.some(t=>!t.ok)) process.exit(1);
console.log(`\n${results.length} tests passed.`);
