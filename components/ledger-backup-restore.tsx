'use client';

import { useId, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { parseLedgerBackup, type LedgerRestorePlan } from '@/lib/ledger-restore';
import { previewLedgerRestore, restoreLedgerBackup } from '@/lib/db';
import type { Transaction } from '@/lib/types';

type Preview = { transactions: Transaction[]; plan: LedgerRestorePlan; filename: string; exportedAt: string };

export function LedgerBackupRestore({ onRestored }: { onRestored: () => Promise<void> }) {
  const id = useId();
  const busy = useRef(false);
  const [working, setWorking] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function read(file: File) {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setPreview(null);
    setError('');
    setNotice('');
    try {
      let backup: ReturnType<typeof parseLedgerBackup>;
      try { backup = parseLedgerBackup(await file.text()); }
      catch (failure) {
        setError(failure instanceof Error ? failure.message : 'Could not read the backup file.');
        return;
      }
      const plan = await previewLedgerRestore(backup.transactions);
      setPreview({ ...backup, plan, filename: file.name });
    } catch {
      setError('Could not read the complete ledger. Check browser storage and try again.');
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }

  async function restore() {
    if (!preview?.plan.additions.length || busy.current) return;
    busy.current = true;
    setWorking(true);
    setError('');
    setNotice('');
    try {
      const result = await restoreLedgerBackup(preview.transactions, preview.plan);
      if (result.status === 'changed') {
        setPreview({ ...preview, plan: result.plan });
        setNotice('Your ledger changed. Review the updated counts before confirming.');
      } else {
        setPreview(null);
        setNotice('Restored ' + result.plan.additions.length + ' ' +
          (result.plan.additions.length === 1 ? 'transaction.' : 'transactions.'));
        void onRestored();
      }
    } catch {
      setError('Restore could not finish. No transactions were added. Try again.');
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }

  return <section aria-labelledby={id + '-heading'} className="space-y-3 border-t pt-3 text-sm">
    <h3 id={id + '-heading'} className="font-semibold">Restore Backup</h3>
    <p>Select a KhataMitra JSON backup from your device. Existing transactions are preserved. The file stays on this device.</p>
    <label htmlFor={id} className="block font-medium">Choose backup file</label>
    <input id={id} type="file" accept=".json,application/json" disabled={working}
      className="block w-full min-w-0 rounded-md border bg-background p-2 text-sm"
      onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void read(file);
      }} />
    {working && <p role="status">Checking backup and ledger…</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {preview && <div className="space-y-3 rounded-lg border p-3">
      <p className="break-all font-medium">{preview.filename}</p>
      <p>Backup date: {new Date(preview.exportedAt).toLocaleDateString('en-IN')}</p>
      <dl className="grid grid-cols-2 gap-x-2 gap-y-1">
        <dt>Transactions to add</dt><dd className="font-semibold">{preview.plan.additions.length}</dd>
        <dt>Duplicates skipped</dt><dd className="font-semibold">{preview.plan.duplicates.length}</dd>
        <dt>Conflicts skipped</dt><dd className="font-semibold">{preview.plan.conflicts.length}</dd>
      </dl>
      {!!preview.plan.conflicts.length && <p>Some existing entries have the same ID and different details. Those entries will stay as they are.</p>}
      {!preview.plan.additions.length && <p>No new transactions to restore.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="bg-navy text-white hover:bg-navy/90" disabled={working || !preview.plan.additions.length} onClick={() => void restore()}>
          <Upload aria-hidden="true" className="mr-2 h-4 w-4" />Confirm Restore
        </Button>
        <Button type="button" variant="outline" disabled={working} onClick={() => { setPreview(null); setNotice(''); setError(''); }}>Cancel</Button>
      </div>
    </div>}
  </section>;
}
