'use client';
import {useState,useMemo,useEffect} from 'react';
import {insights,type Availability,type Insight} from '@/lib/insights';
import {active,dismissal,readMarks,writeMarks} from '@/lib/insight-preferences';
import {insightCopy,describe,spoken} from '@/lib/i18n/insights';
import {reportStorageAvailable} from '@/lib/db';
import type {AppSettings,Transaction} from '@/lib/types';

export function useInsights(transactions:Transaction[],loading:boolean,error:string|null,language:AppSettings['language'],refresh:()=>Promise<void>){
 const [tick,setTick]=useState(0);
 const [marks,setMarks]=useState<ReturnType<typeof readMarks>>([]);
 useEffect(()=>{
  const sync=()=>setMarks(readMarks());
  const update=()=>{sync();setTick(Date.now());void refresh();};
  sync();
  window.addEventListener('storage',sync);
  window.addEventListener('focus',update);
  const timer=setInterval(()=>setTick(Date.now()),60000);
  return ()=>{clearInterval(timer);window.removeEventListener('storage',sync);window.removeEventListener('focus',update);};
 },[refresh]);
 const state=useMemo(()=>{
  if(loading)return 'loading';
  if(error||!reportStorageAvailable())return 'error';
  return insights(transactions,new Date());
 },[loading,error,transactions,tick]);
 const c=useMemo(()=>insightCopy(language),[language]);
 const cards=useMemo(()=>typeof state==='string'?[]:state.items.filter(i=>active(i,marks)).map(i=>({...i,...describe(i,state.dates,language)})),[state,marks,language]);
 const hidden=typeof state==='string'?0:state.items.length-cards.length;
 const status:Availability=typeof state==='string'?state:hidden&&!cards.length?'hidden':state.status;
 function save(next:typeof marks){setMarks(next);writeMarks(next);}
 function dismiss(i:Insight){save([...marks.filter(m=>m.rule!==i.rule),dismissal(i)]);}
 return {cards,c,hidden,status,dismiss,restore:()=>save([]),summary:spoken(cards,c.states[status])};
}
