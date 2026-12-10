import { calculatePartyBalance, normalizeParty, toPaise } from './calculations';
import type { Transaction } from './types';

/** Match the existing named-party balance and exclude unrelated ledger entries. */
export function getCustomerUdhaarHistory(transactions: Transaction[]) {
  const groups = new Map<string, { name: string; entries: Transaction[]; given: number; repaid: number }>();
  for (const entry of transactions) {
    if (entry.type !== 'udhaar_given' && entry.type !== 'udhaar_repaid') continue;
    const key = normalizeParty(entry.partyName);
    if (!key) continue;
    const group = groups.get(key) ?? { name: entry.partyName!.trim(), entries: [], given: 0, repaid: 0 };
    group.entries.push(entry);
    if (!entry.udhaarVoid && entry.type === 'udhaar_given') group.given += toPaise(entry.amount);
    else if (!entry.udhaarVoid) group.repaid += toPaise(entry.amount);
    groups.set(key, group);
  }
  return Array.from(groups, ([key, group]) => ({
    ...group,
    given: group.given / 100,
    repaid: group.repaid / 100,
    excessRepayment: Math.max(0, group.repaid - group.given) / 100,
    key,
    balance: calculatePartyBalance(group.entries, group.name),
    entries: [...group.entries].sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || b.createdAt - a.createdAt),
  })).sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
}

export type CustomerUdhaar = ReturnType<typeof getCustomerUdhaarHistory>[number];

export function filterCustomers(customers: CustomerUdhaar[], search: string) {
  const query = normalizeParty(search);
  return query ? customers.filter(customer => customer.key.includes(query)) : customers;
}
