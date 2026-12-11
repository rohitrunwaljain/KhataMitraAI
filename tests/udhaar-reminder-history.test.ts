import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readReminderHistory, recordUdhaarReminder, reminderHistoryKey, undoUdhaarReminder } from '../lib/udhaar-reminder-history';
import type { CollectionCustomer } from '../lib/udhaar-collections';

const customer: CollectionCustomer = {
  key: 'demo', name: 'Demo', firstDueDate: '2026-12-07', amountPaise: 57025,
  amountsByDate: new Map([['2026-12-10', 50000], ['2026-12-07', 7025]]),
};

test('records only the dated balance snapshot, keeps history and deduplicates retries', () => {
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
  assert.deepEqual(readReminderHistory(storage), []);
  const firstTime = new Date('2026-12-11T10:00:00Z');
  const first = recordUdhaarReminder(storage, customer, 'overdue', 'first', firstTime);
  assert.deepEqual(first, [{
    id: 'first', customerKey: 'demo', sentAt: firstTime.toISOString(), period: 'overdue',
    dates: [['2026-12-07', 7025], ['2026-12-10', 50000]],
  }]);
  const next = { ...customer, amountPaise: 7000, amountsByDate: new Map([['2026-12-10', 7000]]) };
  recordUdhaarReminder(storage, next, 'overdue', 'second', new Date('2026-12-12T10:00:00Z'));
  recordUdhaarReminder(storage, next, 'overdue', 'second', new Date('2026-12-12T10:00:00Z'));
  assert.deepEqual(readReminderHistory(storage).map(({ id, dates }) => [id, dates]), [
    ['second', [['2026-12-10', 7000]]], ['first', first[0].dates],
  ]);
  assert.doesNotMatch(data.get(reminderHistoryKey)!, /message|Demo/);
});

test('invalid history is preserved and storage errors do not report a successful save', () => {
  const now = new Date('2026-12-11T10:00:00Z');
  assert.throws(() => recordUdhaarReminder({
    getItem: () => '[{}]', setItem: () => assert.fail('must preserve original history'),
  }, customer, 'overdue', 'first', now), /Invalid reminder history/);
  assert.throws(() => recordUdhaarReminder({
    getItem: () => null, setItem: () => { throw new Error('Storage denied'); },
  }, customer, 'overdue', 'first', now), /Storage denied/);
});

test('undo removes only the confirmed reminder and exposes the previous record', () => {
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
  recordUdhaarReminder(storage, customer, 'overdue', 'older', new Date('2026-12-01T10:00:00Z'));
  recordUdhaarReminder(storage, customer, 'overdue', 'latest', new Date('2026-12-11T10:00:00Z'));
  const [latest, older] = readReminderHistory(storage);
  assert.equal(undoUdhaarReminder(storage, { ...latest, period: 'today' }).status, 'changed');
  assert.equal(undoUdhaarReminder(storage, latest).status, 'removed');
  assert.deepEqual(readReminderHistory(storage), [older]);
  assert.equal(undoUdhaarReminder(storage, latest).status, 'missing');
  assert.equal(undoUdhaarReminder(storage, older).status, 'removed');
  assert.deepEqual(readReminderHistory(storage), []);
});
