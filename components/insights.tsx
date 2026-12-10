'use client';
import Link from 'next/link';
import {useState} from 'react';
import type {useInsights} from '@/hooks/use-insights';

export function Insights({model,preview=false}:{model:ReturnType<typeof useInsights>;preview?:boolean}){
 const [filter,setFilter]=useState(0);
 const {cards,c,hidden,status,dismiss,restore}=model;
 const shown=preview?cards.slice(0,3):cards.filter(card=>!filter||card.priority===filter);
 const Heading=preview?'h2':'h1';
 const CardHeading=preview?'h3':'h2';
 return <section id="smart-insights" className="mb-6 space-y-3 break-words text-navy">
  <Heading className={preview?'font-bold':'font-bold text-2xl'}>{c.heading}</Heading>
  <div className="rounded-2xl bg-navy text-white p-4 text-sm space-y-1">
    <p className="font-semibold">AI Munim · {c.hello}</p>
    <p>{cards.length?cards[0].title+'. '+cards[0].action:c.states[status]}</p>
  </div>
  {!preview && <>
    <div className="flex flex-wrap gap-2" role="group" aria-label={c.heading}>
      {c.priorities.map((label,n)=><button key={n} onClick={()=>setFilter(n)} aria-pressed={filter===n}
       className={'rounded-xl border px-3 py-3 text-sm '+(filter===n?'bg-navy text-white':'bg-card')} >
        {n>0?'P'+n+' · ':''}{label} ({cards.filter(i=>!n||i.priority===n).length})
      </button>)}
    </div>
    {cards.length>0&&status!=='clear'&&<p className="text-sm">{c.states[status]}</p>}
    <div role="status" className="text-sm">{c.priorities[filter]} · {shown.length}</div>
  </>}
  {shown.map(i=><article key={i.rule} className="bg-card rounded-xl border p-4 shadow-sm space-y-2 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
     <span className={'font-bold '+['','text-red-800','text-amber-900','text-emerald-800','text-navy'][i.priority]}>P{i.priority} · {c.priorities[i.priority]}</span>
     <button className="underline py-2" aria-label={c.dismiss+' · '+i.title} onClick={()=>dismiss(i)}>{c.dismiss}</button>
    </div>
    <CardHeading className="font-semibold text-base">{i.title}</CardHeading>
    {!preview&&<><p>{i.action}</p>
    <details><summary className="cursor-pointer py-2">{c.why}</summary><p className="bg-muted p-3 rounded-lg">{i.evidence}</p></details>
    <Link className="font-semibold underline inline-block py-2" href={i.href}>{c.review} →</Link></>}
   </article>)}
  {preview&&<Link className="inline-block font-semibold underline py-2" href="/insights">{c.viewAll} →</Link>}
  {!preview&&hidden>0&&<button data-restore className="underline p-3" onClick={()=>{restore();setFilter(0)}}>{c.restore} ({hidden})</button>}
  {status==='error'&&<button className="underline p-3" onClick={()=>window.location.reload()}>{c.t('Retry','फिर कोशिश करें','पुन्हा प्रयत्न करा')}</button>}
 </section>
}
