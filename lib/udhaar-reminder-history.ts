import { collectionPeriods, type CollectionCustomer, type CollectionPeriod } from './udhaar-collections';
import { isUdhaarDueDate } from './udhaar-due-dates';

export const reminderHistoryKey = 'khatamitra_udhaar_reminders_v1';
export type ReminderRecord = {
  id: string;
  customerKey: string;
  sentAt: string;
  period: CollectionPeriod;
  dates: [string, number][];
};

function isReminderRecord(value: unknown): value is ReminderRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as ReminderRecord;
  return typeof record.id === 'string' && !!record.id &&
    typeof record.customerKey === 'string' && !!record.customerKey &&
    typeof record.sentAt === 'string' && Number.isFinite(Date.parse(record.sentAt)) &&
    collectionPeriods.includes(record.period) && Array.isArray(record.dates) && record.dates.length > 0 &&
    record.dates.every(date => Array.isArray(date) && date.length === 2 &&
      isUdhaarDueDate(date[0]) && Number.isSafeInteger(date[1]) && date[1] > 0);
}

export function readReminderHistory(storage: Pick<Storage, 'getItem'>): ReminderRecord[] {
  const raw = storage.getItem(reminderHistoryKey);
  if (raw === null) return [];
  const history: unknown = JSON.parse(raw);
  if (!Array.isArray(history) || !history.every(isReminderRecord)) throw new Error('Invalid reminder history');
  return history.sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt));
}

export function recordUdhaarReminder(
  storage: Pick<Storage, 'getItem' | 'setItem'>, customer: CollectionCustomer,
  period: CollectionPeriod, id: string, now: Date,
) {
  const history = readReminderHistory(storage);
  if (history.some(record => record.id === id)) return history;
  const record: ReminderRecord = {
    id, customerKey: customer.key, sentAt: now.toISOString(), period,
    dates: [...customer.amountsByDate].sort(([a], [b]) => a.localeCompare(b)),
  };
  if (!isReminderRecord(record)) throw new Error('Invalid reminder');
  const updated = [record, ...history];
  storage.setItem(reminderHistoryKey, JSON.stringify(updated));
  return updated;
}
