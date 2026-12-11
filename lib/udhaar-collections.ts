import { differenceInCalendarDays } from 'date-fns';
import { isUdhaarDueDate, udhaarDueStatus } from './udhaar-due-dates';
import type { CustomerUdhaar } from './udhaar-history';

export const collectionPeriods = ['overdue', 'today', 'upcoming'] as const;
export type CollectionPeriod = typeof collectionPeriods[number];
export type CollectionCustomer = {
  key: string;
  name: string;
  firstDueDate: string;
  amountPaise: number;
  amountsByDate: Map<string, number>;
};
export type CollectionGroup = { totalPaise: number; customers: CollectionCustomer[] };

export function summarizeUdhaarCollections(
  customers: readonly CustomerUdhaar[],
  balances: ReadonlyMap<string, number>,
  today: string,
): Record<CollectionPeriod, CollectionGroup> {
  const result: Record<CollectionPeriod, CollectionGroup> = {
    overdue: { totalPaise: 0, customers: [] },
    today: { totalPaise: 0, customers: [] },
    upcoming: { totalPaise: 0, customers: [] },
  };
  for (const customer of customers) {
    const totals = new Map<CollectionPeriod, CollectionCustomer>();
    for (const entry of customer.entries) {
      const amountPaise = balances.get(entry.id) ?? 0;
      const date = entry.udhaarDueDate;
      if (entry.type !== 'udhaar_given' || entry.udhaarVoid || amountPaise <= 0 || !isUdhaarDueDate(date)) continue;
      const status = udhaarDueStatus(date, amountPaise, today);
      if (status === 'undated') continue;
      const period = status === 'scheduled' ? 'upcoming' : status;
      const summary = totals.get(period) ?? { key: customer.key, name: customer.name, firstDueDate: date, amountPaise: 0, amountsByDate: new Map<string, number>() };
      summary.amountPaise += amountPaise;
      summary.amountsByDate.set(date, (summary.amountsByDate.get(date) ?? 0) + amountPaise);
      if (date < summary.firstDueDate) summary.firstDueDate = date;
      totals.set(period, summary);
    }
    for (const [period, summary] of totals) {
      result[period].totalPaise += summary.amountPaise;
      result[period].customers.push(summary);
    }
  }
  for (const group of Object.values(result)) {
    group.customers.sort((a, b) => a.firstDueDate.localeCompare(b.firstDueDate) ||
      b.amountPaise - a.amountPaise || (a.key < b.key ? -1 : a.key === b.key ? 0 : 1));
  }
  return result;
}

export const followUpFilters = ['all', 'never', 'sevenDays'] as const;
export type FollowUpFilter = typeof followUpFilters[number];

export function matchesFollowUp(filter: FollowUpFilter, lastSentAt: string | undefined, today: string) {
  if (filter === 'all') return true;
  if (filter === 'never') return lastSentAt === undefined;
  if (lastSentAt === undefined) return false;
  const sent = new Date(lastSentAt);
  if (!Number.isFinite(+sent)) return false;
  return differenceInCalendarDays(new Date(today + 'T00:00:00'), sent) >= 7;
}
