// Small, bounded smoke run against only the isolated local server.
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:'+(process.env.PB_CANDIDATE==='1'?'3130':'3100');
const list=await (await fetch(origin+'/api/v1/listings')).json();
const item=list.items.find(i=>i.public_code.startsWith('TEST-'))??list.items[0];
assert.ok(item,'No local listings available.');
for(const path of ['/','/search','/listings/'+encodeURIComponent(item.slug)]){
 const times=[];
 await Promise.all(Array.from({length:4},async()=>{
  for(let i=0;i<6;i++){
    const start=performance.now();
    const res=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(15000)});
    assert.equal(res.status,200);
    assert.ok((await res.text()).includes('Property Book'));
    times.push(Math.ceil(performance.now()-start));
  }
 }));
 times.sort((a,b)=>a-b);
 console.log(path.startsWith('/listings/')?'detail':path,times.length,'responses, median ms',times[11],'p95 ms',times[22]);
}
