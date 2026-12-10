import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyNameCorrection, previewNameCorrection, sameCorrection } from '../lib/udhaar-name-correction';
import { createLedgerBackup } from '../lib/ledger-backup';
import { parseLedgerBackup, planLedgerRestore } from '../lib/ledger-restore';
import type { Transaction } from '../lib/types';

const timestamp = new Date('2026-12-10T08:00:00Z');
const credit: Transaction = {
  id: 'sample-credit', type: 'udhaar_given', amount: 500, partyName: 'हुई या फिर नमुना',
  date: timestamp.toISOString(), createdAt: +timestamp, description: 'Saved original description',
};
const payment: Transaction = { ...credit, id: 'sample-payment', type: 'udhaar_repaid', amount: 1000, partyName: 'नमुना' };

test('misfiled credit shows the effect on both accounts and preserves all other entry fields', () => {
  const view = previewNameCorrection([credit, payment], credit.id, ' नमुना ')!;
  assert.deepEqual(view.balances.map(row => [row.before, row.after]), [[50000, 0], [-100000, -50000]]);
  const edited = applyNameCorrection(view, timestamp);
  assert.deepEqual(edited, { ...credit, partyName: 'नमुना', customerNameEdits: [
    { from: credit.partyName, to: 'नमुना', editedAt: timestamp.toISOString() },
  ] });
  assert.equal(credit.customerNameEdits, undefined);
});

test('a changed balance or source entry requires another review and non-Udhaar entries cannot be edited', () => {
  const approved = previewNameCorrection([credit, payment], credit.id, 'नमुना')!;
  const later = previewNameCorrection([credit, { ...payment, amount: 800 }], credit.id, 'नमुना')!;
  assert.equal(sameCorrection(approved, later), false);
  assert.equal(previewNameCorrection([{ ...credit, type: 'sale' }], credit.id, 'नमुना'), null);
  assert.equal(previewNameCorrection([credit], credit.id, '123'), null);
  assert.equal(previewNameCorrection([credit], credit.id, credit.partyName!), null);
  const spelling = previewNameCorrection([{ ...credit, partyName: 'Sample' }], credit.id, 'SAMPLE')!;
  assert.deepEqual(spelling.balances.map(row => [row.before, row.after]), [[50000, 50000]]);
});

test('audit survives version 1 backup restore and is compared structurally for duplicate detection', () => {
  const edited = applyNameCorrection(previewNameCorrection([credit], credit.id, 'नमुना')!, timestamp);
  const restored = parseLedgerBackup(createLedgerBackup([edited], timestamp).json).transactions;
  assert.deepEqual(restored, [edited]);
  assert.deepEqual(planLedgerRestore(restored, [edited]).duplicates, [edited.id]);
  assert.deepEqual(planLedgerRestore(restored, [credit]).conflicts, [edited.id]);
});
