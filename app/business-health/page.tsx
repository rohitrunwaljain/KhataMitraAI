'use client';

import { useEffect, useState } from 'react';
import { useTransactions, useSettings } from '@/hooks/use-transactions';
import { reportStorageAvailable } from '@/lib/db';
import { labels, periods } from '@/lib/i18n/business-health';
import type { Period } from '@/lib/reporting-periods';
import { BusinessHealthReport } from '@/components/business-health-report';

export default function Page() {
  const { transactions, error, loading, refresh } = useTransactions();
  const {
    settings: { language },
  } = useSettings();
  const [period, select] = useState<Period>('week');
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('period');
    select(periods.find((p) => p === requested) ?? 'week');
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);
  const c = labels(language);
  return (
    <main lang={language} className="min-h-screen gradient-mesh md:pl-64">
      <div className="max-w-5xl mx-auto px-4 pt-6 pb-28 space-y-4 text-navy break-words">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{c.title}</h1>
          <select
            className="rounded-xl border bg-card p-3 font-medium"
            value={period}
            aria-label={c.t('Reporting period', 'अवधि', 'कालावधी')}
            onChange={(e) => select(e.target.value as Period)}
          >
            {periods.map((p) => (
              <option key={p} value={p}>
                {c[p]}
              </option>
            ))}
          </select>
        </header>
        {loading ? (
          <p role="status">{c.loading}</p>
        ) : error || !reportStorageAvailable() ? (
          <div role="alert">
            {c.error}{' '}
            <button className="underline p-2" onClick={() => window.location.reload()}>
              {c.t('Retry', 'फिर कोशिश करें', 'पुन्हा प्रयत्न करा')}
            </button>
          </div>
        ) : (
          <BusinessHealthReport transactions={transactions} period={period} language={language} />
        )}
      </div>
    </main>
  );
}
