import { format } from 'date-fns';
import type { Transaction } from './types';

export const ledgerBackupFormat = 'khatamitra-ledger';
export const ledgerBackupVersion = 1;

export function createLedgerBackup(transactions: readonly Transaction[], exportedAt: Date) {
  const snapshot = {
    format: ledgerBackupFormat,
    version: ledgerBackupVersion,
    exportedAt: exportedAt.toISOString(),
    transactionCount: transactions.length,
    transactions,
  };
  return {
    filename: 'khatamitra-ledger-' + format(exportedAt, 'yyyy-MM-dd_HHmmss') + '.json',
    json: JSON.stringify(snapshot, null, 2) + '\n',
  };
}
