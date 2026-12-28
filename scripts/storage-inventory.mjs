import {createRequire} from 'node:module';
import {createClient} from '@supabase/supabase-js';
import {getR2Config} from '../apps/web/src/lib/r2.ts';
const cfg=getR2Config(),env=process.env;
const {S3Client,ListObjectsV2Command}=createRequire(import.meta.url)('@aws-sdk/client-s3');
if(cfg.accountId!=='3f3cbb6e6d634add51e2115550a1a157'||new URL(env.SUPABASE_URL).hostname!=='splilaiowqucsdmdvdld.supabase.co')throw Error('Wrong project');
const db=createClient(env.SUPABASE_URL,env.SUPABASE_SECRET_KEY);
const s3=new S3Client({region:'auto',endpoint:'https://'+cfg.accountId+'.r2.cloudflarestorage.com',forcePathStyle:true,credentials:{accessKeyId:cfg.accessKeyId,secretAccessKey:cfg.secretAccessKey}});
async function scan(t,fields){
 const r=await db.from(t).select(fields,{count:'exact'});
 if(r.error||r.count!==r.data.length)throw Error('Incomplete inventory '+t);
 return r.data;
}
const active=await scan('listing_media','object_key'),old=await scan('retired_media','owner_id,object_key,bucket'),edits=await scan('listing_revisions','snapshot,review_status'),docs=await scan('private_documents','object_key');
const used=new Set([...active,...docs].map(x=>x.object_key));
for(const r of edits)if(r.snapshot?.photo)used.add(r.snapshot.photo.object_key);
console.log('DB references',used.size,'retired',old.length);
for(const Bucket of Object.values(cfg.buckets)){
 let token;
 const stats={total:0,referenced:0,retired:0,unknown:0,other:0};
 do{
 const page=await s3.send(new ListObjectsV2Command({Bucket,ContinuationToken:token}));
 for(const {Key} of page.Contents||[]){
 stats.total++;
 if(!Key.startsWith('processed/')){stats.other++;continue}
 if(used.has(Key)){stats.referenced++;continue}
 const match=old.find(x=>x.object_key===Key&&x.bucket===Bucket&&Key.startsWith('processed/'+x.owner_id+'/'));
 if(!match){stats.unknown++;continue}
 stats.retired++;

 }
 token=page.NextContinuationToken;
 }while(token);
 console.log(Bucket,stats);
}