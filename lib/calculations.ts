import { addDays, parseISO } from 'date-fns';
import type { Transaction } from './types';

export interface DashboardStats {
  todaySales: number;
  todayPurchases: number;
  todayExpenses: number;
  todayReceipts: number;
  todaySupplierPayments: number;
  todayUdhaarGiven: number;
  todayUdhaarRepaid: number;
  totalUdhaarOutstanding: number;
  todayTransactionCount: number;
  recentTransactions: Transaction[];
}

function isToday(dateStr: string): boolean {
  const today = new Date();
  const date = new Date(dateStr);
  return (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  );
}

export function calculateDashboardStats(transactions: Transaction[]): DashboardStats {
  let todaySales = 0;
  let todayPurchases = 0;
  let todayExpenses = 0;
  let todayReceipts = 0;
  let todaySupplierPayments = 0;
  let todayUdhaarGiven = 0;
  let todayUdhaarRepaid = 0;
  let todayTransactionCount = 0;

  for (const tx of transactions) {
    if (!tx.udhaarVoid && isToday(tx.date)) {
      todayTransactionCount++;
      switch (tx.type) {
        case 'sale':
          todaySales += tx.amount;
          break;
        case 'purchase':
          todayPurchases += tx.amount;
          break;
        case 'expense':
          todayExpenses += tx.amount;
          break;
        case 'receipt':
          todayReceipts += tx.amount;
          break;
        case 'udhaar_given':
          todayUdhaarGiven += tx.amount;
          break;
        case 'udhaar_repaid':
          todayUdhaarRepaid += tx.amount;
          break;
        case 'supplier_payment':
          todaySupplierPayments += tx.amount;
          break;
      }
    }
  }

  const totalUdhaarOutstanding = calculateTotalUdhaar(transactions);
  const recentTransactions = transactions.filter(tx => !tx.udhaarVoid).slice(0, 8);

  return {
    todaySales,
    todayPurchases,
    todayExpenses,
    todayReceipts,
    todaySupplierPayments,
    todayUdhaarGiven,
    todayUdhaarRepaid,
    totalUdhaarOutstanding,
    todayTransactionCount,
    recentTransactions,
  };
}

export function normalizeParty(name = ''): string {
  return name.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getUdhaarBalances(transactions: Transaction[]): Map<string, number> {
  const balances = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.udhaarVoid || (tx.type !== 'udhaar_given' && tx.type !== 'udhaar_repaid')) continue;
    const key = normalizeParty(tx.partyName);
    const amount = tx.type === 'udhaar_given' ? tx.amount : -tx.amount;
    balances.set(key, (balances.get(key) ?? 0) + amount);
  }
  return balances;
}

/** Calculate total outstanding Udhaar across all parties. */
export function calculateTotalUdhaar(transactions: Transaction[]): number {
  return Array.from(getUdhaarBalances(transactions).values())
    .reduce((total, balance) => total + Math.max(0, balance), 0);
}

/** Calculate outstanding Udhaar for a specific party by name. */
export function calculatePartyBalance(transactions: Transaction[], partyName: string): number {
  return Math.max(0, getUdhaarBalances(transactions).get(normalizeParty(partyName)) ?? 0);
}

/** Get last N days of sales for charting. */
export function getSalesByDay(transactions: Transaction[], days: number = 7): { date: string; label: string; sales: number; expenses: number }[] {
  const result: { date: string; label: string; sales: number; expenses: number }[] = [];
  const now = new Date();

  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(now);
    day.setDate(now.getDate() - i);
    const dateStr = day.toISOString().split('T')[0];
    const label = day.toLocaleDateString('en-IN', { weekday: 'short' });

    let sales = 0;
    let expenses = 0;
    for (const tx of transactions) {
      const txDate = new Date(tx.date);
      if (
        txDate.getFullYear() === day.getFullYear() &&
        txDate.getMonth() === day.getMonth() &&
        txDate.getDate() === day.getDate()
      ) {
        if (tx.type === 'sale') sales += tx.amount;
        if (tx.type === 'expense') expenses += tx.amount;
      }
    }
    result.push({ date: dateStr, label, sales, expenses });
  }

  return result;
}

/** Get unique party names from transactions. */
export function getPartyNames(transactions: Transaction[]): string[] {
  const names = new Map<string, string>();
  for (const { partyName } of transactions) {
    const key = normalizeParty(partyName);
    if (partyName && key && !names.has(key)) names.set(key, partyName.trim());
  }
  return Array.from(names.values()).sort();
}

/** Filter transactions by date range and search query. */
export function filterTransactions(
  transactions: Transaction[],
  filters: { search?: string; type?: string | null; fromDate?: string | null; toDate?: string | null },
): Transaction[] {
  const start = filters.fromDate ? +parseISO(filters.fromDate) : -Infinity;
  // The end date is inclusive in the device's local calendar.
  const end = filters.toDate ? +addDays(parseISO(filters.toDate), 1) : Infinity;
  const query = filters.search?.trim().toLowerCase();
  return transactions.filter((tx) => {
    if (filters.type && tx.type !== filters.type) return false;
    if ((filters.fromDate || filters.toDate) && !(Date.parse(tx.date) >= start && Date.parse(tx.date) < end)) return false;
    if (query) {
      const matches =
        tx.description.toLowerCase().includes(query) ||
        (tx.partyName?.toLowerCase().includes(query) ?? false) ||
        tx.type.toLowerCase().includes(query) ||
        String(tx.amount).includes(query);
      if (!matches) return false;
    }
    return true;
  });
}

export function toPaise(amount: number) {
  return Math.round(amount * 100);
}
