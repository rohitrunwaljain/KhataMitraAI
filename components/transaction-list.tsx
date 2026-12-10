'use client';

import Link from 'next/link';
import {
  ShoppingCart, PackageCheck, Wallet, Receipt, Truck, HandCoins, CircleDollarSign, ChevronRight,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { Transaction, TransactionType } from '@/lib/types';
import { ledgerLabels, type LedgerLanguage } from '@/lib/i18n/ledger';
import { TRANSACTION_TYPE_LABELS } from '@/lib/types';

const ICON_MAP: Record<TransactionType, React.ComponentType<{ className?: string }>> = {
  sale: ShoppingCart,
  purchase: PackageCheck,
  expense: Wallet,
  receipt: Receipt,
  supplier_payment: Truck,
  udhaar_given: HandCoins,
  udhaar_repaid: CircleDollarSign,
};

const TYPE_COLORS: Record<TransactionType, string> = {
  sale: 'text-primary bg-primary/10',
  purchase: 'text-navy bg-navy/10',
  expense: 'text-orange bg-orange/10',
  receipt: 'text-teal bg-teal/10',
  supplier_payment: 'text-orange bg-orange/10',
  udhaar_given: 'text-destructive bg-destructive/10',
  udhaar_repaid: 'text-teal bg-teal/10',
};

function formatTime(dateStr: string, locale: string): string {
  const date = new Date(dateStr);
  return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

function formatDate(dateStr: string, c: ReturnType<typeof ledgerLabels>): string {
  const date = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return c.text('today');
  if (date.toDateString() === yesterday.toDateString()) return c.text('yesterday');
  return date.toLocaleDateString(c.locale, { day: 'numeric', month: 'short' });
}

interface TransactionListProps {
  transactions: Transaction[];
  showAll?: boolean;
  emptyMessage?: string;
  language?: LedgerLanguage;
  renderAction?: (entry: Transaction) => React.ReactNode;
}

export function TransactionList({ transactions, showAll = false, emptyMessage = 'No transactions yet', language = 'en', renderAction }: TransactionListProps) {
  const c = ledgerLabels(language);
  if (transactions.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
      </div>
    );
  }

  const items = showAll ? transactions : transactions.slice(0, 6);

  return (
    <div className="space-y-2">
      {items.map((tx) => {
        const Icon = ICON_MAP[tx.type] ?? Receipt;
        const labels = TRANSACTION_TYPE_LABELS[tx.type];
        const action = renderAction?.(tx);
        return (
          <div
            key={tx.id}
            className={cn('flex items-center gap-3 rounded-xl border border-border bg-card p-3 hover:shadow-sm transition-shadow', action && 'flex-wrap')}
          >
            <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', TYPE_COLORS[tx.type])}>
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-foreground truncate">{language === 'en' ? labels.en : c.type(tx.type)}</p>
                {tx.partyName && (
                  <span className="text-xs text-muted-foreground truncate">· {tx.partyName}</span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {formatDate(tx.date, c)} · {formatTime(tx.date, c.locale)}
                {tx.paymentMethod && tx.paymentMethod !== 'cash' && ` · ${tx.paymentMethod.toUpperCase()}`}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-sm font-bold text-navy tabular-nums">
                {language === 'en' ? '₹' + tx.amount.toLocaleString('en-IN') : c.money(tx.amount)}
              </p>
            </div>
            {action}
          </div>
        );
      })}
      {!showAll && transactions.length > 6 && (
        <Link href="/khata" className="block">
          <Card className="p-3 flex items-center justify-center gap-1 text-sm text-primary hover:bg-primary/5 transition-colors cursor-pointer">
            View all {transactions.length} transactions
            <ChevronRight className="h-4 w-4" />
          </Card>
        </Link>
      )}
    </div>
  );
}
