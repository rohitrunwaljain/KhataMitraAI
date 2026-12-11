'use client';

import { useId, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { parseLedgerBackup, type LedgerRestorePlan } from '@/lib/ledger-restore';
import { previewLedgerRestore, restoreLedgerBackup } from '@/lib/db';
import { planReminderRestore, readReminderHistory, restoreReminderHistory, sameReminderRestorePlan,
  type ReminderRestorePlan } from '@/lib/udhaar-reminder-history';

type Preview = ReturnType<typeof parseLedgerBackup> & {
  plan: LedgerRestorePlan; reminderPlan: ReminderRestorePlan; filename: string;
};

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
      const reminderPlan = planReminderRestore(backup.reminderHistory ?? [],
        backup.reminderHistory?.length ? readReminderHistory(localStorage) : []);
      setPreview({ ...backup, plan, reminderPlan, filename: file.name });
    } catch {
      setError('Could not read the complete ledger. Check browser storage and try again.');
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }

  async function restore() {
    if (!preview || !(preview.plan.additions.length || preview.reminderPlan.additions.length) || busy.current) return;
    busy.current = true;
    setWorking(true);
    setError('');
    setNotice('');
    let addedTransactions = 0;
    try {
      const incoming = preview.reminderHistory ?? [];
      const reminderPlan = planReminderRestore(incoming, incoming.length ? readReminderHistory(localStorage) : []);
      if (!sameReminderRestorePlan(preview.reminderPlan, reminderPlan)) {
        setPreview({ ...preview, reminderPlan });
        setNotice('Reminder history changed. Review the updated counts before confirming.');
        return;
      }
      const result = await restoreLedgerBackup(preview.transactions, preview.plan);
      if (result.status === 'changed') {
        setPreview({ ...preview, plan: result.plan });
        setNotice('Your ledger changed. Review the updated counts before confirming.');
        return;
      }
      addedTransactions = result.plan.additions.length;
      if (addedTransactions) void onRestored();
      const restored = incoming.length ? restoreReminderHistory(localStorage, incoming, reminderPlan) : null;
      if (restored?.status === 'changed') {
        setPreview({ ...preview, plan: await previewLedgerRestore(preview.transactions), reminderPlan: restored.plan });
        setNotice('Reminder history changed. Review the updated counts before confirming again.');
        return;
      }
      const addedReminders = restored?.plan.additions.length ?? 0;
      setPreview(null);
      const transactions = addedTransactions + ' ' + (addedTransactions === 1 ? 'transaction' : 'transactions');
      const reminders = addedReminders + ' ' + (addedReminders === 1 ? 'reminder' : 'reminders');
      setNotice('Restored ' + (incoming.length ? transactions + ' and ' + reminders : transactions) + '.');
    } catch {
      setError(addedTransactions
        ? 'Transactions were restored. Reminder history could not be saved. Choose the same backup to retry.'
        : 'Restore could not finish. Check browser storage and try again.');
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }

  return <section aria-labelledby={id + '-heading'} className="space-y-3 border-t pt-3 text-sm">
    <h3 id={id + '-heading'} className="font-semibold">Restore Backup</h3>
    <p>Select a KhataMitra JSON backup from your device. Existing transactions and reminders are preserved. The file stays on this device.</p>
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
        {!!preview.reminderHistory?.length && <>
          <dt>Reminders to add</dt><dd className="font-semibold">{preview.reminderPlan.additions.length}</dd>
          <dt>Duplicate reminders skipped</dt><dd className="font-semibold">{preview.reminderPlan.duplicates.length}</dd>
          <dt>Reminder conflicts skipped</dt><dd className="font-semibold">{preview.reminderPlan.conflicts.length}</dd>
        </>}
      </dl>
      {!!preview.plan.conflicts.length && <p>Some existing entries have the same ID and different details. Those entries will stay as they are.</p>}
      {!!preview.reminderPlan.conflicts.length && <p>Existing reminders with the same ID and different details are preserved.</p>}
      {!(preview.plan.additions.length || preview.reminderPlan.additions.length) &&
        <p>{preview.reminderHistory?.length ? 'No new transactions or reminders to restore.' : 'No new transactions to restore.'}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="bg-navy text-white hover:bg-navy/90" disabled={working || !(preview.plan.additions.length || preview.reminderPlan.additions.length)} onClick={() => void restore()}>
          <Upload aria-hidden="true" className="mr-2 h-4 w-4" />Confirm Restore
        </Button>
        <Button type="button" variant="outline" disabled={working} onClick={() => { setPreview(null); setNotice(''); setError(''); }}>Cancel</Button>
      </div>
    </div>}
  </section>;
}
