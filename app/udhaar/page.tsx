'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, HandCoins } from 'lucide-react';
import { useSettings, useTransactions } from '@/hooks/use-transactions';
import { PdfDownloadButton } from '@/components/pdf-download-button';
import { customerStatementPdf } from '@/lib/pdf-reports';
import { CustomerReceipt } from '@/components/customer-receipt';
import { CustomerReminder } from '@/components/customer-reminder';
import type { ReminderLanguage } from '@/lib/udhaar-reminder';
import { CustomerRepayment } from '@/components/customer-repayment';
import { calculatePartyBalance, toPaise } from '@/lib/calculations';
import { getAllTransactions } from '@/lib/db';
import type { RepaymentReview } from '@/lib/udhaar-repayment';
import { Card } from '@/components/ui/card';
import { filterCustomers, getCustomerUdhaarHistory, type CustomerUdhaar } from '@/lib/udhaar-history';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 });
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });

function CustomerCard({ customer, language, onSave }: { customer: CustomerUdhaar; language: ReminderLanguage; onSave: (review: RepaymentReview) => Promise<'saved' | 'changed'> }) {
  return (
    <details className="group rounded-xl border bg-card shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 break-words font-semibold text-foreground">{customer.name}</span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-right">
            <span className="block font-bold tabular-nums">{money.format(customer.balance)}</span>
            <span className="block text-xs text-muted-foreground">Outstanding</span>
          </span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 group-open:rotate-180" />
        </span>
      </summary>
      <div className="space-y-4 border-t p-4">
        {customer.excessRepayment > 0 && <p className="rounded-lg bg-muted p-3 text-sm">
          Recorded repayments exceed recorded credit by <strong>{money.format(customer.excessRepayment)}</strong>.
          Check the customer name and the entries below.
        </p>}
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt>Total credit given</dt><dd className="font-semibold">{money.format(customer.given)}</dd></div>
          <div><dt>Total repaid</dt><dd className="font-semibold">{money.format(customer.repaid)}</dd></div>
        </dl>
        <CustomerRepayment name={customer.name} balance={customer.balance} onSave={onSave} />
        <CustomerReminder name={customer.name} balance={customer.balance} language={language} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Udhaar history</h2>
          <PdfDownloadButton language={language} size="compact" getDocument={() => customerStatementPdf(customer, language)} />
        </div>
        <ul className="divide-y border-t">
          {customer.entries.map(entry => {
            const entryDate = new Date(entry.date);
            return <li key={entry.id} className="flex flex-wrap justify-between gap-x-3 py-2 text-sm">
              <div>
                <p>{entry.type === 'udhaar_given' ? 'Credit given' : 'Repayment'}</p>
                <p className="text-xs text-muted-foreground">
                  {Number.isNaN(+entryDate) ? 'Date unavailable' : <time dateTime={entry.date}>{date.format(entryDate)}</time>}
                </p>
              </div>
              <span className="font-semibold tabular-nums">{money.format(entry.amount)}</span>
              {entry.type === 'udhaar_repaid' && <CustomerReceipt entry={entry} language={language} />}
            </li>;
          })}
        </ul>
      </div>
    </details>
  );
}

export default function UdhaarPage() {
  const { transactions, loading, error, saveTransaction, refresh } = useTransactions();
  const { settings: { language } } = useSettings();
  const [search, setSearch] = useState('');
  const customers = useMemo(() => getCustomerUdhaarHistory(transactions), [transactions]);
  const visible = filterCustomers(customers, search);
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
    <main className="min-h-screen gradient-mesh md:pl-64">
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 pb-28 md:px-8">
        <header>
          <h1 className="text-xl font-bold text-navy md:text-2xl">Udhaar Management</h1>
          <p className="text-sm text-muted-foreground">Customer balances and repayment history</p>
        </header>
        {loading ? <p role="status">Loading Udhaar history…</p> : error ?
          <p role="alert">Could not read the ledger. Reload the page to try again.</p> : <>
            <Card className="flex items-center justify-between border-destructive/20 bg-destructive/5 p-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Total Outstanding Udhaar</p>
                <p className="text-2xl font-bold text-destructive tabular-nums">{money.format(totalOutstanding)}</p>
              </div>
              <HandCoins aria-hidden="true" className="h-6 w-6 text-destructive" />
            </Card>
            {customers.length > 0 && <div>
              <label htmlFor="customer-search" className="mb-1 block text-sm font-medium">Search customer by name</label>
              <input id="customer-search" type="search" value={search} onChange={event => setSearch(event.target.value)}
                className="w-full rounded-xl border bg-card px-4 py-3" />
            </div>}
            {visible.length === 0 ? <p role="status" className="text-sm text-muted-foreground">
              {customers.length ? 'No customers match your search.' : 'No named customer Udhaar entries yet.'}
            </p> : <div className="space-y-2">
              {visible.map(customer => <CustomerCard key={customer.key} customer={customer} language={language} onSave={recordRepayment} />)}
            </div>}
          </>}
      </div>
    </main>
  );
}
