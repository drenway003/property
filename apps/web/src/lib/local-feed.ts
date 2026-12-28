import {sandbox} from './sandbox';
import type {PublicListing} from '@property-book/contracts';

export function activeTestListings():PublicListing[]{
  if(process.env.NODE_ENV!=='development'&&process.env.PB_LOCAL_ONLY!=='true')return [];
  const result:PublicListing[]=[];
  for(const row of sandbox.listings.values()){
    if(row.status!=='active'||!row.published_at||Date.parse(String(row.expires_at))<=Date.now())continue;
    const owner=Array.from(sandbox.users.values()).find(p=>p.id===row.owner_profile_id);
    if(!owner)continue;
    const listing=row as unknown as PublicListing;
    const {id,public_code,slug,listing_type,category_id,district_id,title,description,price_minor,price_period,negotiable,deposit_text,
      bedrooms,bathrooms,parking_spots,land_perches,public_location_label,sharing_subtype,beds_total,beds_available,created_at,published_at}=listing;
    result.push({id,public_code,slug,listing_type,category_id,district_id,title,description,price_minor,price_period,negotiable,deposit_text,
      bedrooms,bathrooms,parking_spots,land_perches,public_location_label,sharing_subtype,beds_total,beds_available,created_at,published_at,
      city_id:null,currency:'LKR',furnishing:null,attributes:{...listing.attributes,photo_count:sandbox.images.get(id)?.size||0},
      public_lat:null,public_lng:null,allow_call:listing.allow_call&&owner.contact_visibility.call,
      allow_whatsapp:listing.allow_whatsapp&&owner.contact_visibility.whatsapp,property_verified:false,
      confirmed_at:listing.confirmed_at||created_at,advertiser_slug:owner.public_slug,advertiser_name:owner.display_name,
      advertiser_category:owner.advertiser_category,advertiser_verified:owner.verified,advertiser_is_business:owner.business,is_promoted:false});
  }
  return result.reverse();
}
