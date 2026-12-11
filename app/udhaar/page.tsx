'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, HandCoins } from 'lucide-react';
import { useSettings, useTransactions } from '@/hooks/use-transactions';
import { PdfDownloadButton } from '@/components/pdf-download-button';
import { customerStatementPdf } from '@/lib/pdf-reports';
import { UdhaarCollections } from '@/components/udhaar-collections';
import { ReminderHistory } from '@/components/udhaar-reminder-history';
import { readReminderHistory, recordUdhaarReminder, reminderHistoryKey, undoUdhaarReminder, type ReminderRecord } from '@/lib/udhaar-reminder-history';
import { summarizeUdhaarCollections, type CollectionCustomer, type CollectionPeriod } from '@/lib/udhaar-collections';
import { UdhaarDueDate } from '@/components/udhaar-due-date';
import { localUdhaarDay, outstandingCreditByEntry } from '@/lib/udhaar-due-dates';
import { UdhaarVoid, VoidedEntryNote } from '@/components/udhaar-void';
import { CustomerReceipt } from '@/components/customer-receipt';
import { CustomerReminder } from '@/components/customer-reminder';
import type { ReminderLanguage } from '@/lib/udhaar-reminder';
import { ledgerLabels } from '@/lib/i18n/ledger';
import { CustomerRepayment } from '@/components/customer-repayment';
import { calculatePartyBalance, toPaise } from '@/lib/calculations';
import { generateId, getAllTransactions } from '@/lib/db';
import type { RepaymentReview } from '@/lib/udhaar-repayment';
import type { Transaction } from '@/lib/types';
import { Card } from '@/components/ui/card';
import { filterCustomers, getCustomerUdhaarHistory, type CustomerUdhaar } from '@/lib/udhaar-history';


function customerHistoryId(key: string) {
  return 'udhaar-customer-' + encodeURIComponent(key);
}

function CustomerCard({ customer, language, ledger, refresh, outstanding, today, reminders, historyUnavailable, onUndoReminder, onSave }: { customer: CustomerUdhaar; ledger: Transaction[]; outstanding: ReadonlyMap<string, number>; today: string; reminders: ReminderRecord[]; historyUnavailable: boolean; onUndoReminder: (record: ReminderRecord) => 'removed' | 'missing' | 'changed'; refresh: () => Promise<void>; language: ReminderLanguage; onSave: (review: RepaymentReview) => Promise<'saved' | 'changed'> }) {
  const c = ledgerLabels(language);
  const date = new Intl.DateTimeFormat(c.locale, { dateStyle: 'medium' });
  return (
    <details id={customerHistoryId(customer.key)} className="group rounded-xl border bg-card shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 break-words font-semibold text-foreground">{customer.name}</span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-right">
            <span className="block font-bold tabular-nums">{c.money(customer.balance)}</span>
            <span className="block text-xs text-muted-foreground">{c.text('outstanding')}</span>
          </span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 group-open:rotate-180" />
        </span>
      </summary>
      <div className="space-y-4 border-t p-4">
        {customer.excessRepayment > 0 && <p className="rounded-lg bg-muted p-3 text-sm">
          {c.excessHistory(customer.excessRepayment)} {c.text('checkEntries')}
        </p>}
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt>{c.text('given')}</dt><dd className="font-semibold">{c.money(customer.given)}</dd></div>
          <div><dt>{c.text('repaid')}</dt><dd className="font-semibold">{c.money(customer.repaid)}</dd></div>
        </dl>
        <CustomerRepayment name={customer.name} balance={customer.balance} language={language} onSave={onSave} />
        <ReminderHistory records={reminders} language={language} unavailable={historyUnavailable} onUndo={onUndoReminder} />
        <CustomerReminder name={customer.name} balance={customer.balance} language={language} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{c.text('history')}</h2>
          <PdfDownloadButton language={language} size="compact" getDocument={() => customerStatementPdf(customer, language)} />
        </div>
        {customer.entries.some(entry => entry.udhaarDueDate && !entry.udhaarVoid) && <p className="text-xs text-muted-foreground">
          {{ en: 'For due dates, recorded repayments cover the oldest credit entries first.',
            hi: 'देय तारीखों के लिए दर्ज भुगतान पहले सबसे पुराने उधार में गिना जाता है।',
            mr: 'देय तारखांसाठी नोंदवलेली परतफेड आधी सर्वात जुन्या उधारीत धरली जाते.' }[language]}
        </p>}
        <ul className="divide-y border-t">
          {customer.entries.map(entry => {
            const entryDate = new Date(entry.date);
            return <li key={entry.id} className="flex flex-wrap justify-between gap-x-3 py-2 text-sm">
              <div>
                <p>{entry.type === 'udhaar_given' ? c.text('creditEntry') : c.text('repayment')}</p>
                <p className="text-xs text-muted-foreground">
                  {Number.isNaN(+entryDate) ? c.text('unknownDate') : <time dateTime={entry.date}>{date.format(entryDate)}</time>}
                </p>
              </div>
              <span className="font-semibold tabular-nums">{c.money(entry.amount)}</span>
              <UdhaarDueDate entry={entry} language={language} refresh={refresh}
                outstandingPaise={outstanding.get(entry.id)} today={today} />
              <VoidedEntryNote entry={entry} language={language} />
              {entry.udhaarVoid ? <UdhaarVoid entry={entry} ledger={ledger} language={language} refresh={refresh} /> :
                entry.type === 'udhaar_repaid' && <CustomerReceipt entry={entry} language={language} />}
            </li>;
          })}
        </ul>
      </div>
    </details>
  );
}

