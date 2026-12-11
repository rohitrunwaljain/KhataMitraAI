import { useId, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { CopyableDraft } from '@/components/copyable-draft';
import { createDueDateReminder, dueReminderCopy, reminderCopy } from '@/lib/udhaar-reminder';
import { ledgerLabels, type LedgerLanguage } from '@/lib/i18n/ledger';
import { reminderHistoryLabels } from '@/components/udhaar-reminder-history';
import type { ReminderRecord } from '@/lib/udhaar-reminder-history';
import { collectionPeriods, followUpFilters, matchesFollowUp, summarizeUdhaarCollections, type FollowUpFilter, type CollectionPeriod, type CollectionCustomer } from '@/lib/udhaar-collections';

const labels = {
  en: {
    filter: 'Follow-up filter', all: 'All overdue customers', never: 'Never reminded', sevenDays: 'Last reminded 7+ days ago',
    noMatches: 'No overdue customers match this filter.', unavailable: 'Reminder history is unavailable. Follow-up filters are disabled.',
    title: 'Udhaar collections', overdue: 'Overdue', today: 'Due today', upcoming: 'Upcoming',
    scope: 'Unpaid credit with a due date. Each group shows the earliest due date for each customer.',
    empty: 'No unpaid credit with a due date in this group.',
  },
  hi: {
    filter: 'फ़ॉलो-अप फ़िल्टर', all: 'सभी देय तारीख पार कर चुके ग्राहक', never: 'कभी याद नहीं दिलाया', sevenDays: 'पिछला रिमाइंडर 7 या अधिक दिन पहले',
    noMatches: 'इस फ़िल्टर में कोई ग्राहक नहीं मिला।', unavailable: 'रिमाइंडर इतिहास उपलब्ध नहीं है। फ़ॉलो-अप फ़िल्टर बंद हैं।',
    title: 'उधार वसूली', overdue: 'भुगतान की तारीख बीत गई', today: 'आज भुगतान देय है', upcoming: 'आने वाले भुगतान',
    scope: 'तय तारीख वाला बाकी उधार। हर समूह में ग्राहक की सबसे पहली देय तारीख दिखती है।',
    empty: 'इस समूह में तय तारीख वाला कोई बाकी उधार नहीं है।',
  },
  mr: {
    filter: 'पाठपुरावा फिल्टर', all: 'देय तारीख उलटलेले सर्व ग्राहक', never: 'कधीही आठवण दिली नाही', sevenDays: 'शेवटची आठवण ७ किंवा अधिक दिवसांपूर्वी',
    noMatches: 'या फिल्टरशी जुळणारे ग्राहक नाहीत.', unavailable: 'आठवण संदेशांचा इतिहास उपलब्ध नाही. पाठपुरावा फिल्टर बंद आहेत.',
    title: 'उधारी वसुली', overdue: 'परतफेडीची तारीख उलटली', today: 'आज परतफेड देय आहे', upcoming: 'येणारी देयके',
    scope: 'तारीख ठरलेली बाकी उधारी. प्रत्येक गटात ग्राहकाची सर्वात आधीची देय तारीख दिसते.',
    empty: 'या गटात तारीख ठरलेली बाकी उधारी नाही.',
  },
};

const tones = {
  overdue: 'border-red-200 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100',
  today: 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100',
  upcoming: 'border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-100',
};

export function UdhaarCollections({ groups, language, openCustomer, history, markSent, today, historyUnavailable }: {
  groups: ReturnType<typeof summarizeUdhaarCollections>;
  language: LedgerLanguage;
  today: string;
  historyUnavailable: boolean;
  openCustomer: (key: string) => void;
  history: ReadonlyMap<string, ReminderRecord[]>;
  markSent: (customer: CollectionCustomer, period: CollectionPeriod) => void;
}) {
  const t = labels[language];
  const [followUp, setFollowUp] = useState<FollowUpFilter>('all');
  const filterId = useId();
  const activeFilter = historyUnavailable ? 'all' : followUp;
  const c = ledgerLabels(language);
  const sent = new Intl.DateTimeFormat(c.locale, { dateStyle: 'medium' });
  const historyLabels = reminderHistoryLabels[language];
  const dates = new Intl.DateTimeFormat(c.locale, { dateStyle: 'medium', timeZone: 'UTC' });
  return <section aria-labelledby="udhaar-collections-title" className="space-y-2">
    <h2 id="udhaar-collections-title" className="font-semibold">{t.title}</h2>
    <p className="text-sm text-muted-foreground">{t.scope}</p>
    <div className="grid items-start gap-2 sm:grid-cols-3">
      {collectionPeriods.map(period => {
        const group = groups[period];
        const filter = period === 'overdue' ? activeFilter : 'all';
        const customers = group.customers.filter(customer => matchesFollowUp(filter, history.get(customer.key)?.[0]?.sentAt, today));
        return <details key={period} className={'min-w-0 rounded-xl border ' + tones[period]}>
          <summary className="cursor-pointer break-words rounded-xl p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
            <span className="font-medium">{t[period]}</span>
            <span className="block font-bold tabular-nums">{c.money(group.totalPaise / 100)}</span>
          </summary>
          {period === 'overdue' && <div className="space-y-1 px-3 pb-3">
            <label htmlFor={filterId} className="block text-sm font-medium">{t.filter}</label>
            <select id={filterId} value={activeFilter} disabled={historyUnavailable}
              className="w-full min-w-0 rounded-md border border-current bg-transparent p-2 text-sm"
              onChange={event => {
                const selected = followUpFilters.find(option => option === event.target.value);
                if (selected) setFollowUp(selected);
              }}>
              {followUpFilters.map(option => <option key={option} value={option} className="bg-card text-foreground">{t[option]}</option>)}
            </select>
            {historyUnavailable && <p className="text-xs">{t.unavailable}</p>}
          </div>}
          {customers.length ? <ul className="space-y-2 px-3 pb-3">
            {customers.map(customer => {
              const last = history.get(customer.key)?.[0];
              return <li key={customer.key} className="space-y-2">
                <button type="button" className="w-full break-words rounded-md border border-current p-2 text-start text-sm focus-visible:outline focus-visible:outline-2"
                  onClick={() => openCustomer(customer.key)}>
                  <span className="block font-semibold underline">{customer.name}</span>
                  <span>{c.money(customer.amountPaise / 100)} · <time dateTime={customer.firstDueDate}>
                    {dates.format(new Date(customer.firstDueDate))}
                  </time></span>
                </button>
                {last && <p className="text-xs">{historyLabels.last}{' · '}
                  <time dateTime={last.sentAt}>{sent.format(new Date(last.sentAt))}</time>
                </p>}
                <CopyableDraft
                  key={JSON.stringify([language, customer.name, [...customer.amountsByDate]])}
                  message={createDueDateReminder(customer, period, language)}
                  copy={{ ...reminderCopy[language], review: dueReminderCopy[language].review }}
                  language={language}
                  variant="reminder"
                  icon={<MessageCircle aria-hidden="true" className="h-4 w-4 shrink-0" />}
                  markSent={{ label: historyLabels.mark, saved: historyLabels.saved, error: historyLabels.error,
                    record: () => markSent(customer, period) }}
                  editable
                />
              </li>;
            })}
          </ul> : <p className="px-3 pb-3 text-sm">{filter === 'all' ? t.empty : t.noMatches}</p>}
        </details>;
      })}
    </div>
  </section>;
}
