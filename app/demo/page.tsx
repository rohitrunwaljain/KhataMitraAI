'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BarChart3, HandCoins, MessageSquareText } from 'lucide-react';
import { DemoVoiceWalkthrough, type WalkthroughStep } from '@/components/demo-voice-walkthrough';
import { AskKhata } from '@/components/ask-khata';
import { BusinessHealthReport } from '@/components/business-health-report';
import { Logo } from '@/components/logo';
import { createDemoLedger, createDemoSampleSale } from '@/lib/demo-ledger';
import { labels, periods } from '@/lib/i18n/business-health';
import { ledgerLabels } from '@/lib/i18n/ledger';
import { answerKhata } from '@/lib/khata';
import { parseCommand } from '@/lib/parser/parseCommand';
import type { KhataQuery } from '@/lib/parser/khata';
import type { Period } from '@/lib/reporting-periods';
import { collectionPeriods, summarizeUdhaarCollections } from '@/lib/udhaar-collections';
import { localUdhaarDay, outstandingCreditByEntry } from '@/lib/udhaar-due-dates';
import { getCustomerUdhaarHistory } from '@/lib/udhaar-history';

const views = [
  { id: 'ask', label: 'Ask Your Khata', icon: MessageSquareText },
  { id: 'report', label: 'Business Health Report', icon: BarChart3 },
  { id: 'collections', label: 'Udhaar Collections', icon: HandCoins },
] as const;
const collectionLabels = { overdue: 'Overdue', today: 'Due today', upcoming: 'Upcoming' };
const tones = { overdue: 'bg-red-50 text-red-900', today: 'bg-amber-50 text-amber-950', upcoming: 'bg-sky-50 text-sky-950' };

export default function DemoPage() {
  const [view, setView] = useState<typeof views[number]['id']>('ask');
  const [period, setPeriod] = useState<Period>('week');
  const [question, setQuestion] = useState<KhataQuery>();
  const [step, setStep] = useState<WalkthroughStep>('idle');
  const { now, transactions: initialLedger } = useMemo(createDemoLedger, []);
  const sampleSale = useMemo(() => createDemoSampleSale(now), [now]);
  const transactions = useMemo(() =>
    step === 'saved' && sampleSale ? [...initialLedger, sampleSale] : initialLedger, [initialLedger, sampleSale, step]);
  const todaySales = useMemo(() => answerKhata(transactions, { topic: 'sale', period: 'today' }, 'en', now).rows[0]?.[1], [transactions, now]);
  const groups = useMemo(() => {
    const customers = getCustomerUdhaarHistory(transactions);
    const balances = new Map(customers.flatMap(customer => [...outstandingCreditByEntry(customer.entries, now)]));
    return summarizeUdhaarCollections(customers, balances, localUdhaarDay(now));
  }, [now, transactions]);
  const dates = labels('en');
  const money = ledgerLabels('en').money;
  const answer = question ? answerKhata(transactions, question, 'en', now) : null;

  return <main className="min-h-screen bg-[#F0F8F6] text-navy">
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <Link href="/" aria-label="KhataMitra AI home"><Logo size="sm" /></Link>
        <Link href="/app" className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#08685F] px-3 text-sm font-semibold text-white hover:bg-[#064F49]">
          Open KhataMitra AI <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
    </header>
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:py-10">
      <div>
        <h1 className="text-3xl font-bold sm:text-4xl">Try KhataMitra AI</h1>
        <p className="mt-2 text-sm text-slate-700 sm:text-base">
          Explore a fictional kirana shop’s ledger as of {dates.date(now)}. Your own ledger stays separate.
        </p>
      </div>
      <DemoVoiceWalkthrough step={step} onStep={setStep} sampleSale={sampleSale} todaySales={todaySales} />
      <div role="group" aria-label="Demo features" className="grid gap-2 sm:grid-cols-3">
        {views.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={view === id}
          aria-controls={`demo-${id}`} onClick={() => setView(id)}
          className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-semibold ${view === id ? 'bg-navy text-white' : 'bg-white text-navy hover:bg-slate-50'}`}>
          <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />{label}
        </button>)}
      </div>
      <section id="demo-ask" aria-label="Ask Your Khata demo" hidden={view !== 'ask'} className="rounded-xl border bg-white px-4 pb-4">
        <AskKhata language="en" answer={answer} ask={text => {
          const query = parseCommand(text).query;
          if (query?.type === 'business_health' && query.period) {
            setQuestion(undefined);
            setPeriod(query.period);
            setView('report');
            return true;
          }
          setQuestion(query?.insight);
          return Boolean(query?.insight);
        }} />
      </section>
      <section id="demo-report" aria-labelledby="demo-report-title" hidden={view !== 'report'} className="space-y-3">
        {view === 'report' && <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="demo-report-title" className="text-xl font-semibold">Business Health Report</h2>
            <select aria-label="Reporting period" value={period} onChange={event => setPeriod(event.target.value as Period)}
              className="min-h-[44px] rounded-lg border bg-card p-2 text-sm">
              {periods.map(key => <option key={key} value={key}>{dates[key]}</option>)}
            </select>
          </div>
          <BusinessHealthReport transactions={transactions} period={period} language="en" now={now} allowDownload={false} />
        </>}
      </section>
      <section id="demo-collections" aria-labelledby="demo-collections-title" hidden={view !== 'collections'}>
        <h2 id="demo-collections-title" className="mb-3 text-xl font-semibold">Udhaar Collections</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {collectionPeriods.map(key => <details key={key} className={`min-w-0 rounded-xl border p-3 ${tones[key]}`}>
            <summary className="cursor-pointer font-semibold">
              {collectionLabels[key]} · {money(groups[key].totalPaise / 100)}
            </summary>
            <ul className="mt-2 space-y-2 text-sm">
              {groups[key].customers.map(customer => <li key={customer.key} className="rounded-lg border border-current p-2">
                <p className="font-semibold">{customer.name} · {money(customer.amountPaise / 100)}</p>
                <time dateTime={customer.firstDueDate}>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(customer.firstDueDate))}</time>
              </li>)}
            </ul>
          </details>)}
        </div>
      </section>
    </div>
  </main>;
}
