// Bounded read-only sample. Do not stress a shared free-tier instance.
import assert from 'node:assert/strict';
const site='https://book.staginternational.co';
const response=await fetch(site+'/api/v1/listings');
const listing=(await response.json()).items.find(item=>item.id.startsWith('22222222-2222-4222-8222-22222222220'));
assert.ok(listing);
const paths=['/','/search','/listings/'+encodeURIComponent(listing.slug),'/api/v1/listings'];
for(const concurrency of [1,2,4]){
 const times=[];
 await Promise.all(Array.from({length:concurrency},async(_,worker)=>{
  for(let i=0;i<4;i++){
    const start=performance.now();
    const result=await fetch(site+paths[(worker+i)%4],{signal:AbortSignal.timeout(30000)});
    assert.equal(result.status,200);
    assert.ok((await result.arrayBuffer()).byteLength>100);
    times.push(Math.round(performance.now()-start));
  }
 }));
 times.sort((a,b)=>a-b);
 console.log(JSON.stringify({concurrency,requests:times.length,medianMs:times[Math.floor(times.length/2)],maxMs:times.at(-1)}));
}
