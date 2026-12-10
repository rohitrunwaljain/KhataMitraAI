'use client';
import {useTransactions,useSettings} from '@/hooks/use-transactions';
import {useInsights} from '@/hooks/use-insights';
import {Insights} from '@/components/insights';

export default function Page(){
 const {transactions,loading,error,refresh}=useTransactions();
 const {settings:{language}}=useSettings();
 const model=useInsights(transactions,loading,error,language,refresh);
 return <main lang={language} className="min-h-screen gradient-mesh md:pl-64">
  <div className="max-w-3xl mx-auto px-4 pt-6 pb-28"><Insights model={model}/></div>
 </main>;
}
