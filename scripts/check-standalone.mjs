import assert from 'node:assert/strict';
const base='http://127.0.0.1:3130';
const response = await fetch(base+'/post');
assert.equal(response.status,200);
const html=await response.text();
const paths = new Set(Array.from(html.matchAll(/(?:src|href)="([^"]+?\.(?:js|css|woff2))"/g),m=>m[1]));
assert.ok(paths.size>0);
for(const path of paths){
  const url=new URL(path,base);
  assert.equal(url.origin,base);
  const res=await fetch(url);
  assert.equal(res.status,200,path);
  assert.ok((await res.arrayBuffer()).byteLength>0);
}
console.log('Standalone /post and',paths.size,'assets passed');
const live=await fetch(base+'/api/v1/health');
assert.equal(live.status,200);
const ready=await fetch(base+'/api/v1/health?ready=1');
assert.equal(ready.status,503);
assert.equal((await ready.json()).ready,false);
console.log('Isolated liveness and readiness passed');
