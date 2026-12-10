import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyUdhaarVoid, previewUdhaarVoid, sameUdhaarVoid } from '../lib/udhaar-void';
import { previewAmountCorrection } from '../lib/udhaar-amount-correction';
import { previewNameCorrection } from '../lib/udhaar-name-correction';
import { getCustomerUdhaarHistory } from '../lib/udhaar-history';
import { createLedgerBackup } from '../lib/ledger-backup';
import { parseLedgerBackup, planLedgerRestore } from '../lib/ledger-restore';
import { createRepaymentReceipt } from '../lib/udhaar-receipt';
import { businessHealth } from '../lib/business-health';
import { calculateDashboardStats } from '../lib/calculations';
import { bahiKhataPdf, customerStatementPdf } from '../lib/pdf-reports';
import { summarizeKhata } from '../lib/khata-summary';
import type { Transaction } from '../lib/types';

const now = new Date();
const credit: Transaction = { id: 'credit', type: 'udhaar_given', amount: 1000, partyName: 'Demo',
  date: now.toISOString(), createdAt: +now, description: 'credit' };
const paid: Transaction = { ...credit, id: 'payment', type: 'udhaar_repaid', amount: 500, description: 'payment' };

test('voided repayment stays in history and no longer affects calculations, reports or receipts', () => {
  const review = previewUdhaarVoid([credit, paid], paid.id, ' Duplicate ')!;
  assert.deepEqual([review.before, review.after], [50000, 100000]);
  const updated = applyUdhaarVoid(review, now);
  assert.deepEqual(updated, { ...paid, udhaarVoid: { reason: 'Duplicate', voidedAt: now.toISOString() } });
  const ledger = [credit, updated];
  const [customer] = getCustomerUdhaarHistory(ledger);
  assert.equal(customer.balance, 1000);
  assert.equal(customer.repaid, 0);
  assert.equal(customer.entries.length, 2);
  assert.equal(createRepaymentReceipt(updated, 'en'), null);
  assert.equal(calculateDashboardStats(ledger).todayUdhaarRepaid, 0);
  assert.equal(businessHealth(ledger, 'today', now).count, 1);
  assert.equal(summarizeKhata(ledger).count, 1);
  assert.ok(!bahiKhataPdf(ledger, {}).lines.includes('payment'));
  assert.ok(!customerStatementPdf(customer, 'en').lines.some(line => line.endsWith('₹500')));
});

test('voided records cannot be edited again and changed previews cannot save', () => {
  const review = previewUdhaarVoid([credit, paid], credit.id, 'Mistake')!;
  const edited = applyUdhaarVoid(review, now);
  assert.equal(previewUdhaarVoid([edited], credit.id, 'Again'), null);
  assert.equal(previewAmountCorrection([edited], credit.id, '50'), null);
  assert.equal(previewNameCorrection([edited], credit.id, 'Other'), null);
  assert.equal(previewUdhaarVoid([credit], credit.id, '   '), null);
  assert.equal(sameUdhaarVoid(review, previewUdhaarVoid([credit], credit.id, 'Mistake')!), false);
});

test('backup and restore preserve void status and compare older active versions as conflicts', () => {
  const edited = applyUdhaarVoid(previewUdhaarVoid([paid], paid.id, 'Duplicate')!, now);
  const stored = parseLedgerBackup(createLedgerBackup([edited], now).json).transactions;
  assert.deepEqual(stored, [edited]);
  assert.deepEqual(planLedgerRestore(stored, [edited]).duplicates, [edited.id]);
  assert.deepEqual(planLedgerRestore([paid], stored).conflicts, [edited.id]);
});
