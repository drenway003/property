'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {useAppState} from './AppState';
import {Challenge} from './Challenge';
import {usePostingOptions} from './usePostingOptions';
import {usePostText} from './PostLanguage';

function useText(){
 const {locale}=useAppState();
 return (en:string,si:string,ta:string)=>locale==='si'?si:locale==='ta'?ta:en;
}
async function send(url:string,data:object,method='POST'){
 const response=await fetch('/api/v1/'+url,{method,headers:{'Content-Type':'application/json','X-Requested-With':'PropertyBook'},body:JSON.stringify(data)});
 if(!response.ok)throw Error();
}
export function Recovery(){
 const t=useText();
 const [code,setCode]=useState(''),[attempt,reset]=useState(0),[state,set]=useState('');
 return <details className="card pad"><summary>{t('Lost your SIM?','\u0dc3\u0dd2\u0db8\u0dca \u0d9a\u0dcf\u0da9\u0dca\u0db4\u0dad \u0db1\u0dd0\u0dad\u0dd2 \u0dc0\u0dd4\u0dab\u0dcf\u0daf?','\u0b9a\u0bbf\u0bae\u0bcd \u0b85\u0b9f\u0bcd\u0b9f\u0bc8 \u0ba4\u0bca\u0bb2\u0bc8\u0ba8\u0bcd\u0ba4\u0bc1\u0bb5\u0bbf\u0b9f\u0bcd\u0b9f\u0ba4\u0bbe?')}</summary>
 <p>{t('Support will check your identity. This does not change your number.','\u0dc3\u0dc4\u0dcf\u0dba \u0d9a\u0dab\u0dca\u0da9\u0dcf\u0dba\u0db8 \u0d94\u0db6\u0d9c\u0dda \u0d85\u0db1\u0db1\u0dca\u200d\u0dba\u0dad\u0dcf\u0dc0 \u0dad\u0dc4\u0dc0\u0dd4\u0dbb\u0dd4 \u0d9a\u0dbb\u0db1\u0dd4 \u0d87\u0dad. \u0db8\u0dd9\u0db8 \u0d89\u0dbd\u0dca\u0dbd\u0dd3\u0db8\u0dd9\u0db1\u0dca \u0d85\u0d82\u0d9a\u0dba \u0dc0\u0dd9\u0db1\u0dc3\u0dca \u0db1\u0ddc\u0dc0\u0dda.','\u0b89\u0ba4\u0bb5\u0bbf\u0b95\u0bcd \u0b95\u0bc1\u0bb4\u0bc1 \u0b89\u0b99\u0bcd\u0b95\u0bb3\u0bcd \u0b85\u0b9f\u0bc8\u0baf\u0bbe\u0bb3\u0ba4\u0bcd\u0ba4\u0bc8\u0b9a\u0bcd \u0b9a\u0bb0\u0bbf\u0baa\u0bbe\u0bb0\u0bcd\u0b95\u0bcd\u0b95\u0bc1\u0bae\u0bcd. \u0b87\u0ba8\u0bcd\u0ba4\u0b95\u0bcd \u0b95\u0bcb\u0bb0\u0bbf\u0b95\u0bcd\u0b95\u0bc8 \u0b89\u0b99\u0bcd\u0b95\u0bb3\u0bcd \u0b8e\u0ba3\u0bcd\u0ba3\u0bc8 \u0bae\u0bbe\u0bb1\u0bcd\u0bb1\u0bbe\u0ba4\u0bc1.')}</p>
 <form className="col gap-2" onSubmit={async e=>{
   e.preventDefault();const form=e.currentTarget;set('busy');
   try{await send('recovery',{...Object.fromEntries(new FormData(form)),turnstile_token:code});form.reset();set('sent')}
   catch{set('error')}finally{reset(n=>n+1);setCode('')}
 }}>
 <label>{t('Registered mobile','\u0dbd\u0dd2\u0dba\u0dcf\u0db4\u0daf\u0dd2\u0d82\u0da0\u0dd2 \u0da2\u0d82\u0d9c\u0db8 \u0d85\u0d82\u0d9a\u0dba','\u0baa\u0ba4\u0bbf\u0bb5\u0bc1 \u0b9a\u0bc6\u0baf\u0bcd\u0ba4 \u0b95\u0bc8\u0baa\u0bc7\u0b9a\u0bbf \u0b8e\u0ba3\u0bcd')}<input type="tel" className="field" required name="registered" maxLength={16}/></label>
 <label>{t('Different callback number','\u0d87\u0db8\u0dad\u0dd2\u0dba \u0dc4\u0dd0\u0d9a\u0dd2 \u0dc0\u0dd9\u0db1\u0dad\u0dca \u0d85\u0d82\u0d9a\u0dba\u0d9a\u0dca','\u0ba4\u0bca\u0b9f\u0bb0\u0bcd\u0baa\u0bc1\u0b95\u0bca\u0bb3\u0bcd\u0bb3 \u0bb5\u0bc7\u0bb1\u0bca\u0bb0\u0bc1 \u0b8e\u0ba3\u0bcd')}<input type="tel" className="field" required name="callback" maxLength={16}/></label>
 <Challenge key={attempt} onCode={setCode}/>
 <button className="btn" disabled={state==='busy'}>{t('Request a callback','\u0d87\u0db8\u0dad\u0dd4\u0db8\u0d9a\u0dca \u0d89\u0dbd\u0dca\u0dbd\u0db1\u0dca\u0db1','\u0b85\u0bb4\u0bc8\u0baa\u0bcd\u0baa\u0bc8\u0b95\u0bcd \u0b95\u0bcb\u0bb0\u0bb5\u0bc1\u0bae\u0bcd')}</button>
 <p role="status">{state==='sent'?t('Request received','\u0d89\u0dbd\u0dca\u0dbd\u0dd3\u0db8 \u0dbd\u0dd0\u0db6\u0dd4\u0dab\u0dd2','\u0b95\u0bcb\u0bb0\u0bbf\u0b95\u0bcd\u0b95\u0bc8 \u0b95\u0bbf\u0b9f\u0bc8\u0ba4\u0bcd\u0ba4\u0ba4\u0bc1'):state==='error'?t('Check both numbers and retry.','\u0d85\u0d82\u0d9a \u0daf\u0dd9\u0d9a\u0db8 \u0db4\u0dbb\u0dd3\u0d9a\u0dca\u0dc2\u0dcf \u0d9a\u0dbb \u0db1\u0dd0\u0dc0\u0dad \u0d8b\u0dad\u0dca\u0dc3\u0dcf\u0dc4 \u0d9a\u0dbb\u0db1\u0dca\u0db1.','\u0b87\u0bb0\u0bc1 \u0b8e\u0ba3\u0bcd\u0b95\u0bb3\u0bc8\u0baf\u0bc1\u0bae\u0bcd \u0b9a\u0bb0\u0bbf\u0baa\u0bbe\u0bb0\u0bcd\u0ba4\u0bcd\u0ba4\u0bc1 \u0bae\u0bc0\u0ba3\u0bcd\u0b9f\u0bc1\u0bae\u0bcd \u0bae\u0bc1\u0baf\u0bb2\u0bb5\u0bc1\u0bae\u0bcd.'):''}</p>
 </form></details>
}
type Data={enabled:boolean;items:{id:string;name:string;alerts_enabled:boolean}[];alerts:{id:string;link_path:string;title:string;body:string}[]};
export function Searches(){
 const t=useText(),tr=usePostText(),options=usePostingOptions();
 const [data,set]=useState<Data>(),[message,report]=useState(''),[busy,wait]=useState(false);
 const error=t('Could not update searches. Check your filters and retry.','\u0dc3\u0dd9\u0dc0\u0dd4\u0db8\u0dca \u0dba\u0dcf\u0dc0\u0dad\u0dca\u0d9a\u0dcf\u0dbd\u0dd3\u0db1 \u0d9a\u0dc5 \u0db1\u0ddc\u0dc4\u0dd0\u0d9a. \u0db1\u0dd0\u0dc0\u0dad \u0d8b\u0dad\u0dca\u0dc3\u0dcf\u0dc4 \u0d9a\u0dbb\u0db1\u0dca\u0db1.','\u0ba4\u0bc7\u0b9f\u0bb2\u0bcd\u0b95\u0bb3\u0bc8\u0baa\u0bcd \u0baa\u0bc1\u0ba4\u0bc1\u0baa\u0bcd\u0baa\u0bbf\u0b95\u0bcd\u0b95 \u0bae\u0bc1\u0b9f\u0bbf\u0baf\u0bb5\u0bbf\u0bb2\u0bcd\u0bb2\u0bc8. \u0bae\u0bc0\u0ba3\u0bcd\u0b9f\u0bc1\u0bae\u0bcd \u0bae\u0bc1\u0baf\u0bb2\u0bb5\u0bc1\u0bae\u0bcd.');
 const load=async()=>{
   const r=await fetch('/api/v1/searches',{cache:'no-store'});
   if(!r.ok)throw Error();
   set(await r.json());
 };
 useEffect(()=>{load().catch(()=>report(error))},[error]);
 async function change(body:object,prefs=false){
   wait(true);report('');
   try{await send(prefs?'account/preferences':'searches',body,prefs?'PATCH':'POST');await load()}
   catch{report(error)}finally{wait(false)}
 }
 return <section className="card pad col gap-3">
 <h2 className="lg bold">{t('Saved searches','\u0dc3\u0dd4\u0dbb\u0dd0\u0d9a\u0dd2 \u0dc3\u0dd9\u0dc0\u0dd4\u0db8\u0dca','\u0b9a\u0bc7\u0bae\u0bbf\u0ba4\u0bcd\u0ba4 \u0ba4\u0bc7\u0b9f\u0bb2\u0bcd\u0b95\u0bb3\u0bcd')}</h2>
 {data&&<label><input type="checkbox" disabled={busy} checked={data.enabled} onChange={e=>change({notification_prefs:{alerts:e.target.checked}},true)}/> {t('Show new matches here','\u0db1\u0dc0 \u0d9c\u0dd0\u0dc5\u0db4\u0dd3\u0db8\u0dca \u0db8\u0dd9\u0dc4\u0dd2 \u0db4\u0dd9\u0db1\u0dca\u0dc0\u0db1\u0dca\u0db1','\u0baa\u0bc1\u0ba4\u0bbf\u0baf \u0baa\u0bca\u0bb0\u0bc1\u0ba4\u0bcd\u0ba4\u0b99\u0bcd\u0b95\u0bb3\u0bc8 \u0b87\u0b99\u0bcd\u0b95\u0bc7 \u0b95\u0bbe\u0b9f\u0bcd\u0b9f\u0bb5\u0bc1\u0bae\u0bcd')}</label>}
 <form className="col gap-2" onSubmit={e=>{e.preventDefault();void change({action:'save',...Object.fromEntries(new FormData(e.currentTarget))})}}>
 <label>{t('Title or town','\u0db8\u0dcf\u0dad\u0dd8\u0d9a\u0dcf\u0dc0 \u0dc4\u0ddd \u0db1\u0d9c\u0dbb\u0dba','\u0ba4\u0bb2\u0bc8\u0baa\u0bcd\u0baa\u0bc1 \u0b85\u0bb2\u0bcd\u0bb2\u0ba4\u0bc1 \u0ba8\u0b95\u0bb0\u0bae\u0bcd')}<input className="field" name="q" maxLength={80}/></label>
 <label>{tr('District')}<select className="field" name="district"><option value="">{t('Any district','\u0dc3\u0dd2\u0dba\u0dbd\u0dd4 \u0daf\u0dd2\u0dc3\u0dca\u0dad\u0dca\u200d\u0dbb\u0dd2\u0d9a\u0dca\u0d9a','\u0b8e\u0bb2\u0bcd\u0bb2\u0bbe \u0bae\u0bbe\u0bb5\u0b9f\u0bcd\u0b9f\u0b99\u0bcd\u0b95\u0bb3\u0bc1\u0bae\u0bcd')}</option>{options?.districts.map(d=><option key={d.id} value={d.id}>{tr(d.name_en)}</option>)}</select></label>
 <label>{t('Purpose','\u0d85\u0dbb\u0db8\u0dd4\u0dab','\u0ba8\u0bcb\u0b95\u0bcd\u0b95\u0bae\u0bcd')}<select className="field" name="purpose"><option value="">{t('Any','\u0dc3\u0dd2\u0dba\u0dbd\u0dca\u0dbd','\u0b85\u0ba9\u0bc8\u0ba4\u0bcd\u0ba4\u0bc1\u0bae\u0bcd')}</option>{Object.entries({rent:'Rent',buy:'Sale',lease:'Lease',sharing:'Room sharing'}).map(([key,name])=><option value={key} key={key}>{tr(name)}</option>)}</select></label>
 <button className="btn" disabled={!data||busy}>{t('Save search','\u0dc3\u0dd9\u0dc0\u0dd4\u0db8 \u0dc3\u0dd4\u0dbb\u0d9a\u0dd2\u0db1\u0dca\u0db1','\u0ba4\u0bc7\u0b9f\u0bb2\u0bc8\u0b9a\u0bcd \u0b9a\u0bc7\u0bae\u0bbf\u0b95\u0bcd\u0b95\u0bb5\u0bc1\u0bae\u0bcd')}</button>
 </form>
 <p role="status">{message}</p>
 {data?.items.map(s=><div key={s.id} className="row gap-2 wrap">{s.name}
 <button className="chip" disabled={busy} onClick={()=>change({id:s.id,action:s.alerts_enabled?'pause':'enable'})}>{s.alerts_enabled?t('Pause','\u0db1\u0dc0\u0dad\u0dca\u0dc0\u0db1\u0dca\u0db1','\u0b87\u0b9f\u0bc8\u0ba8\u0bbf\u0bb1\u0bc1\u0ba4\u0bcd\u0ba4\u0bc1'):t('Resume','\u0db1\u0dd0\u0dc0\u0dad \u0d85\u0dbb\u0db9\u0db1\u0dca\u0db1','\u0ba4\u0bca\u0b9f\u0bb0\u0bb5\u0bc1\u0bae\u0bcd')}</button>
 <button className="chip" disabled={busy} onClick={()=>change({id:s.id,action:'remove'})}>{t('Remove','\u0d89\u0dc0\u0dad\u0dca \u0d9a\u0dbb\u0db1\u0dca\u0db1','\u0ba8\u0bc0\u0b95\u0bcd\u0b95\u0bc1')}</button></div>)}
 {data?.alerts.map(a=><Link key={a.id} href={a.link_path}>{a.title} \u00b7 {a.body}</Link>)}
 </section>
}
