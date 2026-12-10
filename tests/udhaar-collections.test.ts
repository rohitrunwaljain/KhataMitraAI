import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeUdhaarCollections } from '../lib/udhaar-collections';
import { outstandingCreditByEntry } from '../lib/udhaar-due-dates';
import { filterCustomers, getCustomerUdhaarHistory } from '../lib/udhaar-history';
import type { Transaction } from '../lib/types';

const now = new Date('2026-12-11T12:00:00Z');
const today = '2026-12-11';
function credit(id: string, partyName: string, amount: number, day: string, udhaarDueDate?: string): Transaction {
  return { id, partyName, amount, date: day + 'T10:00:00Z', createdAt: 0, udhaarDueDate, type: 'udhaar_given', description: '' };
}
function report(entries: Transaction[], day = today, search = '') {
  const customers = getCustomerUdhaarHistory(entries);
  const balances = new Map(customers.flatMap(customer => [...outstandingCreditByEntry(customer.entries, now)]));
  return summarizeUdhaarCollections(filterCustomers(customers, search), balances, day);
}

test('groups remaining paise by customer and period, oldest due date first', () => {
  const first = credit('a', 'Demo A', 100.35, '2026-11-01', '2026-12-02');
  const entries = [
    first,
    credit('b', 'Demo A', 20, '2026-11-02', '2026-12-08'),
    credit('c', 'Demo A', 60, '2026-11-03', today),
    credit('d', 'Demo B', 500, '2026-11-03', '2026-12-06'),
    credit('e', 'Demo B', 250, '2026-11-03', '2026-12-13'),
    { ...first, id: 'repay', amount: 50.10, type: 'udhaar_repaid' as const, udhaarDueDate: undefined },
  ];
  const groups = report(entries);
  assert.deepEqual(groups.overdue.customers.map(row => [row.name, row.amountPaise, row.firstDueDate]), [
    ['Demo A', 7025, '2026-12-02'], ['Demo B', 50000, '2026-12-06'],
  ]);
  assert.equal(groups.overdue.totalPaise, 57025);
  assert.equal(groups.today.totalPaise, 6000);
  assert.equal(groups.upcoming.totalPaise, 25000);
  assert.equal(report(entries, today, 'Demo A').upcoming.totalPaise, 0);
  assert.equal(report(entries, '2026-12-12').overdue.totalPaise, 63025);
});

test('ignores unnamed, undated, paid, voided and future credits', () => {
  const paid = credit('a', 'Demo', 500, '2026-11-01', '2026-12-03');
  const groups = report([
    paid, { ...paid, id: 'paid', type: 'udhaar_repaid', udhaarDueDate: undefined },
    credit('b', 'Demo', 200, '2026-11-03'),
    credit('c', '', 400, '2026-11-03', '2026-12-04'),
    credit('d', 'Other', 500, '2026-12-12', '2026-12-13'),
    { ...paid, id: 'void', udhaarVoid: { reason: 'Duplicate', voidedAt: now.toISOString() } },
  ]);
  assert.deepEqual(Object.values(groups).map(group => group.totalPaise), [0, 0, 0]);
});
