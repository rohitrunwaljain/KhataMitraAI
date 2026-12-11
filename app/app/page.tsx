'use client';

import { useCallback, useMemo, useState } from 'react';
import { Sparkles, ArrowLeft, Mic } from 'lucide-react';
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

  return (
    <div className="min-h-screen gradient-mesh">
      <div className="md:pl-64">
        <div className="px-4 py-6 pb-28 md:pb-8 md:px-8 max-w-6xl mx-auto">
          {/* Header — KhataMitra AI as primary brand */}
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="md:hidden">
                <Logo size="sm" showText={false} />
              </div>
              <div>
                <h1 className="text-lg md:text-2xl font-bold text-navy leading-tight">KhataMitra AI</h1>
                <p className="text-xs text-teal font-medium">Your Personal AI Munim</p>
                {settings.shopName && (
                  <p className="text-xs text-muted-foreground mt-0.5">{settings.shopName}</p>
                )}
              </div>
            </div>
            <Link
              href="/"
              className="hidden md:flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Website
            </Link>
          </div>

          {/* Mobile back-to-website link */}
          <Link
            href="/"
            className="md:hidden flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary transition-colors mb-4"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Website
          </Link>

          {/* Voice Assistant */}
          <div className="mb-6 rounded-2xl border border-border bg-card/80 backdrop-blur-sm p-6 md:p-8 shadow-sm">
            <div className="flex items-center justify-center gap-2 mb-4">
              <Sparkles className="h-4 w-4 text-primary" />
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                AI Munim
              </span>
            </div>
            <VoiceAssistant state={state} actions={actions} liveTranscript={liveTranscript} />
            {!loading && <AskKhata language={settings.language} answer={answer} ask={text => {
              const parsed = parseCommand(text).query;
              if (parsed?.type === 'sales_goals') {
                setQuestion(null);
                document.getElementById('sales-goals')?.scrollIntoView({ block: 'start' });
                return true;
              }
              if (parsed?.type === 'business_insights') {
                setQuestion(null);
                document.getElementById('smart-insights')?.scrollIntoView({ block: 'start' });
                return true;
              }
              if (parsed?.period) {
                setQuestion(null);
                setReportPeriod(parsed.period);
                return true;
              }
              const insight = parsed?.insight;
              setQuestion(insight ?? null);
              return !!insight;
            }} />}
          </div>

          <div lang={language}><Insights model={smart} preview /></div>
          <section lang={language} className="mb-6 rounded-2xl p-5 bg-navy text-white space-y-2">
            <h2 className="font-semibold">{c.title} · {c[reportPeriod]}</h2>
            <p className="text-sm" role="status">{preview}</p>
            <Link className="inline-block underline underline-offset-4 py-2" href={'/business-health?period=' + reportPeriod}>
              {c.view} →
            </Link>
          </section>

          <SalesGoals model={goals} language={language} preview />

          <CollectionsPreview ledger={ledger} language={language} loading={loading} unavailable={Boolean(error) || !reportStorageAvailable()} />

          {/* Dashboard Cards */}
          <div className="mb-6">
            <h2 className="text-sm font-semibold text-navy mb-3 flex items-center gap-2">
              <span className="h-5 w-1 rounded-full bg-primary" />
              Today&apos;s Summary
            </h2>
            <DashboardCards stats={stats} />
          </div>

          {/* Chart + Recent Transactions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
            <SalesChart transactions={transactions} />
            <div>
              <h2 className="text-sm font-semibold text-navy mb-3 flex items-center gap-2">
                <span className="h-5 w-1 rounded-full bg-teal" />
                Recent Transactions
              </h2>
              {loading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-16 rounded-xl bg-secondary animate-pulse" />
                  ))}
                </div>
              ) : (
                <TransactionList transactions={transactions} emptyMessage="No transactions yet. Tap the mic and say something!" />
              )}
            </div>
          </div>

          {/* Manual Entry */}
          <div className="max-w-md mx-auto">
            <ManualEntry onSave={saveTransaction} />
          </div>
        </div>
      </div>
    </div>
  );
}
