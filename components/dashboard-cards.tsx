'use client';

import { ShoppingCart, PackageCheck, Wallet, Receipt, HandCoins, ArrowUpRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { ledgerLabels, type LedgerLanguage } from '@/lib/i18n/ledger';
import { copy } from '@/lib/khata';
import type { DashboardStats } from '@/lib/calculations';

export function DashboardCards({ stats, language }: { stats: DashboardStats; language: LedgerLanguage }) {
  const c = ledgerLabels(language);
  const text = copy[language];
  const cards = [
    { label: text.sale, amount: stats.todaySales, icon: ShoppingCart, tone: 'bg-sky-100 text-sky-900' },
    { label: text.expense, amount: stats.todayExpenses, icon: Wallet, tone: 'bg-amber-100 text-amber-900' },
    { label: text.receipt, amount: stats.todayReceipts, icon: Receipt, tone: 'bg-teal-100 text-teal-900' },
    { label: text.purchase, amount: stats.todayPurchases, icon: PackageCheck, tone: 'bg-slate-100 text-slate-900' },
    { label: text.supplier_payment, amount: stats.todaySupplierPayments, icon: ArrowUpRight, tone: 'bg-amber-100 text-amber-900' },
    { label: c.text('totalOutstanding'), amount: stats.totalUdhaarOutstanding, icon: HandCoins, tone: 'bg-red-100 text-red-900' },
  ];
  return <dl className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3">
    {cards.map(({ label, amount, icon: Icon, tone }) => <Card key={label} className="min-w-0 space-y-1.5 p-3 sm:p-4">
      <dt className="flex min-w-0 items-center gap-2 text-sm font-medium text-muted-foreground">
        <span className={'flex h-7 w-7 shrink-0 items-center justify-center rounded-md ' + tone}>
          <Icon aria-hidden="true" className="h-4 w-4" />
        </span>
        <span className="min-w-0 break-words">{label}</span>
      </dt>
      <dd className="break-words text-lg font-bold tabular-nums text-navy sm:text-xl">{c.money(amount)}</dd>
    </Card>)}
  </dl>;
}
