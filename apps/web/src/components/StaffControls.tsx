'use client';
import {LocalLabel} from '@/components/LocalLabel';
import {FormSettings} from './FormSettings';
import {useCallback,useEffect,useState} from 'react';
import type {Controls} from '@/lib/controls';
type Person={id:string;display_name:string;account_state:string;business_status:string;public_slug:string};
type Data=Controls&{customers:Person[];canConfigure:boolean};
export function StaffControls({portal,customers,onChange}:{portal:string;customers:boolean;onChange:()=>void}){
 const [data,update]=useState<Data>();
 const [pending,choose]=useState<{op:string;target:string;flag:boolean;label:string}|null>(null);
 const [message,set]=useState('');
 const [query,search]=useState('');
 const [busy,wait]=useState(false);
 const url='/api/v1/admin/controls?portal='+portal;
 const refresh=useCallback(async()=>{
   try{
     const r=await fetch(url,{cache:'no-store'});
     if(!r.ok)throw Error();
     update(await r.json());
   }catch{set('Could not load controls. Check your session.')}
 },[url]);
 useEffect(()=>{void refresh()},[refresh]);
 if(!data)return <p role="status">{message||'Loading…'}</p>;
 const toggle=(op:string,target:string,label:string,active:boolean,detail:string)=>(
   <div key={target} className="menu-row wrap gap-2">
     <div className="grow"><strong>{label}</strong><span className="sub">{detail}</span></div>
     <button type="button" className={'btn btn-sm '+(active?'':'btn-primary')} role="switch" aria-label={label} aria-checked={active} onClick={()=>choose({op,target,label,flag:!active})}>
       {op==='customer'?(active?'Suspend':'Reactivate'):active?'On':'Off'}
     </button>
   </div>
 );
 const people=data.customers.filter(p=>(p.display_name+' '+p.public_slug+' '+p.account_state).toLowerCase().includes(query.trim().toLowerCase()));
 return <section className="col gap-4">
  {message&&<p role="status" className="notice notice-info">{message}</p>}
  {pending&&<dialog className="pb-review card pad" ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>choose(null)}>
    <form className="col gap-3" onSubmit={async e=>{
      e.preventDefault();
      const note=new FormData(e.currentTarget).get('note');
      wait(true);
      try{
        const r=await fetch(url,{method:'PATCH',headers:{'Content-Type':'application/json','X-Requested-With':'PropertyBook'},body:JSON.stringify({...pending,note,version_seen:data.config_version})});
        const result=await r.json();
        set(r.ok?'Change saved and audited.':result.message||'Change failed.');
        choose(null);await refresh();onChange();
      }catch{set('Unable to verify the change. Refresh before retrying.');choose(null)}finally{wait(false)}
    }}>
     <h2 className="lg bold">{pending.op==='customer'?(pending.flag?'Reactivate ':'Suspend '):pending.flag?'Enable ':'Disable '}{pending.label}?</h2>
     {pending.op==='customer'&&!pending.flag&&<p>Active and pending listings will pause. Reactivation will not republish them.</p>}
     <label>Reason for audit<textarea name="note" className="field" required minLength={3} maxLength={300}/></label>
     <button className="btn btn-primary" disabled={busy}>Confirm change</button>
     <button type="button" className="btn" disabled={busy} onClick={()=>choose(null)}><LocalLabel text={"Cancel"}/></button>
    </form></dialog>}
  {customers?<><label><LocalLabel text={"Find a customer"}/><input type="search" className="field" value={query} onChange={e=>search(e.target.value)} placeholder="Name, profile or account state"/></label>
   <div className="menu">{people.map(p=>toggle('customer',p.id,p.display_name,p.account_state==='active',p.public_slug+' · '+p.account_state+' · Business '+p.business_status))}
   {!people.length&&<p className="pad">No matching customer accounts.</p>}</div></>:<>
   <p>Version {data.config_version} · {data.platform_mode} mode</p>
   {data.canConfigure&&<>
    <FormSettings catalog={data.categories} rules={data.rules} version={data.ruleVersion} portal={portal} reload={refresh}/>
    <div className="menu">
     {toggle('require_nic','identity','Require NIC for posting',data.require_nic,'Ask for identity before review. Publishing requires staff verification when on.')}
     {toggle('boost_enabled','promotion','Paid listing boosts',data.boost_enabled,'FREE mode blocks purchases even when enabled. Other paid services stay off.')}
    </div>
    <h2 className="lg bold">Property categories</h2>
    <div className="menu">{data.categories.map(c=>toggle('category',c.id,c.name_en,c.enabled,c.listing_types.map(t=>t==='buy'?'sale':t).join(' · ')))}</div>
    <h2 className="lg bold">Posting districts</h2>
    <div className="menu">{data.districts.map(d=>toggle('district',d.id,d.name_en,d.enabled,d.enabled?'Accepting posts':'Closed to new listings'))}</div>
   </>}
  </>}
 </section>
}
