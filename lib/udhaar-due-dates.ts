import { format } from 'date-fns';
import { toPaise } from './calculations';
import type { Transaction } from './types';

export function isUdhaarDueDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function udhaarDueStatus(date: string | undefined, outstandingPaise: number, today: string) {
  if (!isUdhaarDueDate(date)) return 'undated';
  if (outstandingPaise <= 0 || date > today) return 'scheduled';
  return date === today ? 'today' : 'overdue';
}

/** Entries belong to a single named customer. Apply unallocated repayments to the oldest credits first. */
export function outstandingCreditByEntry(entries: readonly Transaction[], now: Date) {
  const active = entries.filter(entry => !entry.udhaarVoid && Date.parse(entry.date) <= +now);
  let repaid = active.reduce((total, entry) =>
    entry.type === 'udhaar_repaid' ? total + toPaise(entry.amount) : total, 0);
  const credits = active.filter(entry => entry.type === 'udhaar_given').sort((a, b) =>
    Date.parse(a.date) - Date.parse(b.date) || a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id === b.id ? 0 : 1));
  const balances = new Map<string, number>();
  for (const credit of credits) {
    const amount = toPaise(credit.amount);
    const applied = Math.min(amount, repaid);
    balances.set(credit.id, amount - applied);
    repaid -= applied;
  }
  return balances;
}

export function localUdhaarDay(now: Date) {
  return format(now, 'yyyy-MM-dd');
}
