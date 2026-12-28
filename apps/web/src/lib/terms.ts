export type Rule={closed?:boolean;access?:'all'|'business'|'verified';hidden?:string[];required?:string[];extra?:string[];order?:string[];subtypes?:string[]};
export type Rules=Record<string,Rule>;
export type Answers=Record<string,string>;
export type Field={key:string;label:string;kind:string;options?:string[];section:string;when?:[string,string]};
export const names=(c:string)=>c==='commercial'?['Shop','Office','Warehouse','Showroom','Factory','Restaurant','Commercial building']:c==='land'?['Residential','Commercial','Agricultural','Industrial','Mixed use']:c==='house'?['Detached','Semi-detached','Villa','Townhouse']:[];
export function formRule(rules:Rules,t:string,c:string,raw:unknown):Rule{
 const key=t+'/'+c,base=rules[key]||{};
 const subtype=String((raw as Answers)?.subtype||'');
 const sub=(base.subtypes||names(c)).includes(subtype)?rules[key+'/'+subtype]:undefined;
 if(!sub)return base;
 return {...sub,subtypes:base.subtypes,closed:base.closed||sub.closed,access:base.access&&base.access!=='all'?base.access:sub.access,hidden:sub.hidden?.filter(x=>x!=='subtype')};
}
export function schema(t:string,c:string,rule:Rule={}){
 const all:Field[]=[];
 let section='Property';
 const add=(key:string,label:string,kind='text',when?:[string,string])=>all.push({key,label,kind,section,when,options:kind.includes('|')?kind.split('|'):undefined});
 const yes=(s:string)=>s.split('|').forEach(x=>add(x.toLowerCase().replaceAll(' ','_'),x,'Yes|No'));
 const sale=t==='buy',lease=t==='lease',share=t==='sharing',land=c==='land',shop=c==='commercial';
 const sub=rule.subtypes??names(c);
 if(sub.length)add('subtype','Property subtype',[...sub,'Other'].join('|'));
 add('landmark','Nearby landmark');add('road','Distance to main road (m)','number');
 if(land||shop){add('frontage','Road frontage (ft)','number');add('roadWidth','Road width (ft)','number')}
 if(land){add('terrain','Terrain','Flat|Sloping|Mixed');add('flood','Flood history (seller declaration)','Reported|None reported|Unknown');yes('Survey plan')}
 if(shop){add('level','Floor number or ground floor');yes('Loading access|Signboard permission|Roller shutter')}
 if(!land&&!shop){
   add('furniture','Furnishing level','Furnished|Semi-furnished|Unfurnished');
   yes('Attached bathroom|Kitchen|Air conditioning|Separate entrance');
   if(c==='house')yes('Garden|Boundary wall|Gate|Living room');
   if(c==='apartment'){add('level','Apartment floor','integer');yes('Lift|Security|Shared facilities')}
 }
 if(sale){
   add('deedType','Deed type');yes('Bank loan eligibility');
   if(!land){add('age','Building age (years)','integer');add('floors','Number of floors','integer');add('condition','Property condition','New|Good|Needs renovation');add('occupancy','Occupancy','Vacant|Occupied')}
 }
 section='Agreement';
 if(!sale){
   add('start','Available from','date');
   add('months',lease?'Lease duration (months)':'Agreement duration (months)','positive');
   add('minimum','Minimum stay (months)','positive');
   add('securityDeposit','Refundable deposit (LKR)','number');
   if(t==='rent')add('advanceMonths','Advance in months','number');
   if(lease){add('payment','Payment method','Full advance|Monthly|Quarterly|Yearly|Instalments');yes('Renewal option|Subleasing|Written agreement');add('responsibility','Maintenance responsibility','Owner|Tenant|Shared');add('termination','Early termination conditions')}
   if(!land&&!shop){add('occupants','Maximum occupants','positive');yes('Pets allowed|Smoking allowed|Cooking allowed')}
 }
 add('commission','Agent commission (LKR)','number');
 if(share){add('includedExtras','Other included utilities');add('basis','Sharing price basis','Per person|Per room');yes('Meals included|Washing machine|Refrigerator|Study table|Cupboard');add('entry','Entry and closing times');add('visitor','Visitor policy');add('houseRules','House rules')}
 section='Utilities';
 add('supply','Water supply','National water|Well|Both|Unavailable');
 add('power','Electricity connection','Single-phase|Three-phase|Solar|Unavailable');
 if(!sale)for(const k of ['Water','Electricity','Internet','Gas']){
   add(k+'Bill',k+' bill','Included|Separate meter|Shared bill|Fixed monthly fee|Tenant responsibility|Unavailable');
   add(k+'Fee',k+' monthly fee (LKR)','positive',[k+'Bill','Fixed monthly fee']);
 }
 if(!land){add('maintenance','Maintenance (LKR per month)','number');yes('Garbage collection|Hot water');add('backup','Backup power','Generator|Solar|Battery|None')}
 if(!land){
   section='Parking';
   add('parking','Parking arrangement','None|Private|Shared');
   if(share||c==='room')add('cars','Car spaces','integer');
   add('motorcycles','Motorcycle spaces','integer');add('bicycles','Bicycle spaces','integer');
   add('cover','Parking cover','Covered|Uncovered|Both');
   yes('Visitor parking|EV charging');
   if(shop)yes('Large vehicle access');
   add('parkingBill','Parking charge','Included|Paid');add('parkingFee','Parking fee (LKR per month)','positive',['parkingBill','Paid']);
 }
 section='Additional details';
 for(const label of rule.extra||[])add('custom_'+label,label);
 const order=rule.order||[];
 const rank=(k:string)=>order.includes(k)?order.indexOf(k):999;
 return all.filter(f=>!rule.hidden?.includes(f.key)&&(!f.when||!rule.hidden?.includes(f.when[0]))).sort((a,b)=>rank(a.key)-rank(b.key));
}
export function visible(f:Field,v:Answers){return (!f.when||v[f.when[0]]===f.when[1])&&!(f.section==='Parking'&&f.key!=='parking'&&v.parking==='None')}
export function requiredTerm(t:string,c:string,key:string,rule?:Rule){
 return rule?.required?.includes(key)|| (t==='lease'&&key==='months')||(c==='commercial'&&(key==='subtype'||(t==='rent'&&['months','advanceMonths'].includes(key))))||(t==='sharing'&&key==='basis');
}
export function details(t:string,c:string,raw:unknown,rule:Rule={},price=0,area=0){
 const v=(raw||{}) as Answers,answers:Answers={},summary:Answers={};
 for(const f of schema(t,c,rule)){
   if(!visible(f,v))continue;
   const s=String(v[f.key]??'').trim();
   if(!s){if(f.when||requiredTerm(t,c,f.key,rule))throw Error('Enter '+f.label);continue}
   if(s.length>180||f.options&&!f.options.includes(s)||f.kind==='date'&&!/^\d{4}-\d\d-\d\d$/.test(s)||
    ['positive','integer','number'].includes(f.kind)&&(!/^\d{1,10}(\.\d{1,2})?$/.test(s)||f.kind!=='number'&&!Number.isInteger(+s)||f.kind==='positive'&&+s<=0))throw Error('Check '+f.label);
   answers[f.key]=s;summary[f.label]=s;
 }
 if(answers.supply==='Unavailable'&&answers.WaterBill&&!['Unavailable'].includes(answers.WaterBill))throw Error('Check water supply and billing.');
 if(+answers.minimum>+answers.months)throw Error('Minimum stay exceeds agreement duration.');
 const money=(n:number)=>'LKR '+n.toLocaleString('en-US',{maximumFractionDigits:2});
 if(t==='lease'&&answers.months)summary['Monthly equivalent']=money(price/+answers.months);
 if(answers.advanceMonths)summary['Advance amount']=money(price*+answers.advanceMonths);
 if(c==='land'&&t==='buy'&&area)summary['Price per perch']=money(price/area);
 if(v.lat||v.lng){
  const lat=Number(v.lat),lng=Number(v.lng);
  if(!(lat>=5.8&&lat<=10&&lng>=79.4&&lng<=82))throw Error('Select a location in Sri Lanka.');
  const exact=v.publishExact==='yes';
  if(exact)answers.publishExact='yes';
  answers.lat=lat.toFixed(exact?6:2);answers.lng=lng.toFixed(exact?6:2);
  summary[exact?'Exact location':'Approximate location']=answers.lat+', '+answers.lng;
 }
 return {answers,summary,search:Object.values(summary).join(' ')};
}
export function denied(rule:Rule,user:{business:boolean;verified:boolean}){
 return rule.closed?'Posting is closed for this selection.':rule.access==='business'&&!user.business?'An approved business account is required.':rule.access==='verified'&&!user.verified?'Verification is required.':'';
}
