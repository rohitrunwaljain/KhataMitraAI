import { validateReminderHistory, type ReminderRecord } from './udhaar-reminder-history';
import { isUdhaarDueDate } from './udhaar-due-dates';
import { ledgerBackupFormat, ledgerBackupVersion } from './ledger-backup';
import { TRANSACTION_TYPE_LABELS, type PaymentMethod, type Transaction } from './types';

const paymentMethods: readonly PaymentMethod[] = ['cash', 'upi', 'card', 'cheque', 'credit', 'other'];
const fields = ['id', 'type', 'amount', 'description', 'date', 'createdAt', 'partyName', 'paymentMethod', 'category', 'udhaarDueDate'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isTransaction(value: unknown): value is Transaction {
  if (!isRecord(value)) return false;
  return typeof value.id === 'string' && value.id.trim().length > 0 &&
    typeof value.type === 'string' && Object.prototype.hasOwnProperty.call(TRANSACTION_TYPE_LABELS, value.type) &&
    typeof value.amount === 'number' && Number.isFinite(value.amount) && value.amount > 0 &&
    typeof value.description === 'string' &&
    typeof value.date === 'string' && Number.isFinite(Date.parse(value.date)) &&
    typeof value.createdAt === 'number' && Number.isFinite(value.createdAt) &&
    (value.partyName === undefined || typeof value.partyName === 'string') &&
    (value.category === undefined || typeof value.category === 'string') &&
    (value.paymentMethod === undefined || paymentMethods.includes(value.paymentMethod as PaymentMethod)) &&
    (value.customerNameEdits === undefined || (Array.isArray(value.customerNameEdits) &&
      value.customerNameEdits.every(edit => isRecord(edit) &&
        (edit.from === null || typeof edit.from === 'string') &&
        typeof edit.to === 'string' && !!edit.to.trim() &&
        typeof edit.editedAt === 'string' && Number.isFinite(Date.parse(edit.editedAt)) &&
        Object.keys(edit).every(key => ['from', 'to', 'editedAt'].includes(key))))) &&
    (value.udhaarAmountEdits === undefined || (Array.isArray(value.udhaarAmountEdits) &&
      value.udhaarAmountEdits.every(edit => isRecord(edit) &&
        typeof edit.from === 'number' && Number.isFinite(edit.from) && edit.from > 0 &&
        typeof edit.to === 'number' && Number.isFinite(edit.to) && edit.to > 0 &&
        typeof edit.editedAt === 'string' && Number.isFinite(Date.parse(edit.editedAt)) &&
        Object.keys(edit).every(key => ['from', 'to', 'editedAt'].includes(key))))) &&
    (value.udhaarDueDate === undefined || (value.type === 'udhaar_given' && isUdhaarDueDate(value.udhaarDueDate))) &&
    (value.udhaarVoid === undefined || ((value.type === 'udhaar_given' || value.type === 'udhaar_repaid') &&
      isRecord(value.udhaarVoid) && typeof value.udhaarVoid.reason === 'string' && !!value.udhaarVoid.reason.trim() &&
      typeof value.udhaarVoid.voidedAt === 'string' && Number.isFinite(Date.parse(value.udhaarVoid.voidedAt)) &&
      Object.keys(value.udhaarVoid).every(key => key === 'reason' || key === 'voidedAt'))) &&
    (value.udhaarRestorations === undefined || ((value.type === 'udhaar_given' || value.type === 'udhaar_repaid') &&
      Array.isArray(value.udhaarRestorations) && value.udhaarRestorations.every(event => isRecord(event) &&
        typeof event.reason === 'string' && !!event.reason.trim() &&
        typeof event.voidedAt === 'string' && Number.isFinite(Date.parse(event.voidedAt)) &&
        typeof event.restoreReason === 'string' && !!event.restoreReason.trim() &&
        typeof event.restoredAt === 'string' && Number.isFinite(Date.parse(event.restoredAt)) &&
        Object.keys(event).every(key => ['reason', 'voidedAt', 'restoreReason', 'restoredAt'].includes(key))))) &&
    Object.keys(value).every(key => key === 'udhaarRestorations' || key === 'udhaarVoid' || key === 'customerNameEdits' || key === 'udhaarAmountEdits' || fields.some(field => field === key));
}

export function parseLedgerBackup(json: string): { exportedAt: string; transactions: Transaction[]; reminderHistory?: ReminderRecord[] } {
  let value: unknown;
  try { value = JSON.parse(json); } catch { throw new Error('This is not a valid JSON file.'); }
  if (!isRecord(value) || value.format !== ledgerBackupFormat || value.version !== ledgerBackupVersion) {
    throw new Error('Choose a version 1 KhataMitra ledger backup.');
  }
  if (typeof value.exportedAt !== 'string' || !Number.isFinite(Date.parse(value.exportedAt)) ||
      !Array.isArray(value.transactions) || value.transactionCount !== value.transactions.length) {
    throw new Error('The backup metadata does not match its transactions.');
  }
  const ids = new Set<string>();
  const transactions = value.transactions.map((row: unknown, index: number) => {
    if (!isTransaction(row)) throw new Error('Invalid transaction at row ' + (index + 1) + '.');
    if (ids.has(row.id)) throw new Error('Duplicate transaction ID within the backup at row ' + (index + 1) + '.');
    ids.add(row.id);
    return row;
  });
  const reminderHistory = value.reminderHistory === undefined ? undefined : validateReminderHistory(value.reminderHistory);
  return { exportedAt: value.exportedAt, transactions, ...(reminderHistory ? { reminderHistory } : {}) };
}

export function sameTransaction(a: Transaction, b: Transaction) {
  function sameEdits<T>(left: { from: T; to: T; editedAt: string }[] = [], right: typeof left = []) {
    return left.length === right.length && left.every((edit, i) =>
      edit.from === right[i].from && edit.to === right[i].to && edit.editedAt === right[i].editedAt);
  }
  return fields.every(field => a[field] === b[field]) &&
    sameEdits(a.customerNameEdits, b.customerNameEdits) &&
    sameEdits(a.udhaarAmountEdits, b.udhaarAmountEdits) &&
    (a.udhaarRestorations ?? []).length === (b.udhaarRestorations ?? []).length &&
    (a.udhaarRestorations ?? []).every((event, i) => {
      const other = b.udhaarRestorations![i];
      return event.reason === other.reason && event.voidedAt === other.voidedAt &&
        event.restoreReason === other.restoreReason && event.restoredAt === other.restoredAt;
    }) &&
    a.udhaarVoid?.reason === b.udhaarVoid?.reason && a.udhaarVoid?.voidedAt === b.udhaarVoid?.voidedAt;
}

export function planLedgerRestore(incoming: readonly Transaction[], existing: readonly Transaction[]) {
  const ledger = new Map(existing.map(entry => [entry.id, entry]));
  const additions: Transaction[] = [];
  const duplicates: string[] = [];
  const conflicts: string[] = [];
  for (const row of incoming) {
    const saved = ledger.get(row.id);
    if (!saved) additions.push(row);
    else if (sameTransaction(saved, row)) duplicates.push(row.id);
    else conflicts.push(row.id);
  }
  return { additions, duplicates, conflicts };
}

export type LedgerRestorePlan = ReturnType<typeof planLedgerRestore>;

export function sameRestorePlan(a: LedgerRestorePlan, b: LedgerRestorePlan): boolean {
  const same = (left: string[], right: string[]) =>
    left.length === right.length && left.every((value, index) => value === right[index]);
  return same(a.additions.map(row => row.id), b.additions.map(row => row.id)) &&
    same(a.duplicates, b.duplicates) && same(a.conflicts, b.conflicts);
}
