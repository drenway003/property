'use client';
import {usePostText} from './PostLanguage';
import {AreaPin} from './AreaPin';
import {useState} from 'react';
import {requiredTerm,schema,visible,details,type Rule,type Answers} from '@/lib/terms';
export function Summary({data}:{data?:Answers}){
 if(!data||!Object.keys(data).length)return null;
 return <dl className="pb-choice-grid">{Object.entries(data).map(([k,v])=><div className="col gap-1" key={k}><dt className="xs muted">{k}</dt><dd className="bold">{v}</dd></div>)}</dl>
}
export function Terms({type,category,rule,values,set,price,area}:{type:string;category:string;rule?:Rule;values:Answers;set:(v:Answers)=>void;price:number;area:number}){
 const list=schema(type,category,rule).filter(f=>visible(f,values));
 let calculated:Answers={};
 try{const {summary}=details(type,category,values,rule,price,area);calculated=Object.fromEntries(Object.entries(summary).filter(([k])=>['Monthly equivalent','Advance amount','Price per perch'].includes(k)))}catch{}
 const tr=usePostText();
 const important=(f:typeof list[number])=>requiredTerm(type,category,f.key,rule);
 const render=(f:typeof list[number])=>{
 const required=!!f.when||important(f);
 const props={className:'field',required,value:values[f.key]||'',onChange:(e:{target:{value:string}})=>set({...values,[f.key]:e.target.value})};
 return <label key={f.key}>{tr(f.label)}{required?' *':''}
 {f.options?<select {...props}><option value="">{tr('Select')}</option>{f.options.map(o=><option key={o} value={o}>{tr(o)}</option>)}</select>:<input {...props} type={['text','date'].includes(f.kind)?f.kind:'number'} min={f.kind==='date'?undefined:f.kind==='positive'?1:0} step={f.kind==='number'?'0.01':'1'} placeholder={f.key==="advanceMonths"?"0 if no advance":undefined} maxLength={180}/>}</label>
 };
 const extra=list.filter(f=>!important(f));
 return <>
 {list.some(important)&&<section className="card pad col gap-2"><h2 className="lg bold">{tr('Required details')}</h2><div className="pb-choice-grid">{list.filter(important).map(render)}</div></section>}
 <Summary data={calculated}/>
 <h2 className="lg bold">{tr('Optional details')}</h2>
 {['Utilities','Parking','Agreement','Property','Additional details'].map(section=>{
   const group=extra.filter(f=>f.section===section);
   return group.length?<details key={section} className="card pad"><summary className="bold">{tr(section)}</summary>
   <div className="pb-choice-grid">{group.map(render)}</div></details>:null
 })}
 <AreaPin values={values} set={set}/></>
}
export function LandPrice({sale,area,price,setArea,setPrice}:{sale:boolean;area:string;price:string;setArea:(s:string)=>void;setPrice:(s:string)=>void}){
 const tr=usePostText();
 const [unit,change]=useState(1),[rate,setRate]=useState('');

 const activeRate=rate&&(!+area||Math.round(+area*+rate)===+price)?rate:'';
 const compute=(size:number,r:string)=>{if(r)setPrice(size?String(Math.round(size*Number(r))):'')};
 return <><label>{tr('Land measurement')}<select className="field" value={unit} onChange={e=>{change(+e.target.value);setArea('');if(activeRate)setPrice('')}}>
 <option value="1">{tr('Perches')}</option><option value="160">{tr('Acres')}</option><option value="40">{tr('Roods')}</option><option value={1/272.25}>{tr('Square feet')}</option></select></label>
 <label>{tr('Land area')} *<input className="field" key={unit} name="land_perches" required type="number" min="0.01" step="any" onChange={e=>{const v=e.target.value?String(+e.target.value*unit):'';setArea(v);setRate(activeRate);compute(+v,activeRate)}}/></label>
 <input type="hidden" name="normalized_area" value={Number(area).toFixed(2)}/>
 {sale&&<label>{tr('Price per perch')} (LKR)<input className="field" type="number" min="1" step="any" value={rate&&(!+area||Math.round(+area*+rate)===+price)?rate:(+area&&+price?(+price/+area).toFixed(2):'')} onChange={e=>{setRate(e.target.value);compute(+area,e.target.value)}}/></label>}
 {sale&&activeRate&&<button type="button" className="btn" onClick={()=>setRate('')}>{tr('Use total price instead')}</button>}</>
}
