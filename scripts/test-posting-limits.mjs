import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
try{
await db.exec(`
 create table profiles(id int primary key,account_state text,business_status text,user_verification_status text,user_verified_until timestamptz);
 create table platform_settings(id int,platform_mode text,listing_expiry_days int,free_personal_quota int,free_business_quota int);
 create table categories(id text,enabled boolean,listing_types text[]);
 create table districts(id text,enabled boolean);
 create table listings(id int primary key, owner_profile_id int, listing_type text,category_id text,district_id text,status text,expires_at timestamptz);
 create table listing_media(listing_id int,exif_stripped boolean,moderation_status text);
 insert into profiles values (1,'active','none','unverified',null);
 insert into platform_settings values (1,'FREE',45,3,10);
 insert into categories values ('land',true,array['buy']);
 insert into districts values ('kandy',true);
 insert into listings select i,1,'buy','land','kandy','draft',null from generate_series(1,11)i;
 insert into listing_media select id,true,'pending' from listings cross join generate_series(1,3);
`);
const sql=readFileSync('db/migrations/0010_review_guards.sql','utf8').split('create or replace function public.guard_photo_count')[0];
await db.exec(sql);
const submit=i=>db.query("update listings set status='pending_review' where id=$1",[i]);
await db.exec('update platform_settings set require_nic=true');
await assert.rejects(submit(1),/Identity review/);
await db.exec("update platform_settings set require_nic=false;update profiles set account_state='suspended'");
await assert.rejects(submit(1),/no rows/);
await db.exec("update profiles set account_state='active';update categories set enabled=false");
await assert.rejects(submit(1),/unavailable/);
await db.exec("update categories set enabled=true;update listing_media set exif_stripped=false where listing_id=1");
await assert.rejects(submit(1),/3 to 15/);
await db.exec("update listing_media set exif_stripped=true");
for(let i=1;i<=3;i++)await submit(i);
await assert.rejects(submit(4),/listing limit/);
await db.exec("update profiles set business_status='approved'");
for(let i=4;i<=10;i++)await submit(i);
await assert.rejects(submit(11),/listing limit/);
console.log('PASS isolated SQL trigger tests for NIC, account restriction, category, photos, personal and business quota boundaries');
}finally{await db.close()}
