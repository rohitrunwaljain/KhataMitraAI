'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useCollectionsSnapshot, useReminderHistory } from '@/hooks/use-udhaar-collections';
import { ledgerLabels, type LedgerLanguage } from '@/lib/i18n/ledger';
import { summarizeUdhaarCollections } from '@/lib/udhaar-collections';
import { getCustomerUdhaarHistory } from '@/lib/udhaar-history';
import type { Transaction } from '@/lib/types';

const copy = {
  en: { title: 'Udhaar collections', overdue: 'Overdue', today: 'Due today', never: 'Overdue customers never reminded',
    unavailable: 'Reminder history unavailable', view: 'View Collections' },
  hi: { title: 'उधार वसूली', overdue: 'भुगतान की तारीख बीत गई', today: 'आज भुगतान देय है', never: 'बकाया वाले ग्राहक जिन्हें याद नहीं दिलाया गया',
    unavailable: 'रिमाइंडर इतिहास उपलब्ध नहीं है', view: 'वसूली देखें' },
  mr: { title: 'उधारी वसुली', overdue: 'परतफेडीची तारीख उलटली', today: 'आज परतफेड देय आहे', never: 'बाकी असलेले ग्राहक ज्यांना आठवण दिलेली नाही',
    unavailable: 'आठवण संदेशांचा इतिहास उपलब्ध नाही', view: 'वसुली पहा' },
};

export function CollectionsPreview({ ledger, language, loading, unavailable }: {
  ledger: Transaction[];
  language: LedgerLanguage;
  loading: boolean;
  unavailable: boolean;
}) {
  const customers = useMemo(() => getCustomerUdhaarHistory(ledger), [ledger]);
  const { outstanding, today } = useCollectionsSnapshot(customers);
  const groups = useMemo(() => summarizeUdhaarCollections(customers, outstanding, today), [customers, outstanding, today]);
  const reminders = useReminderHistory();
  const never = groups.overdue.customers.filter(customer => !reminders.history.has(customer.key)).length;
  const t = copy[language];
  const c = ledgerLabels(language);
  return <section aria-labelledby="home-collections-title" className="mb-6 space-y-3 rounded-xl border bg-card p-4 shadow-sm" lang={language}>
    <h2 id="home-collections-title" className="font-semibold text-navy">{t.title}</h2>
    {loading ? <p role="status" className="text-sm">{c.text('loading')}</p> :
      unavailable ? <p role="alert" className="text-sm">{c.text('ledgerError')}</p> :
      <dl className="grid grid-cols-2 gap-2 break-words text-sm">
        <div className="min-w-0 rounded-lg bg-red-50 p-2 text-red-900 dark:bg-red-950 dark:text-red-100">
          <dt>{t.overdue}</dt><dd className="font-bold tabular-nums">{c.money(groups.overdue.totalPaise / 100)}</dd>
        </div>
        <div className="min-w-0 rounded-lg bg-amber-50 p-2 text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          <dt>{t.today}</dt><dd className="font-bold tabular-nums">{c.money(groups.today.totalPaise / 100)}</dd>
        </div>
        <div className="col-span-2 rounded-lg bg-muted p-2">
          <dt>{t.never}</dt>
          <dd className="font-semibold tabular-nums">{reminders.loading ? c.text('loading') : reminders.unavailable ? t.unavailable : never}</dd>
        </div>
      </dl>}
    <Link href="/udhaar#udhaar-collections-title" className="inline-flex min-h-10 items-center font-semibold underline underline-offset-4">{t.view} →</Link>
  </section>;
}
