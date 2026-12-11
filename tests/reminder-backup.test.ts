import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLedgerBackup } from '../lib/ledger-backup';
import { parseLedgerBackup } from '../lib/ledger-restore';
import { planReminderRestore, readReminderHistory, restoreReminderHistory, type ReminderRecord } from '../lib/udhaar-reminder-history';

const now = new Date('2026-12-11T10:00:00Z');
const record: ReminderRecord = { id: 'demo-reminder', customerKey: 'demo', sentAt: now.toISOString(), period: 'overdue',
  dates: [['2026-12-07', 7025], ['2026-12-09', 50000]] };

test('version one backups support reminder-only files and older files without history', () => {
  assert.equal(parseLedgerBackup(createLedgerBackup([], now).json).reminderHistory, undefined);
  const parsed = parseLedgerBackup(createLedgerBackup([], now, [record]).json);
  assert.deepEqual(parsed.transactions, []);
  assert.deepEqual(parsed.reminderHistory, [record]);
  for (const bad of [[record, record], [{ ...record, dates: [['2026-02-30', 7025]] }], [{ ...record, message: 'unexpected' }]]) {
    assert.throws(() => parseLedgerBackup(JSON.stringify({ ...JSON.parse(createLedgerBackup([], now).json), reminderHistory: bad })),
      /Invalid reminder history/);
  }
});

test('restore rechecks the preview, skips duplicates and preserves conflicts', () => {
  let raw: string | null = null;
  const storage = { getItem: () => raw, setItem: (_key: string, value: string) => { raw = value; } };
  const imported = [record];
  const approve = planReminderRestore(imported, []);
  assert.equal(restoreReminderHistory(storage, imported, approve).status, 'saved');
  assert.equal(restoreReminderHistory(storage, imported, approve).status, 'changed');
  const reordered = [{ ...record, dates: [...record.dates].reverse() }];
  const duplicate = planReminderRestore(reordered, readReminderHistory(storage));
  assert.deepEqual(duplicate.duplicates, [record.id]);
  assert.equal(restoreReminderHistory(storage, reordered, duplicate).status, 'saved');
  const conflict = [{ ...record, dates: [['2026-12-07', 999]] as ReminderRecord['dates'] }];
  const conflictPlan = planReminderRestore(conflict, readReminderHistory(storage));
  assert.deepEqual(conflictPlan.conflicts, [record.id]);
  assert.equal(restoreReminderHistory(storage, conflict, conflictPlan).status, 'saved');
  assert.deepEqual(readReminderHistory(storage), [record]);
});
