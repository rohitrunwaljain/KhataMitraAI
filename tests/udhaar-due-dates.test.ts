import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isUdhaarDueDate, localUdhaarDay, outstandingCreditByEntry, udhaarDueStatus } from '../lib/udhaar-due-dates';
import { createLedgerBackup } from '../lib/ledger-backup';
import { parseLedgerBackup, planLedgerRestore } from '../lib/ledger-restore';
import type { Transaction } from '../lib/types';

const now = new Date(2026, 11, 11, 0, 30);
const credit: Transaction = {
  id: 'old', type: 'udhaar_given', partyName: 'Demo', amount: 100.25, description: 'Credit',
  date: '2026-12-01T07:00:00Z', createdAt: 1, udhaarDueDate: '2026-12-09',
};
const newer = { ...credit, id: 'new', date: '2026-12-05T07:00:00Z', udhaarDueDate: '2026-12-11' };
const repayment: Transaction = {
  ...credit, id: 'paid', type: 'udhaar_repaid', amount: 130.50, udhaarDueDate: undefined,
};

test('local-day due status handles valid dates, paid balances and leap days', () => {
  const today = localUdhaarDay(now);
  assert.equal(today, '2026-12-11');
  assert.equal(udhaarDueStatus('2026-12-10', 1, today), 'overdue');
  assert.equal(udhaarDueStatus(today, 1, today), 'today');
  assert.equal(udhaarDueStatus('2026-12-12', 1, today), 'scheduled');
  assert.equal(udhaarDueStatus('2026-12-10', 0, today), 'scheduled');
  assert.equal(udhaarDueStatus(undefined, 100, today), 'undated');
  assert.equal(isUdhaarDueDate('2024-02-29'), true);
  for (const invalid of ['2026-02-29', '2026-04-31', '2026-1-01', '2026-12-11T00:00:00Z']) {
    assert.equal(isUdhaarDueDate(invalid), false);
  }
});

test('allocates repayments oldest first in paise, ignoring voided and future entries', () => {
  const future = { ...repayment, id: 'future', date: '2099-01-01T00:00:00Z' };
  const voided = { ...repayment, udhaarVoid: { reason: 'Duplicate', voidedAt: now.toISOString() } };
  assert.deepEqual([...outstandingCreditByEntry([newer, repayment, credit, future], now)], [['old', 0], ['new', 7000]]);
  assert.deepEqual([...outstandingCreditByEntry([newer, credit, voided, future], now)], [['old', 10025], ['new', 10025]]);
  assert.deepEqual([...outstandingCreditByEntry([newer, { ...repayment, amount: 1000 }, credit], now)], [['old', 0], ['new', 0]]);
});

test('JSON backups preserve dates and detect differences from older copies', () => {
  const parsed = parseLedgerBackup(createLedgerBackup([credit], now).json).transactions;
  assert.deepEqual(parsed, [credit]);
  assert.deepEqual(planLedgerRestore(parsed, [{ ...credit, udhaarDueDate: undefined }]).conflicts, [credit.id]);
  for (const entry of [{ ...credit, udhaarDueDate: '2026-02-30' }, { ...repayment, udhaarDueDate: credit.udhaarDueDate }]) {
    assert.throws(() => parseLedgerBackup(createLedgerBackup([entry], now).json), /Invalid transaction/);
  }
});
