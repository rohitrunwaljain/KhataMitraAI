import { format } from 'date-fns';
import type { ReminderRecord } from './udhaar-reminder-history';
import type { Transaction } from './types';

export const ledgerBackupFormat = 'khatamitra-ledger';
export const ledgerBackupVersion = 1;

export function createLedgerBackup(transactions: readonly Transaction[], exportedAt: Date, reminderHistory: readonly ReminderRecord[] = []) {
  const snapshot = {
    format: ledgerBackupFormat,
    version: ledgerBackupVersion,
    exportedAt: exportedAt.toISOString(),
    transactionCount: transactions.length,
    transactions,
    ...(reminderHistory.length ? { reminderHistory } : {}),
  };
  return {
    filename: 'khatamitra-ledger-' + format(exportedAt, 'yyyy-MM-dd_HHmmss') + '.json',
    json: JSON.stringify(snapshot, null, 2) + '\n',
  };
}
