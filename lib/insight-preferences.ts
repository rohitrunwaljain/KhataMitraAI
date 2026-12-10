import {rules,type Insight} from './insights';

export const preferenceKey='khatamitra_insight_preferences_v1';
type Mark=Pick<Insight,'period'|'priority'|'rule'>&{band:number;at:number};
let fallback:Mark[]|undefined;

// Coarse doubling bands only. No amount, customer, ledger ID or raw score.
function band(i:Insight){return Math.min(20,Math.floor(Math.log2(Math.max(1,i.score))));}
export function dismissal(i:Insight,at=Date.now()):Mark{
 return {rule:i.rule,period:i.period,priority:i.priority,band:band(i),at};
}
export function active(i:Insight,marks:Mark[]){
 const mark=marks.find(m=>m.rule===i.rule&&m.period===i.period);
 return !mark||i.priority<mark.priority||(i.priority<=2&&band(i)>mark.band);
}
export function readMarks(now=Date.now()):Mark[]{
 if(fallback)return fallback;
 try{
  const parsed=JSON.parse(localStorage.getItem(preferenceKey)??'[]');
  if(!Array.isArray(parsed))return [];
  return parsed.filter(m=>m&&rules.includes(m.rule)&&typeof m.period==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(m.period)
   &&[1,2,3,4].includes(m.priority)&&Number.isInteger(m.band)&&m.band>=0&&m.band<=20
   &&Number.isSafeInteger(m.at)&&m.at<=now&&now-m.at<8*86400000)
   .slice(0,rules.length).map(({rule,period,priority,band,at})=>({rule,period,priority,band,at}));
 }catch{return [];}
}
export function writeMarks(marks:Mark[]){
 try{localStorage.setItem(preferenceKey,JSON.stringify(marks));fallback=undefined;}
 catch{fallback=marks;}
}
