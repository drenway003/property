import {test} from 'node:test';
import assert from 'node:assert/strict';
import {schema,details,denied} from '../apps/web/src/lib/terms.ts';
test('Shop contract, optional charges and server-calculated advance',()=>{
 const shop={subtype:'Shop',months:'12',advanceMonths:'6',power:'Three-phase',WaterBill:'Fixed monthly fee'};
 assert.throws(()=>details('rent','commercial',shop),/Water monthly fee/);
 const {summary,answers}=details('rent','commercial',{...shop,WaterFee:'1000',bogus:'x'}, {},75000);
 assert.equal(summary['Advance amount'],'LKR 450,000');
 assert.equal(answers.bogus,undefined);
 assert.throws(()=>details('rent','house',{minimum:14,months:12}));
});
test('Lease and land prices use distinct calculations',()=>{
 assert.equal(details('lease','commercial',{months:36,subtype:'Office'},{},2400000).summary['Monthly equivalent'],'LKR 66,666.67');
 assert.equal(details('buy','land',{}, {},10000000,20).summary['Price per perch'],'LKR 500,000');
 assert.equal(schema('buy','land').some(f=>f.key==='WaterBill'),false);
});
test('Form visibility, extra fields and eligibility are enforced',()=>{
 const rule={hidden:['power'],required:['months'],extra:['Shop note']};
 assert.throws(()=>details('rent','commercial',{},rule));
 const {answers}=details('rent','commercial',{subtype:'Shop',advanceMonths:0,power:'Solar',months:6,'custom_Shop note':'Example'},rule);
 assert.equal(answers.power,undefined);assert.equal(answers['custom_Shop note'],'Example');
 assert.ok(denied({access:'business'},{business:false}));
 assert.equal(denied({access:'business'},{business:true}),'');
});

test('Location precision needs explicit opt-in',()=>{
 const point={lat:'7.290571',lng:'80.633726'};
 const coarse=details('rent','room',point);
 assert.equal(coarse.summary['Approximate location'],'7.29, 80.63');
 assert.ok(!JSON.stringify(coarse).includes('7.290571'));
 assert.equal(details('rent','room',{...point,publishExact:'yes'}).summary['Exact location'],'7.290571, 80.633726');
 assert.throws(()=>details('rent','room',{...point,lat:0}));
});
test('Commercial, sharing and lease essentials cannot be omitted',()=>{
 for(const [purpose,category] of [['rent','commercial'],['lease','house'],['sharing','bed_space']]){
  assert.throws(()=>details(purpose,category,{}));
 }
});
