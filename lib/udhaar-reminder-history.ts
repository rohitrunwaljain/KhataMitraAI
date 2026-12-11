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
  return Object.keys(record).every(key => ['id', 'customerKey', 'sentAt', 'period', 'dates'].includes(key)) &&
    typeof record.id === 'string' && !!record.id &&
    typeof record.customerKey === 'string' && !!record.customerKey &&
    typeof record.sentAt === 'string' && Number.isFinite(Date.parse(record.sentAt)) &&
    collectionPeriods.includes(record.period) && Array.isArray(record.dates) && record.dates.length > 0 &&
    record.dates.every(date => Array.isArray(date) && date.length === 2 &&
      isUdhaarDueDate(date[0]) && Number.isSafeInteger(date[1]) && date[1] > 0) && new Set(record.dates.map(([date]) => date)).size === record.dates.length;
}

export function validateReminderHistory(history: unknown): ReminderRecord[] {
  if (!Array.isArray(history) || !history.every(isReminderRecord) ||
      new Set(history.map(record => record.id)).size !== history.length) {
    throw new Error('Invalid reminder history in the backup or browser storage.');
  }
  return history;
}

export function readReminderHistory(storage: Pick<Storage, 'getItem'>): ReminderRecord[] {
  const raw = storage.getItem(reminderHistoryKey);
  if (raw === null) return [];
  return validateReminderHistory(JSON.parse(raw)).sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt));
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

export function planReminderRestore(incoming: readonly ReminderRecord[], existing: readonly ReminderRecord[]) {
  const byId = new Map(existing.map(record => [record.id, record]));
  const additions: ReminderRecord[] = [];
  const duplicates: string[] = [];
  const conflicts: string[] = [];
  for (const record of incoming) {
    const saved = byId.get(record.id);
    if (!saved) additions.push(record);
    else if (saved.customerKey === record.customerKey && saved.sentAt === record.sentAt &&
        saved.period === record.period && saved.dates.length === record.dates.length &&
        record.dates.every(([date, amount]) => saved.dates.some(([day, paise]) => date === day && amount === paise))) {
      duplicates.push(record.id);
    } else conflicts.push(record.id);
  }
  return { additions, duplicates, conflicts };
}

export type ReminderRestorePlan = ReturnType<typeof planReminderRestore>;

export function sameReminderRestorePlan(a: ReminderRestorePlan, b: ReminderRestorePlan) {
  const same = (left: string[], right: string[]) =>
    left.length === right.length && left.every((id, index) => id === right[index]);
  return same(a.additions.map(record => record.id), b.additions.map(record => record.id)) &&
    same(a.duplicates, b.duplicates) && same(a.conflicts, b.conflicts);
}

export function restoreReminderHistory(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  incoming: readonly ReminderRecord[],
  approved: ReminderRestorePlan,
) {
  const existing = readReminderHistory(storage);
  const plan = planReminderRestore(incoming, existing);
  if (!sameReminderRestorePlan(approved, plan)) return { status: 'changed' as const, plan };
  if (plan.additions.length) {
    storage.setItem(reminderHistoryKey, JSON.stringify([...existing, ...plan.additions]));
  }
  return { status: 'saved' as const, plan };
}

export function undoUdhaarReminder(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  approved: ReminderRecord,
) {
  const history = readReminderHistory(storage);
  const plan = planReminderRestore([approved], history);
  if (plan.conflicts.length) return { status: 'changed' as const, history };
  if (plan.additions.length) return { status: 'missing' as const, history };
  const remaining = history.filter(record => record.id !== approved.id);
  storage.setItem(reminderHistoryKey, JSON.stringify(remaining));
  return { status: 'removed' as const, history: remaining };
}
