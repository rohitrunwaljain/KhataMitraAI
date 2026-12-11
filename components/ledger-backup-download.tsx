'use client';

import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getAllTransactions, reportStorageAvailable } from '@/lib/db';
import { readReminderHistory } from '@/lib/udhaar-reminder-history';
import { createLedgerBackup } from '@/lib/ledger-backup';

export function LedgerBackupDownload({ count, loading, error }: {
  count: number;
  loading: boolean;
  error: string | null;
}) {
  const [status, setStatus] = useState<'idle' | 'reading' | 'empty' | 'download' | 'error'>('idle');
  const [downloadedCount, setDownloadedCount] = useState({ transactions: 0, reminders: 0 });
  const reading = useRef(false);
  const unavailable = !loading && !reportStorageAvailable();

  async function download() {
    if (reading.current) return;
    reading.current = true;
    setStatus('reading');
    try {
      const ledger = await getAllTransactions();
      if (!reportStorageAvailable()) throw new Error('Full ledger unavailable');
      const reminders = readReminderHistory(localStorage);
      if (ledger.length === 0 && reminders.length === 0) {
        setStatus('empty');
        return;
      }
      const backup = createLedgerBackup(ledger, new Date(), reminders);
      const url = URL.createObjectURL(new Blob([backup.json], { type: 'application/json' }));
      const link = document.createElement('a');
      try {
        link.href = url;
        link.download = backup.filename;
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
        // Let mobile browsers finish handing off the Blob before releasing it.
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }
      setDownloadedCount({ transactions: ledger.length, reminders: reminders.length });
      setStatus('download');
    } catch {
      setStatus('error');
    } finally {
      reading.current = false;
    }
  }

  return <section aria-labelledby="ledger-backup-heading" className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 id="ledger-backup-heading" className="text-sm font-semibold">Ledger Backup</h3>
        {loading ? <p role="status" className="text-xs">Reading transactions…</p> : !error && !unavailable &&
          <p className="text-xs">{count} {count === 1 ? 'transaction' : 'transactions'} saved on this device</p>}
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => void download()}
        disabled={loading || status === 'reading'}>
        <Download aria-hidden="true" className="mr-1.5 h-4 w-4" />
        {status === 'reading' ? 'Preparing…' : 'Download Backup'}
      </Button>
    </div>
    <p className="text-sm">
      The JSON file contains customer names, payment details and saved reminder history. Store it somewhere private. Use Restore Backup to recover transactions and reminder history from this file.
    </p>
    {(error || unavailable || status === 'error') && <p role="alert" className="text-sm">
      Could not read or download the full backup. Check that browser storage is available and try again.
    </p>}
    {status === 'empty' && <p role="status" className="text-sm">There are no saved transactions or reminders to download.</p>}
    {status === 'download' && <p role="status" className="text-sm">
      Backup prepared with {downloadedCount.transactions} {downloadedCount.transactions === 1 ? 'transaction' : 'transactions'} and {downloadedCount.reminders} {downloadedCount.reminders === 1 ? 'reminder' : 'reminders'}. Check your downloads.
    </p>}
  </section>;
}
