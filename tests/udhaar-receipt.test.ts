import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRepaymentReceipt } from '../lib/udhaar-receipt';
import type { Transaction } from '../lib/types';

const entry: Transaction = {
  id: 'sample', description: 'Udhaar repayment', date: new Date(2026, 11, 10, 12).toISOString(),
  createdAt: 0, type: 'udhaar_repaid', amount: 300.25, partyName: ' Sample Customer ',
};

test('receipt uses the saved customer, payment and local date', () => {
  assert.equal(createRepaymentReceipt(entry, 'en'),
    'Udhaar Repayment Receipt\nCustomer: Sample Customer\nPayment received: ₹300.25\nDate: 10 December 2026\n\nThank you for your payment.');
  const later = { ...entry, id: 'later', amount: 800 };
  assert.notEqual(createRepaymentReceipt(later, 'en'), createRepaymentReceipt(entry, 'en'));
  assert.match(createRepaymentReceipt(entry, 'hi')!, /उधार भुगतान की रसीद\nग्राहक: Sample Customer\nप्राप्त भुगतान:/u);
  assert.match(createRepaymentReceipt(entry, 'mr')!, /उधारी परतफेडीची पावती\nग्राहक: Sample Customer\nमिळालेली रक्कम:/u);
});

test('incomplete and non-repayment rows do not create receipts', () => {
  for (const patch of [
    { type: 'udhaar_given' as const }, { partyName: '' }, { date: 'bad' },
    { amount: Number.NaN }, { amount: 0 }, { amount: -50 },
  ]) assert.equal(createRepaymentReceipt({ ...entry, ...patch }, 'en'), null);
});
