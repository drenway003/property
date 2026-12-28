import assert from 'node:assert/strict';
const origin='http://127.0.0.1:3130';
const health=await (await fetch(origin+'/api/v1/health')).json();
assert.equal(health.supabase.configured,false,'Isolated server required');
const {items}=await (await fetch(origin+'/api/v1/listings')).json();
const paths=['/','/search','/listings/'+encodeURIComponent(items[0].slug),'/api/v1/listings'];
for(const concurrency of [4,12,24]){
 const stats=paths.map(()=>[]);
 let errors=0;
 const start=performance.now();
 await Promise.all(Array.from({length:concurrency},async(_,worker)=>{
   for(let i=0;i<24;i++){
     const index=(worker+i)%paths.length, t=performance.now();
     try{
       const response=await fetch(origin+paths[index],{redirect:'error',signal:AbortSignal.timeout(20000)});
       const body=await response.text();
       assert.equal(response.status,200);
       assert.ok(index===3?JSON.parse(body).items.length:body.includes('Property Book'));
       stats[index].push(Math.round(performance.now()-t));
     }catch{errors++}
   }
 }));
 const p95=stats.map(s=>s.sort((a,b)=>a-b)[Math.ceil(.95*s.length)-1]);
 console.log(JSON.stringify({concurrency,requests:24*concurrency,errors,p95_ms:p95,requests_per_second:Math.round(24000*concurrency/(performance.now()-start))}));
 assert.equal(errors,0);
}