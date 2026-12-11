'use client';

import { useCallback, useMemo, useState } from 'react';
import { Sparkles, ArrowUpRight, ChevronDown, Mic } from 'lucide-react';
import { CollectionsPreview } from '@/components/collections-preview';
import { SalesGoals } from '@/components/sales-goals';
import { useGoals } from '@/hooks/use-goals';
import { goalCopy, goalSummary } from '@/lib/i18n/goals';
import { Insights } from '@/components/insights';
import { useInsights } from '@/hooks/use-insights';
import { AskKhata } from '@/components/ask-khata';
import { answerKhata } from '@/lib/khata';
import { parseCommand, type ParseResult } from '@/lib/parser/parseCommand';
import type { KhataQuery } from '@/lib/parser/khata';
import { businessHealth } from '@/lib/business-health';
import { labels, analysis } from '@/lib/i18n/business-health';
import { reportStorageAvailable } from '@/lib/db';
import type { Period } from '@/lib/reporting-periods';
import Link from 'next/link';
import { Logo } from '@/components/logo';
import { useTransactions, useSettings } from '@/hooks/use-transactions';
import { useVoice } from '@/hooks/use-voice';
import { VoiceAssistant } from '@/components/voice-assistant';
import { DashboardCards } from '@/components/dashboard-cards';
import { TransactionList } from '@/components/transaction-list';
import { SalesChart } from '@/components/sales-chart';
import { ManualEntry } from '@/components/manual-entry';
import { todaySummary, todaySales, todayExpenses, partyBalance, totalUdhaar, noOutstanding } from '@/lib/i18n/responses';
import { calculateDashboardStats, calculatePartyBalance, calculateTotalUdhaar, getPartyNames } from '@/lib/calculations';

