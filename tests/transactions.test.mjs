import test from 'node:test';
import assert from 'node:assert/strict';
import {categories,parsePost,periods} from '../apps/web/src/lib/posting.ts';
import {details} from '../apps/web/src/lib/terms.ts';
const specs={house:{bedrooms:3,bathrooms:1},apartment:{bedrooms:1,bathrooms:1},room:{bathrooms:1},annex:{bedrooms:1,bathrooms:1},commercial:{floor_area_sqft:850},land:{land_perches:12}};
for(const [type,options] of Object.entries(categories))for(const category of options){
 test(type+' '+category+' posting and required fields',()=>{
   const values=specs[category]??{beds_available:1,beds_total:3};
   const post={listing_type:type,category_id:category,...values,district_id:'kandy',title:'Test property',public_location_label:'Kandy',price_rupees:120000};
   const parsed=parsePost(post);
   assert.equal(parsed.price_period,periods[type]);
   assert.equal(parsed.price_minor,12000000);
   for(const key of [...Object.keys(values),'price_rupees','district_id','public_location_label'])
      assert.equal(parsePost({...post,[key]:undefined}),null,key);
   const required={};
   if(type==='lease')required.months='12';
   if(type==='sharing')required.basis='Per room';
   if(category==='commercial'){
     required.subtype='Shop';
     if(type==='rent')Object.assign(required,{months:'12',advanceMonths:'3'});
   }
   const submit=v=>details(type,category,v,{},120000,values.land_perches);
   for(const key of Object.keys(required))assert.throws(()=>submit({...required,[key]:undefined}),key);
   const result=submit({...required,lat:7.29,lng:80.63,publishExact:'yes'});
   assert.equal(result.answers.lat,'7.290000');
   if(type==='lease')assert.equal(result.summary['Monthly equivalent'],'LKR 10,000');
   if(category==='land'&&type==='buy')assert.equal(result.summary['Price per perch'],'LKR 10,000');
   if(type==='rent'&&category==='commercial')assert.equal(result.summary['Advance amount'],'LKR 360,000');
 });
}
