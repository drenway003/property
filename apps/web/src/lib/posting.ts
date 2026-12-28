export const purposes = {rent:'Rent',buy:'Sale',lease:'Lease',sharing:'Room sharing'};
export type Purpose = keyof typeof purposes;
export const categories: Record<Purpose,string[]> = {
  rent:['house','apartment','room','annex','land','commercial'],
  buy:['house','apartment','land','commercial'],
  lease:['house','apartment','room','annex','land','commercial'],
  sharing:['bed_space','private_room','boarding_house']
};
export const periods = {rent:'month',buy:'total',lease:'lease_total',sharing:'person_month'};
export const fields = {
  bedrooms:'Bedrooms',bathrooms:'Bathrooms',parking_spots:'Parking spaces',
  land_perches:'Land area (perches)',floor_area_sqft:'Floor area (sq ft)',
  beds_total:'Total beds',beds_available:'Available beds'
};
export function fieldsFor(category:string): (keyof typeof fields)[] {
  if(categories.sharing.includes(category)) return ['beds_total','beds_available','bathrooms'];
  if(category==='land') return ['land_perches'];
  if(category==='commercial') return ['floor_area_sqft','parking_spots','bathrooms'];
  if(category==='room') return ['bathrooms','floor_area_sqft'];
  return ['bedrooms','bathrooms','floor_area_sqft','parking_spots',...(category==='house'?['land_perches' as const]:[])];
}
export function mustHave(category:string,key:string){
 if(['house','apartment','annex'].includes(category))return ['bedrooms','bathrooms'].includes(key);
 if(category==='room')return key==='bathrooms';
 if(category==='commercial')return key==='floor_area_sqft';
 if(category==='land')return key==='land_perches';
 return categories.sharing.includes(category)&&key.startsWith('beds_');
}
export function completeSpecs(category:string,values:Record<string,unknown>,editing=false){
 return fieldsFor(category).every(k=>!mustHave(category,k)||(values[k]!=null&&Number.isFinite(Number(values[k]))&&Number(values[k])>=(editing&&k==='beds_available'?0:k==='land_perches'?0.01:1)));
}
export function parsePost(b:Record<string,unknown>,editing=false,catalog?:{id:string;enabled:boolean;listing_types:string[]}[]) {
  if(!b || !Object.hasOwn(purposes,String(b.listing_type))) return null;
  const type=b.listing_type as Purpose;
  const category=String(b.category_id);
  if(!categories[type].includes(category)&&!(type!=='sharing'&&catalog?.some(c=>c.id===category&&c.enabled&&c.listing_types.includes(type))))return null;
  const price=Number(String(b.price_rupees).replaceAll(',',''))*100;
  const title=String(b.title||'').trim(), area=String(b.public_location_label||'').trim();
  if(!Number.isSafeInteger(price)||price<=0||title.length<5||title.length>120||!area||area.length>100||
    !b.district_id||!/^[a-z0-9_-]+$/.test(String(b.district_id)))return null;
  const specs:Record<string,number>={};
  for(const key of fieldsFor(category)){
    if(b[key]==null||b[key]==='')continue;
    const n=Number(b[key]);
    if(!Number.isFinite(n)||n<0||n>500000||(key!=='land_perches'&&!Number.isInteger(n)))return null;
    specs[key]=n;
  }
  if(!completeSpecs(category,specs,editing))return null;
  if(category==='land'&&!specs.land_perches || category==='commercial'&&!specs.floor_area_sqft ||
     type==='sharing'&&(specs.beds_available==null||(!editing&&!specs.beds_available)||!specs.beds_total||specs.beds_available>specs.beds_total))return null;
  return {title,listing_type:type,category_id:category,district_id:String(b.district_id),price_minor:price,
    public_location_label:area,description:String(b.description||'').trim().slice(0,4000),
    price_period:periods[type],sharing_subtype:type==='sharing'?category:null,
    deposit_text:type==='buy'?null:String(b.deposit_text||'').slice(0,80),
    negotiable:b.negotiable===true,allow_call:b.allow_call===true,allow_whatsapp:b.allow_whatsapp===true,
    attributes:type==='sharing'?{included:String(b.included||'').slice(0,240).split(',').map(i=>i.trim()).filter(Boolean),house_rules:String(b.rules||'').slice(0,240)}:{},...specs};
}
