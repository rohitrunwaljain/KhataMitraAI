import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterTransactions } from '../lib/calculations';
import { khataDates, summarizeKhata } from '../lib/khata-summary';
import type { Transaction } from '../lib/types';

function entry(id: string, date: Date, type: Transaction['type'], amount: number, partyName = 'Sample'): Transaction {
  return { id, date: date.toISOString(), createdAt: +date, type, amount, partyName, description: '' };
}

test('calendar shortcuts use a Monday start and the device-local date', () => {
  const now = new Date(2026, 0, 1, 0, 5);
  assert.deepEqual(khataDates('today', now), { fromDate: '2026-01-01', toDate: '2026-01-01' });
  assert.deepEqual(khataDates('week', now), { fromDate: '2025-12-29', toDate: '2026-01-01' });
  assert.deepEqual(khataDates('month', now), { fromDate: '2026-01-01', toDate: '2026-01-01' });
});

test('custom date includes both local midnight and the final millisecond', () => {
  const midnight = new Date(2026, 0, 1);
  const next = new Date(2026, 0, 2);
  const txs = [
    entry('before', new Date(+midnight - 1), 'sale', 10),
    entry('start', midnight, 'sale', 20),
    entry('end', new Date(+next - 1), 'udhaar_repaid', 30),
    entry('after', next, 'udhaar_repaid', 40),
  ];
  assert.deepEqual(filterTransactions(txs, khataDates('today', midnight)).map(tx => tx.id), ['start', 'end']);
  assert.deepEqual(filterTransactions(txs, { fromDate: '2026-01-02', toDate: '2026-01-01' }), []);
});

test('summary counts the same matching rows and keeps category totals separate in paise', () => {
  const date = new Date(2026, 0, 1, 12);
  const txs = [entry('one', date, 'sale', 100.25), entry('two', date, 'sale', 0.1),
    entry('three', date, 'udhaar_repaid', 50.25), entry('four', date, 'expense', 12, 'Other')];
  const filtered = filterTransactions(txs, { search: '  SaMpLe  ', ...khataDates('week', date) });
  assert.deepEqual(summarizeKhata(filtered), { count: 3, totals: [
    { key: 'sale', label: 'Sales', paise: 10035 },
    { key: 'udhaar_repaid', label: 'Udhaar Repaid', paise: 5025 },
  ] });
  assert.equal(summarizeKhata(filterTransactions(filtered, { type: 'udhaar_repaid' })).count, 1);
  assert.deepEqual(summarizeKhata([]), { count: 0, totals: [] });
});
