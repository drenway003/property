'use client';
import Script from 'next/script';
import {useEffect,useRef,useState} from 'react';
type Widget={render:(el:HTMLElement,opts:Record<string,unknown>)=>string;remove:(id:string)=>void};
export function Challenge({onCode}:{onCode:(s:string)=>void}){
 const key=process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
 const div=useRef<HTMLDivElement>(null);
 const [ready,start]=useState(false),[failed,fail]=useState(false);
 useEffect(()=>{
   const api=(window as Window & {turnstile?:Widget}).turnstile;
   if(!ready||!api||!div.current||!key)return;
   const id=api.render(div.current,{sitekey:key,size:'flexible',callback:onCode,'expired-callback':()=>onCode(''),'error-callback':()=>{onCode('');fail(true)}});
   return ()=>api.remove(id);
 },[key,ready,onCode]);
 if(!key)return null;
 return <div><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={()=>start(true)} onError={()=>fail(true)}/><div ref={div}/>{failed&&<p role="alert">Security check unavailable. Reload and retry.</p>}</div>
}
