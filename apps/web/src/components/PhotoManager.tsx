'use client';
import {useAppState} from './AppState';
import {LocalLabel,translatedLabel} from '@/components/LocalLabel';
import {useState} from 'react';
export function PhotoManager({id,initial=0}:{id:string;initial?:number}){
  const {locale}=useAppState();
  const [message,set]=useState('');
  const [count,setCount]=useState(initial);
  const [version,bump]=useState(0);
  async function move(from:number,to:number,remove=false){
    if(remove&&!window.confirm(translatedLabel("Remove this photo from the draft?",locale)))return;
    wait(true);
    try{
      const r=await fetch('/api/v1/media/photos/'+id+'/order',{method:'PATCH',headers:{'X-Requested-With':'PropertyBook','Content-Type':'application/json'},body:JSON.stringify({from,to,total:count,remove})});
      if(!r.ok)throw Error((await r.json()).message);
      if(remove)setCount(count-1);
      bump(v=>v+1);set(remove?'Photo removed from this draft.':'Photo order saved.');
    }catch(e){set((e as Error).message||'Could not move photo.')}finally{wait(false)}
  }
  const [busy,wait]=useState(false);
  return <div className="col gap-2">
    <label><LocalLabel text="Add photos · 3–15 required for review"/>
      <input className="field" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={async e=>{
        const files=Array.from(e.target.files||[]);
        e.target.value='';
        if(files.length>15||files.some(f=>f.size>10485760))return set('Choose up to 15 images, 10 MB each.');
        wait(true);
        try{
          for(const [i,file] of files.entries()){
            set('Uploading '+(i+1)+' of '+files.length+'…');
            const res=await fetch('/api/v1/media/photos/'+id,{method:'POST',headers:{'Content-Type':file.type,'X-Requested-With':'PropertyBook'},body:file});
            const data=await res.json();
            if(!res.ok)throw Error(data.message||'Upload failed. Your draft is safe.');
            setCount(data.count);
            set(data.count+' photos saved. '+(data.sandbox?'Local test only.':''));
          }
        }catch(e){set(e instanceof Error?e.message:'Could not upload.')}finally{wait(false)}
      }}/>
    </label>
    <span className="xs muted">JPEG, PNG or WebP · 10 MB each. Your first photo is the cover.</span>
    {count>0&&<div className="pb-choice-grid">{Array.from({length:count},(_,i)=><figure key={i}><img loading="lazy" className="pb-detail-image" alt={'Uploaded photo '+(i+1)} src={'/api/v1/media/photos/'+id+'/'+i+'?order='+version}/><figcaption>{i===0?'Cover photo':'Photo '+(i+1)}</figcaption><div className="row gap-1 wrap">
 {i>0&&<button type="button" className="btn btn-sm" disabled={busy} onClick={()=>move(i,0)}><LocalLabel text={"Make cover"}/></button>}
 {i<count-1&&<button type="button" className="btn btn-sm" disabled={busy} onClick={()=>move(i,i+1)}><LocalLabel text={"Move later"}/></button>}
 <button className="btn btn-sm" type="button" disabled={busy} onClick={()=>move(i,i,true)}><LocalLabel text="Remove"/></button>
 </div></figure>)}</div>}
    <span role="status">{message}</span>
  </div>
}

export function ReplacePhoto({id,count,reload}:{id:string;count:number;reload:()=>void}){
 const [index,select]=useState(0),[busy,wait]=useState(false),[message,report]=useState('');
 return <details className="card pad"><summary><LocalLabel text={"Replace a photo"}/></summary>
 <p><LocalLabel text="Only one replacement can be reviewed at a time. The current photo stays visible until approval."/></p>
 <form className="col gap-2" onSubmit={async e=>{
   e.preventDefault();
   const image=new FormData(e.currentTarget).get('photo');
   if(!(image instanceof File)||!image.size||image.size>10485760)return report('Choose an image up to 10 MB.');
   wait(true);report('');
   try{
     const response=await fetch('/api/v1/media/photos/'+id+'?replace='+index,{method:'POST',body:image,headers:{'X-Requested-With':'PropertyBook'}});
     if(!response.ok)return report((await response.json()).message||'Could not upload.');
     report('Sent for review.');reload();
   }catch{report('Upload failed. Please try again.')}finally{wait(false)}
 }}>
 <label><LocalLabel text={"Current photo"}/><select className="field" disabled={busy} value={index} onChange={e=>select(+e.target.value)}>{Array.from({length:count},(_,i)=><option key={i} value={i}>{i?'Photo '+(i+1):'Cover photo'}</option>)}</select></label>
 <img className="pb-detail-image" loading="lazy" src={'/api/v1/media/photos/'+id+'/'+index} alt="Current listing photo"/>
 <label><LocalLabel text={"New photo"}/><input className="field" disabled={busy} required type="file" name="photo" accept="image/png,image/jpeg,image/webp"/></label>
 <button className="btn" disabled={busy}><LocalLabel text={"Send replacement for review"}/></button>
 <p role="status">{message}</p></form></details>
}