export default function UdhaarPage() {
  const { ledger, loading, error, saveTransaction, refresh } = useTransactions();
  const { settings: { language } } = useSettings();
  const c = ledgerLabels(language);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [historyUnavailable, setHistoryUnavailable] = useState(false);
  useEffect(() => {
    function load() {
      try {
        setReminders(readReminderHistory(localStorage));
        setHistoryUnavailable(false);
      } catch {
        setReminders([]);
        setHistoryUnavailable(true);
      }
    }
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key === reminderHistoryKey) load();
    }
    load();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const reminderHistory = useMemo(() => {
    const byCustomer = new Map<string, ReminderRecord[]>();
    for (const reminder of reminders) {
      const customer = byCustomer.get(reminder.customerKey) ?? [];
      customer.push(reminder);
      byCustomer.set(reminder.customerKey, customer);
    }
    return byCustomer;
  }, [reminders]);

  function markSent(customer: CollectionCustomer, period: CollectionPeriod) {
    setReminders(recordUdhaarReminder(localStorage, customer, period, generateId(), new Date()));
    setHistoryUnavailable(false);
  }

  function undoReminder(record: ReminderRecord) {
    const result = undoUdhaarReminder(localStorage, record);
    setReminders(result.history);
    setHistoryUnavailable(false);
    return result.status;
  }

  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setTick(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const customers = useMemo(() => getCustomerUdhaarHistory(ledger), [ledger]);
  const visible = useMemo(() => filterCustomers(customers, search), [customers, search]);
  const collectionsSnapshot = useMemo(() => {
    const now = new Date(Math.max(tick, Date.now()));
    const balances = new Map<string, number>();
    for (const customer of customers) {
      for (const [id, amount] of outstandingCreditByEntry(customer.entries, now)) balances.set(id, amount);
    }
    return { outstanding: balances, today: localUdhaarDay(now) };
  }, [customers, tick]);
  const { outstanding, today } = collectionsSnapshot;
  const groups = useMemo(() => summarizeUdhaarCollections(visible, outstanding, today), [visible, outstanding, today]);

  function openCustomer(key: string) {
    const history = document.getElementById(customerHistoryId(key));
    if (!(history instanceof HTMLDetailsElement)) return;
    history.open = true;
    const summary = history.querySelector('summary');
    summary?.focus({ preventScroll: true });
    summary?.scrollIntoView({ block: 'start' });
  }
  const totalOutstanding = customers.reduce((sum, customer) => sum + customer.balance, 0);

  async function recordRepayment(review: RepaymentReview) {
    const latest = await getAllTransactions();
    const balancePaise = toPaise(calculatePartyBalance(latest, review.entry.partyName!));
    if (balancePaise <= 0 || balancePaise !== review.balancePaise) {
      await refresh();
      return 'changed' as const;
    }
    await saveTransaction(review.entry);
    return 'saved' as const;
  }

  return (
    <main lang={language} className="min-h-screen gradient-mesh md:pl-64">
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 pb-28 md:px-8">
        <header>
          <h1 className="text-xl font-bold text-navy md:text-2xl">{c.text('udhaar')}</h1>
          <p className="text-sm text-muted-foreground">{c.text('udhaarSubtitle')}</p>
        </header>
        {loading ? <p role="status">{c.text('loading')}</p> : error ?
          <p role="alert">{c.text('ledgerError')}</p> : <>
            <Card className="flex items-center justify-between border-destructive/20 bg-destructive/5 p-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{c.text('totalOutstanding')}</p>
                <p className="text-2xl font-bold text-destructive tabular-nums">{c.money(totalOutstanding)}</p>
              </div>
              <HandCoins aria-hidden="true" className="h-6 w-6 text-destructive" />
            </Card>
            {customers.length > 0 && <div>
              <label htmlFor="customer-search" className="mb-1 block text-sm font-medium">{c.text('customerSearch')}</label>
              <input id="customer-search" type="search" value={search} onChange={event => setSearch(event.target.value)}
                className="w-full rounded-xl border bg-card px-4 py-3" />
            </div>}
            <UdhaarCollections groups={groups} language={language} openCustomer={openCustomer} history={reminderHistory} markSent={markSent} today={today} historyUnavailable={historyUnavailable} />
            {visible.length === 0 ? <p role="status" className="text-sm text-muted-foreground">
              {customers.length ? c.text('noCustomers') : c.text('noNamed')}
            </p> : <div className="space-y-2">
              {visible.map(customer => <CustomerCard key={customer.key} customer={customer} language={language} ledger={ledger} refresh={refresh} outstanding={outstanding} today={today} reminders={reminderHistory.get(customer.key) ?? []} historyUnavailable={historyUnavailable} onUndoReminder={undoReminder} onSave={recordRepayment} />)}
            </div>}
          </>}
      </div>
    </main>
  );
}
