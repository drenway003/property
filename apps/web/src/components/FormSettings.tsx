'use client';
import {useState,useEffect} from 'react';
import {categories,purposes,type Purpose} from '@/lib/posting';
import {requiredTerm,names,schema,type Rule,type Rules} from '@/lib/terms';

export function FormSettings({catalog,rules,version,portal,reload}:{catalog:{id:string;listing_types:string[]}[];rules:Rules;version:number;portal:string;reload:()=>void}){
 const [t,type]=useState<Purpose>('rent'),[c,category]=useState('commercial');
 const [history,versions]=useState<{id:string;at:string;reason:string;rules:Rules}[]>([]);
 const [restore,pick]=useState('');
 useEffect(()=>{
  pick('');
  fetch('/api/v1/admin/forms?portal='+portal,{cache:'no-store'}).then(r=>r.ok?r.json():[]).then(versions).catch(()=>versions([]));
 },[version,portal]);
 const [sub,subtype]=useState('');
 const base=t+'/'+c;
 const key=base+(sub?'/'+sub:'');
 const source=restore==='default'?{}:history.find(h=>String(h.id)===restore)?.rules??rules;
 const [message,report]=useState(''),[busy,wait]=useState(false);
 return <details className="card pad"><summary className="bold">Configure posting forms</summary>
 <div className="col gap-3">
 <details><summary>Add property category</summary>
 <form className="col gap-2" onSubmit={async e=>{
 e.preventDefault();const form=e.currentTarget,d=new FormData(form);
 wait(true);
 try{const r=await fetch('/api/v1/admin/forms?portal='+portal,{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'PropertyBook'},body:JSON.stringify({...Object.fromEntries(d),types:d.getAll('types')})});report((await r.json()).message);if(r.ok){form.reset();reload()}}catch{report('Could not create category.')}finally{wait(false)}
 }}>
 <label>New category name<input required className="field" name="name" maxLength={36}/></label>
 <label>Sinhala name<input className="field" name="si"/></label><label>Tamil name<input className="field" name="ta"/></label>
 {['rent','buy','lease'].map(k=><label key={k}><input type="checkbox" name="types" value={k}/> {purposes[k as Purpose]}</label>)}
 <label>Reason for new category<input required minLength={3} className="field" name="reason"/></label>
 <button className="btn" disabled={busy}>Add category</button></form></details>
 <label>Purpose<select className="field" value={t} onChange={e=>{const v=e.target.value as Purpose;subtype('');type(v);category(categories[v][0]);report('')}}>{Object.entries(purposes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>Category<select className="field" value={c} onChange={e=>{subtype('');category(e.target.value);report('')}}>{catalog.filter(x=>x.listing_types.includes(t)).map(x=>x.id).map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Configure subtype<select className="field" value={sub} onChange={e=>{subtype(e.target.value);report('')}}><option value="">All subtypes</option>{(rules[base]?.subtypes||names(c)).map(x=><option key={x}>{x}</option>)}</select></label>
 {sub&&<p>These fields replace the category form for {sub}. Category access restrictions still apply.</p>}
 <label>Load a prior configuration<select className="field" value={restore} onChange={e=>pick(e.target.value)}>
 <option value="">Current settings</option><option value="default">Original defaults</option>
 {history.map(h=><option key={h.id} value={h.id}>Before {new Date(h.at).toLocaleString()} · {h.reason}</option>)}
 </select></label>
 {restore&&<p>Review and save to restore this selection only.</p>}
 <form key={key+version+restore} className="col gap-3" onSubmit={async e=>{
 e.preventDefault();const d=new FormData(e.currentTarget);
 const split=(k:string)=>String(d.get(k)||'').split(',').map(x=>x.trim()).filter(Boolean);
 const rule:Rule={closed:d.has('closed'),access:d.get('access') as Rule['access'],extra:split('extra'),subtypes:split('subtypes'),hidden:[],required:[],order:[]};
 const fields=schema(t,c,rule).sort((a,b)=>Number(d.get('rank-'+a.key)||999)-Number(d.get('rank-'+b.key)||999));
 for(const f of fields){rule.order!.push(f.key);const mode=d.get('field-'+f.key);if(mode==='required'||mode==='hidden')rule[mode]!.push(f.key)}
 wait(true);
 try{const r=await fetch('/api/v1/admin/forms?portal='+portal,{method:'PATCH',headers:{'Content-Type':'application/json','X-Requested-With':'PropertyBook'},body:JSON.stringify({rule,key,version,reason:d.get('reason')})});report((await r.json()).message);if(r.ok)reload()}catch{report('Could not save form.')}finally{wait(false)}
 }}>
 <label><input name="closed" type="checkbox" defaultChecked={source[key]?.closed}/> Stop new posts for this selection</label>
 <label>Posting eligibility<select className="field" name="access" defaultValue={source[key]?.access}><option value="all">All customers</option><option value="business">Approved businesses only</option><option value="verified">Verified advertisers only</option></select></label>
 <label>Property subtypes, comma separated<input className="field" name="subtypes" readOnly={!!sub} defaultValue={(source[key]?.subtypes||names(c)).join(', ')}/></label>
 <label>Additional text fields, comma separated<input className="field" name="extra" defaultValue={source[key]?.extra?.join(', ')}/></label>
 <p className="xs muted">Set visibility and order within each section. Save new fields before marking them required.</p>
 {schema(t,c,{...source[key],hidden:[]}).map((f,i)=><div className="row gap-2 wrap" key={f.key}>
 <label className="grow">{f.label}<select name={'field-'+f.key} className="field" disabled={!!requiredTerm(t,c,f.key)} defaultValue={requiredTerm(t,c,f.key)?'required':source[key]?.hidden?.includes(f.key)?'hidden':source[key]?.required?.includes(f.key)?'required':'optional'}>
 <option value="optional">{f.when?'When applicable':'Optional'}</option><option value="required">Required</option>{!f.when&&<option value="hidden">Hidden</option>}</select></label>
 <label>Order<input type="number" className="field" min={0} max={999} name={'rank-'+f.key} defaultValue={(i+1)*10}/></label></div>)}
 <label>Reason for form change<input className="field" name="reason" required minLength={3}/></label>
 <button className="btn btn-primary" disabled={busy}>Save posting form</button>
 </form><p role="status">{message}</p></div></details>
}
