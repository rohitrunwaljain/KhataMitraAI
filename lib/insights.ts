import {format, startOfDay, subDays} from 'date-fns';
import {businessHealth,ratio} from './business-health';
import {toPaise} from './calculations';
import type {Transaction} from './types';

export const rules = ['salesDown','salesUp','quiet','best','expenseUp','expenseDown','large','over','creditUp','creditDown','concentration','inactive','recovery','uncertain'] as const;
export type Rule = typeof rules[number];
export type Priority = 1|2|3|4;
export type Insight = {
  rule:Rule; period:string; priority:Priority; score:number;
  // Monetary evidence in paise, never serialized to preferences.
  values:number[]; date?:Date;
};
export type Availability = 'empty'|'short'|'missing'|'clear'|'error'|'loading'|'hidden';
const key=(d:Date)=>format(d,'yyyy-MM-dd');

export function rank(items:Insight[]) {
 const sorted=[...items].sort((a,b)=>a.priority-b.priority||b.score-a.score||rules.indexOf(a.rule)-rules.indexOf(b.rule)|| +(b.date??0)- +(a.date??0));
 const seen=new Set<Rule>();
 return sorted.filter(i=>!seen.has(i.rule)&&seen.add(i.rule));
}

// Keep a sorted 30-day sample. Equal timestamps are evaluated as a group,
// so neither input order nor a later entry can influence the median.
function unusual(expenses:{time:number;amount:number}[], start:Date, emit:(amount:number,median:number,time:number)=>void){
 const ordered=expenses.sort((a,b)=>a.time-b.time);
 const sample:number[]=[];
 let left=0;
 for(let i=0;i<ordered.length;){
  const time=ordered[i].time, cutoff=+subDays(time,30);
  while(left<i && ordered[left].time<cutoff) sample.splice(sample.indexOf(ordered[left++].amount),1);
  let end=i+1;
  while(end<ordered.length && ordered[end].time===time)end++;
  if(time>=+start && sample.length>=5){
   const median=(sample[Math.floor((sample.length-1)/2)]+sample[Math.floor(sample.length/2)])/2;
   for(let k=i;k<end;k++){
    const amount=ordered[k].amount;
    if(median>0 && amount>=2*median && amount-median>=50000) emit(amount,median,time);
   }
  }
  for(;i<end;i++){
   const amount=ordered[i].amount;
   let lo=0,hi=sample.length;
   while(lo<hi){const mid=(lo+hi)>>>1;if(sample[mid]<amount)lo=mid+1;else hi=mid;}
   sample.splice(lo,0,amount);
  }
 }
}

export function insights(transactions:Transaction[], now:Date){
 transactions = transactions.filter(row => !row.udhaarVoid);
 const week=businessHealth(transactions,'week',now);
 const {start}=week.dates;
 const today=startOfDay(now),seven=subDays(today,7),three=subDays(today,3),ten=subDays(today,10);
 const period=key(start),day=key(today);
 const items:Insight[]=[];
 function add(rule:Rule,priority:Priority,score:number,values:number[]=[],date?:Date,window=period){
  items.push({rule,priority,score,values,date,period:window});
 }
 // Score is the smaller multiple of the two gates. Both must pass.
 function change(rule:Rule, base:number,current:number,positive:boolean,high:[number,number],moderate?:[number,number]){
  if(base<=0)return;
  const delta=Math.abs(current-base),pct=ratio(delta,base)!;
  const score=([percent,paise]:[number,number])=>Math.min(pct/percent,delta/paise);
  if(score(high)>=1)add(rule,positive?3:1,score(high),[base,current,pct]);
  else if(moderate && score(moderate)>=1)add(rule,2,score(moderate),[base,current,pct]);
 }
 const {sale,expense}=week;
 if(sale.total && sale.previous){
  if(sale.delta<0)change('salesDown',sale.previous,sale.total,false,[20,50000],[10,20000]);
  else change('salesUp',sale.previous,sale.total,true,[20,50000]);
 }
 if(expense.total && expense.previous){
  if(expense.delta>0)change('expenseUp',expense.previous,expense.total,false,[30,50000],[15,20000]);
  else change('expenseDown',expense.previous,expense.total,true,[20,50000]);
 }
 if(sale.total && expense.total>sale.total)add('over',2,expense.total/sale.total,[expense.total,sale.total]);

 const sales=new Map<number,number>();
 const expenses:{time:number;amount:number}[]=[];
 const cutoff=+subDays(start,30);
 let recentRepayment=false,since=0,older=false,entries=0;
 for(const tx of transactions){
  const time=Date.parse(tx.date);
  if(!(time<=+now))continue;
  entries++;
  if(time<+start)older=true;
  if(tx.type==='expense' && time>=cutoff)expenses.push({time,amount:toPaise(tx.amount)});
  if(tx.type==='udhaar_repaid'&&time>=+seven)recentRepayment=true;
  if(tx.type==='udhaar_given'&&time>=+seven)since+=toPaise(tx.amount);
  if(tx.type==='sale'&&time>=+ten&&time<+today){
   const d=+startOfDay(time);
   sales.set(d,(sales.get(d)??0)+toPaise(tx.amount));
  }
 }
 unusual(expenses,start,(amount,median,time)=>add('large',2,Math.min(amount/(2*median),(amount-median)/50000),[amount,median],new Date(time)));
 const recent=[...sales].filter(([date])=>date>=+seven).sort((a,b)=>b[1]-a[1]||b[0]-a[0]);
 const quiet=![...sales.keys()].some(d=>d>=+three)&&sales.size>=2;
 if(quiet)add('quiet',4,1,[],three,day);
 else if(recent.length>=3 && recent[0][1]>=50000 && recent[0][1]>=1.1*recent[1][1] && !items.some(i=>i.rule==='salesUp')){
  add('best',3,Math.min(recent[0][1]/50000,recent[0][1]/(1.1*recent[1][1])),[recent[0][1]],new Date(recent[0][0]),day);
 }

 const {opening,closing,recovery,customers,current}=week;
 if(week.uncertain)add('uncertain',4,1);
 else{
  if(closing>opening)change('creditUp',opening,closing,false,[25,100000],[10,50000]);
  else change('creditDown',opening,closing,true,[20,50000]);
  if(customers.length>=3&&closing>=200000){
   const share=ratio(customers[0].amount,closing)!;
   if(share>=40)add('concentration',2,Math.min(share/40,closing/200000),[customers[0].amount,closing,share]);
  }
  // With reliable balances and no subsequent repayments, opening less
  // new credit since the cutoff is exactly the balance at that cutoff.
  if(!recentRepayment && closing>since)add('inactive',2,1,[closing],seven,day);
  if(recovery!==null&&recovery>=30&&current.udhaar_repaid>=50000)
   add('recovery',3,Math.min(recovery/30,current.udhaar_repaid/50000),[current.udhaar_repaid,opening+current.udhaar_given,recovery]);
 }
 const status:Availability=!week.hasHistory?'empty':entries<2||!older?'short':
  !(sale.total&&sale.previous||expense.total&&expense.previous)?'missing':'clear';
 return {items:rank(items),status,dates:week.dates};
}
