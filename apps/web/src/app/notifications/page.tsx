'use client';
import {LocalLabel} from '@/components/LocalLabel';
import {usePostingOptions} from '@/components/usePostingOptions';
import {Searches} from '@/components/AccountTools';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {useAppState} from '@/components/AppState';

export default function Updates(){
  const options=usePostingOptions();
 const {user,authLoading}=useAppState();
 const [items,set]=useState<{id:string;subject:string;status:string}[]>([]);
 const [message,notify]=useState('');
 const [busy,wait]=useState(false);
 const [version,refresh]=useState(0);
 useEffect(()=>{
   if(!user)return;
   const controller=new AbortController();
   Promise.all(['/api/v1/tickets','/api/v1/my-listings'].map(async path=>{
     const r=await fetch(path,{cache:'no-store',signal:controller.signal});
     if(!r.ok)throw Error();
     return (await r.json()).items;
   })).then(([tickets,listings])=>set([...tickets,...listings.map((r:{id:string;title:string;status:string})=>({...r,subject:r.title}))]))
     .catch(()=>{if(!controller.signal.aborted)notify('Unable to load updates.')});
   return ()=>controller.abort();
 },[user,version]);
 return <main className="pb-narrow page-pad col gap-4">
   <Link href="/profile"><LocalLabel text={"Back to profile"}/></Link><h1 className="section-title"><LocalLabel text={"Notifications and support"}/></h1>
   {authLoading?'Loading…':!user?<Link href="/auth?next=/notifications" className="btn btn-primary">Sign in for updates</Link>:<>
    <Searches/>
    {options?.require_nic&&<Link className="card pad" href="/identity">Identity · {user.user_verification_status}</Link>}
    <Link className="card pad" href="/business">Business · {user.business_status}</Link>
    {items.map(item=><div className="card pad" key={item.id}>{item.subject} · {item.status.replaceAll('_',' ')}</div>)}
    <form className="card pad col gap-3" onSubmit={async e=>{
      e.preventDefault();const form=e.currentTarget;wait(true);
      try{
        const r=await fetch('/api/v1/tickets',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'PropertyBook'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
        if(!r.ok)throw Error();
        notify('Request submitted. Track it here.');form.reset();refresh(x=>x+1);
      }catch{notify('Unable to submit your request. Try again later.')}finally{wait(false)}
    }}>
      <h2 className="lg bold"><LocalLabel text={"Contact support"}/></h2>
      <label><LocalLabel text={"Topic"}/><select className="field" name="category"><option value="support"><LocalLabel text={"General help"}/></option><option value="appeal"><LocalLabel text={"Appeal a decision"}/></option><option value="recovery"><LocalLabel text={"Lost SIM or account recovery"}/></option></select></label>
      <label><LocalLabel text={"Subject"}/><input className="field" name="subject" maxLength={120} required/></label>
      <label><LocalLabel text={"Message"}/><textarea className="field" name="body" required minLength={10} maxLength={1500}/></label>
      <p className="xs muted">Leave out identity numbers, passwords, birth dates and sign-in codes.</p>
      <button disabled={busy} className="btn btn-primary"><LocalLabel text={"Send request"}/></button>
    </form><p role="status">{message}</p>
   </>}
 </main>
}
