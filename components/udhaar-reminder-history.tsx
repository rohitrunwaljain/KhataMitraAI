import { ledgerLabels, type LedgerLanguage } from '@/lib/i18n/ledger';
import { dueReminderCopy } from '@/lib/udhaar-reminder';
import type { ReminderRecord } from '@/lib/udhaar-reminder-history';

export const reminderHistoryLabels = {
  en: {
    mark: 'Mark as sent', saved: 'Reminder marked as sent.', error: 'Could not save reminder history on this device.',
    last: 'Last reminder', history: 'Reminder history', empty: 'No reminders marked as sent.',
    snapshot: 'Amounts and dates from the ledger when marked as sent.',
  },
  hi: {
    mark: 'भेजा गया दर्ज करें', saved: 'संदेश भेजा गया दर्ज हुआ।', error: 'इस डिवाइस पर संदेश का इतिहास सेव नहीं हुआ।',
    last: 'पिछला रिमाइंडर', history: 'रिमाइंडर का इतिहास', empty: 'कोई रिमाइंडर भेजा गया दर्ज नहीं है।',
    snapshot: 'भेजा गया दर्ज करते समय खाते की राशि और तारीखें।',
  },
  mr: {
    mark: 'पाठवले म्हणून नोंदवा', saved: 'संदेश पाठवला म्हणून नोंद झाली.', error: 'या उपकरणावर संदेशाचा इतिहास जतन झाला नाही.',
    last: 'शेवटचा आठवण संदेश', history: 'आठवण संदेशांचा इतिहास', empty: 'कोणताही संदेश पाठवला म्हणून नोंदलेला नाही.',
    snapshot: 'पाठवले म्हणून नोंदवतानाच्या खात्यातील रक्कम आणि तारखा.',
  },
};

export function ReminderHistory({ records, language, unavailable }: {
  records: readonly ReminderRecord[];
  language: LedgerLanguage;
  unavailable: boolean;
}) {
  const labels = reminderHistoryLabels[language];
  const c = ledgerLabels(language);
  const sent = new Intl.DateTimeFormat(c.locale, { dateStyle: 'medium', timeStyle: 'short' });
  const due = new Intl.DateTimeFormat(c.locale, { dateStyle: 'medium', timeZone: 'UTC' });
  return <details className="rounded-lg border p-3 text-sm">
    <summary className="cursor-pointer font-semibold">{labels.history}</summary>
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
        </li>)}
      </ul>
    </> : <p className="mt-2">{labels.empty}</p>}
  </details>;
}
