'use client';

import { useRef, useState } from 'react';
import { ledgerLabels, type LedgerLanguage } from '@/lib/i18n/ledger';
import { dueReminderCopy } from '@/lib/udhaar-reminder';
import type { ReminderRecord } from '@/lib/udhaar-reminder-history';

export const reminderHistoryLabels = {
  en: {
    undo: 'Undo mark as sent', prompt: 'Remove this reminder record? If you already sent a message, it will still be on the recipient’s device.', confirm: 'Confirm undo',
    removed: 'Reminder record removed.', changed: 'This reminder record changed or was already removed. Review the history again.',
    mark: 'Mark as sent', saved: 'Reminder marked as sent.', error: 'Could not save reminder history on this device.',
    last: 'Last reminder', history: 'Reminder history', empty: 'No reminders marked as sent.',
    snapshot: 'Amounts and dates from the ledger when marked as sent.',
  },
  hi: {
    undo: 'भेजा गया दर्ज करना वापस लें', prompt: 'यह रिमाइंडर रिकॉर्ड हटाएँ? अगर आपने संदेश भेज दिया है, तो वह पाने वाले के डिवाइस पर रहेगा।', confirm: 'हटाने की पुष्टि करें',
    removed: 'रिमाइंडर रिकॉर्ड हटा दिया गया।', changed: 'यह रिकॉर्ड बदल गया है या पहले ही हट चुका है। इतिहास फिर देखें।',
    mark: 'भेजा गया दर्ज करें', saved: 'संदेश भेजा गया दर्ज हुआ।', error: 'इस डिवाइस पर संदेश का इतिहास सेव नहीं हुआ।',
    last: 'पिछला रिमाइंडर', history: 'रिमाइंडर का इतिहास', empty: 'कोई रिमाइंडर भेजा गया दर्ज नहीं है।',
    snapshot: 'भेजा गया दर्ज करते समय खाते की राशि और तारीखें।',
  },
  mr: {
    undo: 'पाठवल्याची नोंद मागे घ्या', prompt: 'ही आठवण नोंद काढायची? संदेश आधीच पाठवला असेल तर तो प्राप्तकर्त्याच्या उपकरणावर राहील.', confirm: 'काढण्याची पुष्टी करा',
    removed: 'आठवण नोंद काढली.', changed: 'ही नोंद बदलली आहे किंवा आधीच काढली आहे. इतिहास पुन्हा तपासा.',
    mark: 'पाठवले म्हणून नोंदवा', saved: 'संदेश पाठवला म्हणून नोंद झाली.', error: 'या उपकरणावर संदेशाचा इतिहास जतन झाला नाही.',
    last: 'शेवटचा आठवण संदेश', history: 'आठवण संदेशांचा इतिहास', empty: 'कोणताही संदेश पाठवला म्हणून नोंदलेला नाही.',
    snapshot: 'पाठवले म्हणून नोंदवतानाच्या खात्यातील रक्कम आणि तारखा.',
  },
};

export function ReminderHistory({ records, language, unavailable, onUndo }: {
  records: readonly ReminderRecord[];
  language: LedgerLanguage;
  unavailable: boolean;
  onUndo: (record: ReminderRecord) => 'removed' | 'missing' | 'changed';
}) {
  const labels = reminderHistoryLabels[language];
  const [pending, setPending] = useState<ReminderRecord | null>(null);
  const [feedback, setFeedback] = useState<'removed' | 'changed' | 'error' | null>(null);
  const summary = useRef<HTMLElement>(null);
  const undoButton = useRef<HTMLButtonElement | null>(null);

  function confirmUndo() {
    if (!pending) return;
    try {
      setFeedback(onUndo(pending) === 'removed' ? 'removed' : 'changed');
      setPending(null);
      summary.current?.focus();
    } catch {
      setFeedback('error');
    }
  }
  const c = ledgerLabels(language);
  const sent = new Intl.DateTimeFormat(c.locale, { dateStyle: 'medium', timeStyle: 'short' });
  const due = new Intl.DateTimeFormat(c.locale, { dateStyle: 'medium', timeZone: 'UTC' });
  return <details className="rounded-lg border p-3 text-sm">
    <summary ref={summary} className="cursor-pointer font-semibold">{labels.history}</summary>
    {feedback && <p className="mt-2" role={feedback === 'error' ? 'alert' : 'status'}>{labels[feedback]}</p>}
    {unavailable ? <p className="mt-2">{labels.error}</p> : records.length ? <>
      <p className="my-2 text-muted-foreground">{labels.snapshot}</p>
      <ul className="divide-y">
        {records.map(record => <li key={record.id} className="space-y-1 py-2">
          <p className="break-words font-semibold">
            <time dateTime={record.sentAt}>{sent.format(new Date(record.sentAt))}</time>
            {' · '}{dueReminderCopy[language].status[record.period]}
            {' · '}{c.money(record.dates.reduce((total, [, amount]) => total + amount, 0) / 100)}
          </p>
          <ul>
            {record.dates.map(([date, amount]) => <li key={date}>
              <time dateTime={date}>{due.format(new Date(date))}</time>{' · '}{c.money(amount / 100)}
            </li>)}
          </ul>
          <button type="button" className="min-h-10 rounded-md px-2 text-start font-medium underline"
            aria-expanded={pending?.id === record.id}
            onClick={event => { undoButton.current = event.currentTarget; setPending(record); setFeedback(null); }}>
            {labels.undo}
          </button>
          {pending?.id === record.id && <div className="space-y-2 rounded-md border p-2">
            <p>{labels.prompt}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="min-h-10 rounded-md bg-red-800 px-3 text-white hover:bg-red-900"
                onClick={confirmUndo}>{labels.confirm}</button>
              <button type="button" className="min-h-10 rounded-md border px-3"
                onClick={() => { setPending(null); setFeedback(null); undoButton.current?.focus(); }}>{c.text('cancel')}</button>
            </div>
          </div>}
        </li>)}
      </ul>
    </> : <p className="mt-2">{labels.empty}</p>}
  </details>;
}
