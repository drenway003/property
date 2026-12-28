'use client';
import {LocalLabel} from '@/components/LocalLabel';
import {usePostingOptions} from '@/components/usePostingOptions';
import Link from 'next/link';
import {useState} from 'react';
import {useAppState} from './AppState';

export default function Enrolment({kind}:{kind:'business'|'identity'}){
  const options=usePostingOptions();
  const {user,authLoading,setSession}=useAppState();
  const [company,change]=useState(false);
  const [busy,wait]=useState(false);
  const [message,notify]=useState('');
  const business=kind==='business';
  const status=business?user?.business_status:user?.user_verification_status;
  const editable=['unverified','none','draft','not_requested','info_required','expired'].includes(status||'');
  if(!business&&!options?.require_nic)return <main className="pb-narrow page-pad col gap-3"><Link href="/profile"><LocalLabel text={"Back to profile"}/></Link><p>{options===undefined?'Loading…':options===null?'Unable to load posting settings.':'Identity documents are not required for posting.'}</p><Link className="btn btn-primary" href="/post"><LocalLabel text={"Post a property"}/></Link></main>;
  return <main className="pb-narrow page-pad col gap-4">
    <Link href="/profile"><LocalLabel text={"Back to profile"}/></Link>
    <h1 className="section-title"><LocalLabel text={business?'Business profile':'Verify your identity'}/></h1>
    {authLoading?'Loading…':!user?<Link className="btn btn-primary" href={'/auth?next=/'+kind}><LocalLabel text={"Sign in to continue"}/></Link>:<>
      <div className="notice notice-info">Status · {status?.replaceAll('_',' ')}</div>
      <p><LocalLabel text={business?'Apply with your current account. Your listings and history stay with you.':'Only submit your own details. Staff confirm ownership separately. Use fictional data during testing.'}/></p>
      {editable && <form className="card pad col gap-4" autoComplete="off" onSubmit={async e=>{
        e.preventDefault();
        const form=e.currentTarget;
        wait(true);
        try{
          const response=await fetch('/api/v1/enrolment',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'PropertyBook'},body:JSON.stringify({...Object.fromEntries(new FormData(form)),kind})});
          const data=await response.json();
          notify(data.message||'Could not submit.');
          if(response.ok){
            form.reset();
            setSession({...user,...(business?{business_status:'submitted'}:{user_verification_status:'pending'})});
          }
        }catch{notify('Connection failed. Check your status before retrying.')}finally{wait(false)}
      }}>
        <label>{business?'Trading name':'Full legal name'}<input className="field" name="name" required minLength={2} maxLength={120}/></label>
        <label><LocalLabel text={"Review district"}/><select className="field" name="district">{options?.districts.map(d=><option key={d.id} value={d.id}>{d.name_en}</option>)}</select></label>
        {business?<>
          <label><LocalLabel text={"Business type"}/><select className="field" name="type" onChange={e=>change(e.target.value==='registered_company')}><option value="individual"><LocalLabel text={"Individual"}/></option><option value="registered_company"><LocalLabel text={"Registered company"}/></option></select></label>
          {company&&<label><LocalLabel text={"Registration number"}/><input className="field" required name="registration"/></label>}
        </>:<>
          <label><LocalLabel text={"Advertiser type"}/><select className="field" name="category">{['owner','agent','developer','company'].map(v=><option key={v}>{v}</option>)}</select></label>
          <label>NIC number<input className="field" name="nic" required maxLength={12}/></label>
          <label>Date of birth<input className="field" type="date" name="birth" required/></label>
        </>}
        <button className="btn btn-primary" disabled={busy}>{busy?'Submitting…':'Submit for review'}</button>
      </form>}
      <div role="status">{message}</div>
      <Link className="btn" href="/my-listings"><LocalLabel text={"My listings"}/></Link>
      <Link href="/help">Get help with a decision</Link>
    </>}
  </main>
}
