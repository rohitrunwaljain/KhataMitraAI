import type { Transaction } from './types';

export interface DashboardStats {
  todaySales: number;
  todayPurchases: number;
  todayExpenses: number;
  todayReceipts: number;
  todaySupplierPayments: number;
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
  let todayTransactionCount = 0;

  for (const tx of transactions) {
    if (isToday(tx.date)) {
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
        case 'supplier_payment':
          todaySupplierPayments += tx.amount;
          break;
      }
    }
  }

  const totalUdhaarOutstanding = calculateTotalUdhaar(transactions);
  const recentTransactions = transactions.slice(0, 8);

  return {
    todaySales,
    todayPurchases,
    todayExpenses,
    todayReceipts,
    todaySupplierPayments,
    totalUdhaarOutstanding,
    todayTransactionCount,
    recentTransactions,
  };
}

/** Calculate total outstanding Udhaar across all parties. */
export function calculateTotalUdhaar(transactions: Transaction[]): number {
  let total = 0;
  for (const tx of transactions) {
    if (tx.type === 'udhaar_given') total += tx.amount;
    if (tx.type === 'udhaar_repaid') total -= tx.amount;
  }
  return Math.max(0, total);
}

/** Calculate outstanding Udhaar for a specific party by name. */
export function calculatePartyBalance(transactions: Transaction[], partyName: string): number {
  let balance = 0;
  const normalized = partyName.toLowerCase().trim();
  for (const tx of transactions) {
    if (tx.partyName && tx.partyName.toLowerCase().trim() === normalized) {
      if (tx.type === 'udhaar_given') balance += tx.amount;
      if (tx.type === 'udhaar_repaid') balance -= tx.amount;
    }
  }
  return Math.max(0, balance);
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
  const names = new Set<string>();
  for (const tx of transactions) {
    if (tx.partyName) names.add(tx.partyName);
  }
  return Array.from(names).sort();
}

/** Filter transactions by date range and search query. */
export function filterTransactions(
  transactions: Transaction[],
  filters: { search?: string; type?: string | null; fromDate?: string | null; toDate?: string | null },
): Transaction[] {
  return transactions.filter((tx) => {
    if (filters.type && tx.type !== filters.type) return false;
    if (filters.fromDate && tx.date < filters.fromDate) return false;
    if (filters.toDate && tx.date > filters.toDate + 'T23:59:59') return false;
    if (filters.search) {
      const q = filters.search.toLowerCase();
      const matches =
        tx.description.toLowerCase().includes(q) ||
        (tx.partyName?.toLowerCase().includes(q) ?? false) ||
        tx.type.toLowerCase().includes(q) ||
        String(tx.amount).includes(q);
      if (!matches) return false;
    }
    return true;
  });
}
