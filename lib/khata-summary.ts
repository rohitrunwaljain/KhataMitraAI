import { format } from 'date-fns';
import { toPaise } from './calculations';
import { range } from './reporting-periods';
import type { Transaction, TransactionType } from './types';

export const khataPeriods = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
] as const;

export type KhataPeriod = typeof khataPeriods[number]['key'];

export function khataDates(period: KhataPeriod, now: Date) {
  const [start, end] = range(period, now);
  return { fromDate: format(start, 'yyyy-MM-dd'), toDate: format(end, 'yyyy-MM-dd') };
}

export const khataTypes: { key: TransactionType; label: string }[] = [
  { key: 'sale', label: 'Sales' },
  { key: 'purchase', label: 'Purchases' },
  { key: 'expense', label: 'Expenses' },
  { key: 'receipt', label: 'Receipts' },
  { key: 'supplier_payment', label: 'Supplier Payments' },
  { key: 'udhaar_given', label: 'Udhaar Given' },
  { key: 'udhaar_repaid', label: 'Udhaar Repaid' },
];

export function summarizeKhata(transactions: Transaction[]) {
  const totals = new Map<TransactionType, number>();
  let count = 0;
  for (const tx of transactions) {
    if (tx.udhaarVoid) continue;
    count++;
    totals.set(tx.type, (totals.get(tx.type) ?? 0) + toPaise(tx.amount));
  }
  return {
    count,
    totals: khataTypes.flatMap(type => {
      const paise = totals.get(type.key);
      return paise === undefined ? [] : [{ ...type, paise }];
    }),
  };
}
