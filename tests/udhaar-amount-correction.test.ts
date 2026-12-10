import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Transaction } from '../lib/types';
import { applyAmountCorrection, previewAmountCorrection, sameAmountCorrection } from '../lib/udhaar-amount-correction';
import { createRepaymentReceipt } from '../lib/udhaar-receipt';
import { createLedgerBackup } from '../lib/ledger-backup';
import { parseLedgerBackup, planLedgerRestore } from '../lib/ledger-restore';
import { getCustomerUdhaarHistory } from '../lib/udhaar-history';

const now = new Date('2026-12-10T08:00:00Z');
const credit: Transaction = { id: 'credit', type: 'udhaar_given', amount: 1000, partyName: 'Demo', description: '',
  date: now.toISOString(), createdAt: +now };
const repayment: Transaction = { ...credit, id: 'payment', type: 'udhaar_repaid', amount: 1500.25 };

test('correction changes only the amount and audit, and flows through to the outstanding and a fresh receipt', () => {
  const preview = previewAmountCorrection([credit, repayment], repayment.id, '५००.२५')!;
  assert.deepEqual(preview.balances, [{ key: 'demo', label: 'Demo', before: -50025, after: 49975 }]);
  const updated = applyAmountCorrection(preview, now);
  assert.deepEqual(updated, { ...repayment, amount: 500.25, udhaarAmountEdits: [
    { from: 1500.25, to: 500.25, editedAt: now.toISOString() },
  ] });
  assert.match(createRepaymentReceipt(updated, 'en')!, /₹500\.25/);
  assert.match(createRepaymentReceipt(repayment, 'en')!, /₹1,500\.25/);
  assert.equal(getCustomerUdhaarHistory([credit, updated])[0].balance, 499.75);
});

test('credit edits recheck the original row and balance, and invalid inputs cannot be reviewed', () => {
  const preview = previewAmountCorrection([credit, repayment], credit.id, '2000')!;
  assert.equal(preview.balances[0].after, 49975);
  assert.equal(sameAmountCorrection(preview, previewAmountCorrection([{ ...credit, description: 'Changed' }, repayment], credit.id, '2000')!), false);
  assert.equal(sameAmountCorrection(preview, previewAmountCorrection([credit], credit.id, '2000')!), false);
  for (const invalid of ['0', '-10', '10.001', '1000', '1e3']) {
    assert.equal(previewAmountCorrection([credit], credit.id, invalid), null);
  }
  assert.equal(previewAmountCorrection([{ ...credit, type: 'sale' }], credit.id, '2000'), null);
});

test('amount corrections round-trip through JSON backup and affect conflict detection', () => {
  const edited = applyAmountCorrection(previewAmountCorrection([credit], credit.id, '1200')!, now);
  const restored = parseLedgerBackup(createLedgerBackup([edited], now).json).transactions;
  assert.deepEqual(restored, [edited]);
  assert.deepEqual(planLedgerRestore(restored, [edited]).duplicates, [edited.id]);
  const differingAudit = { ...edited, udhaarAmountEdits: [{ from: 900, to: 1200, editedAt: now.toISOString() }] };
  assert.deepEqual(planLedgerRestore(restored, [differingAudit]).conflicts, [edited.id]);
});
