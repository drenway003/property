'use client';
import {useEffect,useState} from 'react';
import type {Controls} from '@/lib/controls';
type Options=Pick<Controls,'rules'|'ruleVersion'|'categories'|'districts'|'require_nic'>;
export function usePostingOptions(){
 const [options,set]=useState<Options|null|undefined>();
 useEffect(()=>{
  let active=true;
  const refresh=()=>fetch('/api/v1/posting-options',{cache:'no-store'}).then(async r=>{
    if(!r.ok)throw Error();
    const data=await r.json();if(active)set(data);
  }).catch(()=>{if(active)set(null)});
  void refresh();
  window.addEventListener('focus',refresh);
  return ()=>{active=false;window.removeEventListener('focus',refresh)};
 },[]);
 return options;
}
