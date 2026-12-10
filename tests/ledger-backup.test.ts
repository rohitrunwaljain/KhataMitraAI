import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLedgerBackup } from '../lib/ledger-backup';
import type { Transaction } from '../lib/types';

const localTime = new Date(2026, 11, 10, 0, 1, 5);

test('versioned backup preserves saved records and metadata without mutating the ledger', () => {
  const sale: Transaction = { id: 'sale', type: 'sale', amount: 120.25, description: 'Sample sale',
    category: 'Other', date: localTime.toISOString(), createdAt: +localTime };
  const payment: Transaction = { ...sale, id: 'repayment', type: 'udhaar_repaid',
    partyName: 'नमुना ग्राहक', amount: 35.75, paymentMethod: 'upi' };
  const entries = [sale, payment];
  const original = structuredClone(entries);
  const backup = createLedgerBackup(entries, localTime);
  assert.equal(backup.filename, 'khatamitra-ledger-2026-12-10_000105.json');
  assert.deepEqual(JSON.parse(backup.json), {
    format: 'khatamitra-ledger', version: 1, exportedAt: localTime.toISOString(),
    transactionCount: 2, transactions: original,
  });
  assert.deepEqual(entries, original);
});

test('an empty snapshot accurately represents a zero-entry ledger', () => {
  const parsed = JSON.parse(createLedgerBackup([], localTime).json);
  assert.equal(parsed.transactionCount, 0);
  assert.deepEqual(parsed.transactions, []);
});