export default function AppPage() {
  const { ledger, transactions, loading, error, refresh, stats, saveTransaction } = useTransactions();
  const { settings } = useSettings();

  const [reportPeriod, setReportPeriod] = useState<Period>('week');
  const language = settings.language;
  const goals = useGoals(transactions, loading, error, refresh);
  const goalLabels = useMemo(() => goalCopy(language), [language]);
  const smart = useInsights(transactions, loading, error, language, refresh);
  const c = useMemo(() => labels(language), [language]);
  const reportStatus = loading ? c.loading : error || !reportStorageAvailable() ? c.error : '';
  const preview = useMemo(() => reportStatus || analysis(businessHealth(transactions, reportPeriod), language)[0],
    [reportStatus, transactions, reportPeriod, language]);

  const [question, setQuestion] = useState<KhataQuery | null>(null);
  const answer = useMemo(() => question && answerKhata(transactions, question, settings.language),
    [transactions, question, settings.language]);

  const getQueryResult = useCallback(
    async (query: NonNullable<ParseResult['query']>): Promise<{ text: string; speech: string }> => {
      if (query.type === 'sales_goals') {
        setQuestion(null);
        const periods = query.goalPeriod && query.goalPeriod !== 'both' ? [query.goalPeriod] : goals.goalPeriods;
        const text = goals.status === 'loading' ? goalLabels.loading : goals.status === 'error' ? goalLabels.unavailable
          : periods.map(period => goalSummary(period, goals.progress[period], goalLabels)).join('. ');
        return { text, speech: text };
      }
      if (query.type === 'business_insights') {
        setQuestion(null);
        return { text: smart.summary, speech: smart.summary };
      }
      if (query.type === 'business_health' && query.period) {
        setReportPeriod(query.period);
        setQuestion(null);
        const text = reportStatus || [c[query.period], ...analysis(businessHealth(transactions, query.period), language)].join('. ');
        return { text, speech: text };
      }
      if (query.insight) {
        setQuestion(query.insight);
        return answerKhata(transactions, query.insight, settings.language);
      }
      switch (query.type) {
        case 'today_summary': {
          const s = calculateDashboardStats(transactions);
          return todaySummary({
            sales: s.todaySales,
            purchases: s.todayPurchases,
            expenses: s.todayExpenses,
            receipts: s.todayReceipts,
            supplierPayments: s.todaySupplierPayments,
            totalUdhaar: s.totalUdhaarOutstanding,
            udhaarGiven: s.todayUdhaarGiven,
            udhaarRepaid: s.todayUdhaarRepaid,
          });
        }
        case 'today_sales': {
          const s = calculateDashboardStats(transactions);
          return todaySales(s.todaySales);
        }
        case 'today_expenses': {
          const s = calculateDashboardStats(transactions);
          return todayExpenses(s.todayExpenses);
        }
        case 'party_balance': {
          if (query.partyName) {
            const balance = calculatePartyBalance(transactions, query.partyName);
            return balance > 0 ? partyBalance(query.partyName, balance) : noOutstanding(query.partyName);
          }
          return totalUdhaar(calculateTotalUdhaar(transactions));
        }
        case 'today_total': {
          return totalUdhaar(calculateTotalUdhaar(transactions));
        }
        default:
          return { text: 'Mitra, samajh nahi aaya.', speech: 'मित्र, समझ नहीं आया।' };
      }
    },
    [transactions, settings.language, language, reportStatus, c, smart.summary, goalLabels, goals.status, goals.progress, goals.goalPeriods],
  );

  const knownNames = useMemo(() => getPartyNames(transactions), [transactions]);
  const { state, actions, liveTranscript } = useVoice(settings, saveTransaction, getQueryResult, knownNames,
    (type) => transactions.filter((transaction) => transaction.type === type).slice(0, 30).map(({ amount }) => amount), goals.save);

  function revealBusinessTool(id: string) {
    const target = document.getElementById(id);
    const panel = target?.closest('details');
    if (panel) panel.open = true;
    target?.scrollIntoView({ block: 'start' });
  }

  return (
    <main className="min-h-screen gradient-mesh">
      <div className="md:pl-64">
        <div className="mx-auto max-w-6xl px-3 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-4 md:px-8 md:pt-6 md:pb-8">
          <header className="mb-4 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="shrink-0 md:hidden"><Logo size="sm" showText={false} /></div>
              <div className="min-w-0 break-words">
                <h1 className="text-lg font-bold leading-tight text-navy md:text-2xl">KhataMitra AI</h1>
                {settings.shopName && <p className="mt-0.5 text-sm text-muted-foreground">{settings.shopName}</p>}
              </div>
            </div>
            <Link href="/" className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium text-muted-foreground hover:text-navy">
              {c.t('Website', 'वेबसाइट', 'वेबसाइट')} <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </header>

          <section aria-labelledby="home-ai-munim" className="mb-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
            <div className="flex items-center justify-center gap-2 mb-4">
              <Sparkles className="h-4 w-4 text-primary" />
              <h2 id="home-ai-munim" className="text-sm font-semibold text-navy">AI Munim</h2>
            </div>
            <VoiceAssistant state={state} actions={actions} liveTranscript={liveTranscript} />
            <div className="mx-auto mt-3 max-w-md">
              <ManualEntry onSave={saveTransaction} language={language} />
            </div>
          </section>

          <section aria-labelledby="today-summary" className="mb-4" lang={language}>
            <h2 id="today-summary" className="mb-2 text-base font-semibold text-navy">{c.t("Today's Summary", 'आज का सारांश', 'आजचा सारांश')}</h2>
            {loading ? <p role="status" className="text-sm">{c.loading}</p> : error ?
              <p role="alert" className="text-sm">{c.error}</p> : <DashboardCards stats={stats} language={language} />}
          </section>

          {!loading && <div className="mb-4 rounded-xl border bg-card px-3 pb-3 sm:px-4"><AskKhata language={settings.language} answer={answer} ask={text => {
              const parsed = parseCommand(text).query;
              if (parsed?.type === 'sales_goals') {
                setQuestion(null);
                revealBusinessTool('sales-goals');
                return true;
              }
              if (parsed?.type === 'business_insights') {
                setQuestion(null);
                revealBusinessTool('smart-insights');
                return true;
              }
              if (parsed?.period) {
                setQuestion(null);
                setReportPeriod(parsed.period);
                revealBusinessTool('home-business-health');
                return true;
              }
              const insight = parsed?.insight;
              setQuestion(insight ?? null);
              return !!insight;
            }} /></div>}

          <section aria-labelledby="recent-transactions" className="mb-4" lang={language}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
              <h2 id="recent-transactions" className="text-base font-semibold text-navy">
                {c.t('Recent Transactions', 'हाल के लेन-देन', 'अलीकडील व्यवहार')}
              </h2>
              <Link href="/khata" className="inline-flex min-h-[44px] items-center text-sm font-medium text-navy underline underline-offset-4">
                {c.t('View Bahi Khata', 'बही खाता देखें', 'वहीखाते पहा')}
              </Link>
            </div>
              {loading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-16 rounded-xl bg-secondary animate-pulse" />
                  ))}
                </div>
              ) : error ? <p role="alert" className="text-sm">{c.error}</p> : (
                <TransactionList transactions={transactions} language={language}
                  emptyMessage={c.t('No transactions yet.', 'अभी कोई लेन-देन नहीं है।', 'अजून व्यवहार नाहीत.')} />
              )}
          </section>

          <CollectionsPreview ledger={ledger} language={language} loading={loading} unavailable={Boolean(error) || !reportStorageAvailable()} />

          <details className="group mb-4 rounded-xl border bg-card px-4" lang={language}>
            <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-2 py-2 font-semibold text-navy [&::-webkit-details-marker]:hidden">
              {c.t('Insights, Reports & Goals', 'जानकारी, रिपोर्ट और लक्ष्य', 'सूचना, अहवाल आणि लक्ष्य')}
              <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 group-open:rotate-180" />
            </summary>
            <div className="space-y-3 border-t pt-3">
              <Insights model={smart} preview />
              <section id="home-business-health" className="space-y-1 rounded-xl bg-navy p-4 text-white">
                <h2 className="font-semibold">{c.title} · {c[reportPeriod]}</h2>
                <p className="text-sm" role="status">{preview}</p>
                <Link className="inline-flex min-h-[44px] items-center underline underline-offset-4" href={'/business-health?period=' + reportPeriod}>
                  {c.view} →
                </Link>
              </section>
              <SalesGoals model={goals} language={language} preview />
            </div>
          </details>

          <SalesChart transactions={transactions} />
        </div>
      </div>
    </main>
  );
}
