import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Transaction } from '../lib/types';
import { createLedgerBackup } from '../lib/ledger-backup';
import { parseLedgerBackup, planLedgerRestore, sameRestorePlan } from '../lib/ledger-restore';

const exported = new Date('2026-12-10T08:00:00Z');
const credit: Transaction = { id: 'sample-1', type: 'udhaar_given', amount: 1200.25, partyName: 'नमुना',
  description: 'Sample', date: exported.toISOString(), createdAt: +exported };
const paid: Transaction = { ...credit, id: 'sample-2', amount: 120.5, type: 'udhaar_repaid', paymentMethod: 'upi' };
const backup = (rows: Transaction[]) => createLedgerBackup(rows, exported).json;

test('downloads round-trip without changing fields, and re-import adds zero rows', () => {
  const result = parseLedgerBackup(backup([credit, paid]));
  assert.deepEqual(result, { exportedAt: exported.toISOString(), transactions: [credit, paid] });
  assert.deepEqual(planLedgerRestore(result.transactions, []), { additions: [credit, paid], duplicates: [], conflicts: [] });
  assert.deepEqual(planLedgerRestore(result.transactions, [credit, paid]), {
    additions: [], duplicates: [credit.id, paid.id], conflicts: [],
  });
});

test('same IDs with changed details are skipped and changed preview is detectable', () => {
  const incoming = [credit, paid];
  const previous = planLedgerRestore(incoming, [credit]);
  const latest = planLedgerRestore(incoming, [credit, { ...paid, amount: 25 }]);
  assert.deepEqual(latest, { additions: [], duplicates: [credit.id], conflicts: [paid.id] });
  assert.equal(sameRestorePlan(previous, latest), false);
  assert.equal(sameRestorePlan(latest, planLedgerRestore(incoming, [credit, { ...paid, amount: 25 }])), true);
});

test('rejects corrupt, unsupported, mismatched and duplicate-ID backups before preview', () => {
  assert.throws(() => parseLedgerBackup('malformed'), /valid JSON/);
  assert.throws(() => parseLedgerBackup('[]'), /version 1/);
  const envelope = JSON.parse(backup([credit]));
  assert.throws(() => parseLedgerBackup(JSON.stringify({ ...envelope, version: 2 })), /version 1/);
  assert.throws(() => parseLedgerBackup(JSON.stringify({ ...envelope, transactionCount: 0 })), /metadata/);
  assert.throws(() => parseLedgerBackup(backup([credit, credit])), /Duplicate transaction ID/);
  for (const row of [{ ...credit, date: 'bad' }, { ...paid, amount: -20 }, { ...credit, type: 'toString' },
    { ...credit, category: 8 }, { ...paid, amount: Infinity }]) {
    assert.throws(() => parseLedgerBackup(JSON.stringify({ ...envelope, transactions: [row] })), /Invalid transaction/);
  }
});
