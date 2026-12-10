'use client';

import { SalesGoals } from '@/components/sales-goals';
import { useGoals } from '@/hooks/use-goals';
import { useSettings, useTransactions } from '@/hooks/use-transactions';

export default function GoalsPage() {
  const { transactions, loading, error, refresh } = useTransactions();
  const { settings } = useSettings();
  const model = useGoals(transactions, loading, error, refresh);
  return <main className="min-h-screen gradient-mesh md:pl-64">
    <div className="mx-auto max-w-3xl px-4 pt-6 pb-28"><SalesGoals model={model} language={settings.language} /></div>
  </main>;
}
