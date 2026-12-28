'use client';
import {LocalLabel} from '@/components/LocalLabel';
import {useState} from 'react';
import Link from 'next/link';
import {formatLkrPrice,type PublicListing} from '@property-book/contracts';
import {BottomNav} from './TopBar';
import {AreaMap} from './AreaPin';

export function ExploreMapClient({listings}:{listings:PublicListing[]}){
 const [selected,choose]=useState(''),[district,area]=useState('');
 const [center,setCenter]=useState<number[]>(),[radius,range]=useState(5);
 const [message,report]=useState('');
 const pins=listings.flatMap(item=>{
   const point=item.attributes?.summary?.['Exact location']||item.attributes?.summary?.['Approximate location'];
   if(!point||district&&district!==item.district_id)return [];
   const [lat,lng]=point.split(',').map(Number);
   if(!(lat>=5.8&&lat<=10&&lng>=79.4&&lng<=82))return [];
   const distance=center?Math.hypot((lat-center[0])*111,(lng-center[1])*111*Math.cos(lat*Math.PI/180)):0;
   return distance<=radius?[{item,point,distance}]:[];
 }).sort((a,b)=>a.distance-b.distance);
 const current=pins.find(p=>p.item.id===selected)||pins[0];
 return <main className="pb-narrow page-pad col gap-3">
 <Link href="/">Back to listings</Link><h1 className="section-title">Explore by area</h1>
 <p>Only listings with a shared map pin appear here. Distances are estimates.</p>
 <label>District<select className="field" value={district} onChange={e=>area(e.target.value)}><option value=""><LocalLabel text={"All districts"}/></option>
 {Array.from(new Set(listings.map(l=>l.district_id))).map(d=><option key={d} value={d}>{d}</option>)}</select></label>
 <div className="row gap-2 wrap"><button type="button" className="btn" onClick={()=>{
 if(center){setCenter(undefined);return}
 if(!navigator.geolocation)return report('Location is unavailable on this device.');
 navigator.geolocation.getCurrentPosition(p=>{setCenter([p.coords.latitude,p.coords.longitude]);report('')},()=>report('Could not access your location. Choose a district instead.'));
 }}>{center?'Clear location':'Near me'}</button>
 {center&&[1,2,5,10,20].map(n=><button key={n} className={'chip '+(radius===n?'on':'')} onClick={()=>range(n)}>{n} km</button>)}</div>
 {message&&<p role="status">{message}</p>}
 {current?<><AreaMap point={current.point}/><Link className="btn btn-primary" href={'/listings/'+current.item.slug}>View {current.item.title}</Link>
 <div className="menu">{pins.map(({item,distance})=><button key={item.id} className="menu-row" aria-pressed={item.id===current.item.id} onClick={()=>choose(item.id)}>
 <span className="grow">{item.title} · {item.public_location_label}{center?' · '+distance.toFixed(1)+' km':''}</span><strong>{formatLkrPrice(item.price_minor)}</strong></button>)}</div></>:<p>No mapped listings here yet. Try a wider area or browse all listings.</p>}
 <BottomNav/></main>
}
