'use client';
import {LocalLabel} from '@/components/LocalLabel';
import {useState} from 'react';
import type {Answers} from '@/lib/terms';

function PointMap({lat,lng,move}:{lat:number;lng:number;move?:(lat:number,lng:number)=>void}){
 const [z,zoom]=useState(move?16:14);
 const [failed,error]=useState(false);
 const scale=256*2**z;
 const x=scale*(lng+180)/360,y=scale*(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2;
 const tiles=[];
 for(let i=Math.floor((x-300)/256);i<=Math.floor((x+300)/256);i++){
   for(let j=Math.floor((y-180)/256);j<=Math.floor((y+180)/256);j++){
    const url='https://tile.openstreetmap.org/'+z+'/'+i+'/'+j+'.png';
    tiles.push(<image key={url} href={url} x={i*256-x+300} y={j*256-y+180} width="256" height="256" onError={()=>error(true)}/>);
   }
 }
 function offset(dx:number,dy:number){
   move?.(Math.atan(Math.sinh(Math.PI*(1-2*(y+dy)/scale)))*180/Math.PI,(x+dx)*360/scale-180);
 }
 return <div className="col gap-2">
 <svg width="100%" viewBox="0 0 600 360" role={move?'application':'img'} aria-label={move?'Select location on map. Arrow keys move the pin.':'Property location'} tabIndex={move?0:undefined}
 onKeyDown={e=>{if(move&&e.key.startsWith('Arrow')){e.preventDefault();offset(e.key==='ArrowRight'?24:e.key==='ArrowLeft'?-24:0,e.key==='ArrowDown'?24:e.key==='ArrowUp'?-24:0)}}}
 onClick={e=>{if(!move)return;const m=e.currentTarget.getScreenCTM();if(!m)return;const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());offset(pt.x-300,pt.y-180)}}>
 {tiles}<path d="M300 180 Q278 154 278 142 A22 22 0 1 1 322 142 Q322 154 300 180" fill="var(--c-primary)" stroke="var(--c-surface)" strokeWidth="3"/><circle cx="300" cy="142" r="8" fill="var(--c-surface)"/></svg>
 <div className="row between wrap gap-1"><a className="xs" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
 <button type="button" className="chip" disabled={z<=8} onClick={()=>{error(false);zoom(z-1)}}><LocalLabel text={"Zoom out"}/></button>
 <button type="button" className="chip" disabled={z>=19} onClick={()=>{error(false);zoom(z+1)}}><LocalLabel text={"Zoom in"}/></button></div>
 {failed&&<p role="status">Some map tiles are unavailable. Check the coordinates before posting.</p>}
 </div>
}
export function AreaMap({point}:{point:string}){
 const [lat,lng]=point.split(',').map(Number);
 if(!(lat>=5.8&&lat<=10&&lng>=79.4&&lng<=82))return null;
 return <div className="col gap-1"><PointMap lat={lat} lng={lng}/>
 <a className="sm" href={'https://www.openstreetmap.org/?mlat='+lat+'&mlon='+lng+'#map=17/'+lat+'/'+lng} target="_blank" rel="noreferrer"><LocalLabel text={"View area on OpenStreetMap"}/></a></div>
}
export function AreaPin({values,set}:{values:Answers;set:(v:Answers)=>void}){
 const [msg,report]=useState('');
 const [coords,enter]=useState('');
 const move=(lat:number,lng:number)=>{
   if(!(lat>=5.8&&lat<=10&&lng>=79.4&&lng<=82)){report('Choose a point within Sri Lanka.');return}
   report('');set({...values,lat:lat.toFixed(6),lng:lng.toFixed(6)});
 };
 return <details className="card pad"><summary className="bold"><LocalLabel text={"Map pin · optional"}/></summary>
 <p>Tap the map to place the pin. By default, only the approximate area is saved. Map tiles come from OpenStreetMap.</p>
 <div className="row gap-2 wrap">{Object.entries({Kandy:[7.29,80.64],Colombo:[6.93,79.86]}).map(([name,[lat,lng]])=><button type="button" key={name} className="chip" onClick={()=>move(lat,lng)}>{name}</button>)}
 <button type="button" className="chip" onClick={()=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>move(p.coords.latitude,p.coords.longitude),()=>report('Location unavailable. Choose an area manually.'),{enableHighAccuracy:true,timeout:10000}):report('Choose an area manually.')}><LocalLabel text={"Use my location"}/></button></div>
 <label><LocalLabel text={"Latitude, longitude"}/><input className="field" value={coords} onChange={e=>enter(e.target.value)} placeholder="7.290571, 80.633726"/></label>
 <button type="button" className="btn" onClick={()=>{const [a,b]=coords.trim().split(/[, ]+/).map(Number);move(a,b)}}><LocalLabel text={"Place pin"}/></button>
 {values.lat&&<><PointMap lat={+values.lat} lng={+values.lng} move={move}/>
 <p>Pin at {values.lat}, {values.lng}</p>
 <label><input type="checkbox" checked={values.publishExact==='yes'} onChange={e=>set({...values,publishExact:e.target.checked?'yes':''})}/> <LocalLabel text={"Publish this exact pin to everyone"}/></label>
 <p className="sm">{values.publishExact==='yes'?'Anyone can see this precise location. Only share it with the owner’s permission.':'Public area: '+Number(values.lat).toFixed(2)+', '+Number(values.lng).toFixed(2)}</p>
 <button type="button" className="chip" onClick={()=>{enter('');set({...values,lat:'',lng:'',publishExact:''})}}><LocalLabel text={"Remove pin"}/></button></>}
 {msg&&<p role="status">{msg}</p>}</details>
}
