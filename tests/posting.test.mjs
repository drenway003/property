import test from 'node:test';
import assert from 'node:assert/strict';
import {categories,parsePost,periods} from '../apps/web/src/lib/posting.ts';
const draft={bedrooms:2,bathrooms:1,title:'Example property',district_id:'kandy',public_location_label:'Test area',price_rupees:1234,land_perches:10,floor_area_sqft:800,beds_available:1,beds_total:3};
for(const [purpose,allowed] of Object.entries(categories)){
 test('Category rules and price period for '+purpose,()=>{
  for(const category of new Set(Object.values(categories).flat())){
    const post=parsePost({...draft,listing_type:purpose,category_id:category});
    assert.equal(Boolean(post),allowed.includes(category));
    if(post){assert.equal(post.price_period,periods[purpose]);assert.equal(post.price_minor,123400)}
  }
 });
}
test('No invalid inventory, negative prices, missing land size or unknown types',()=>{
 for(const [listing_type,category_id,change] of [['sharing','bed_space',{beds_available:4}],['buy','land',{land_perches:0}],['rent','house',{price_rupees:-1}],['unknown','house',{}]]){
   assert.equal(parsePost({...draft,listing_type,category_id,...change}),null);
 }
});

test('Sri Lankan residential essentials',()=>{
 for(const category of ['house','apartment','annex','room']){
  const p={...draft,listing_type:'rent',category_id:category};
  assert.equal(parsePost({...p,bathrooms:null}),null);
  if(category!=='room')assert.equal(parsePost({...p,bedrooms:null}),null);
 }
});
