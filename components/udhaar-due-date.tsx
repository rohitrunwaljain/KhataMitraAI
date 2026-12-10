'use client';

import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { saveUdhaarDueDate } from '@/lib/db';
import { ledgerLabels, type LedgerLanguage } from '@/lib/i18n/ledger';
import { isUdhaarDueDate, udhaarDueStatus } from '@/lib/udhaar-due-dates';
import type { Transaction } from '@/lib/types';

export function UdhaarDueDate({ entry, language, refresh, outstandingPaise = 0, today = '' }: {
  entry: Transaction;
  language: LedgerLanguage;
  refresh: () => Promise<void>;
  outstandingPaise?: number;
  today?: string;
}) {
  const [original, setOriginal] = useState<Transaction | null>(null);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const busy = useRef(false);
  const id = useId();
  const c = ledgerLabels(language);
  const t = (en: string, hi: string, mr: string) => ({ en, hi, mr })[language];
  if (entry.type !== 'udhaar_given' || entry.udhaarVoid) return null;

  const date = entry.udhaarDueDate;
  const due = udhaarDueStatus(date, outstandingPaise, today);
  const dateLabel = t('Due date', 'भुगतान की तय तारीख', 'परतफेडीची ठरलेली तारीख');

  async function save() {
    if (!original || busy.current) return;
    if (value && !isUdhaarDueDate(value)) {
      setMessage(t('Enter a valid date.', 'सही तारीख डालें।', 'वैध तारीख टाका.'));
      return;
    }
    busy.current = true;
    setSaving(true);
    setMessage('');
    try {
      const saved = await saveUdhaarDueDate(original, value);
      await refresh();
      setOriginal(null);
      if (!saved) setMessage(t('This entry changed. Open the due date again.', 'एंट्री बदल गई है। तारीख फिर से खोलें।', 'नोंद बदलली आहे. तारीख पुन्हा उघडा.'));
    } catch {
      setMessage(t('Could not save the due date. Try again.', 'तारीख सेव नहीं हुई। फिर कोशिश करें।', 'तारीख जतन झाली नाही. पुन्हा प्रयत्न करा.'));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return <div className="w-full space-y-2 text-sm">
    <p className={due === 'overdue' ? 'font-semibold text-red-800 dark:text-red-300' : ''}>
      {isUdhaarDueDate(date) ? <>
        {due === 'overdue' ? t('Overdue', 'भुगतान की तारीख बीत गई', 'परतफेडीची तारीख उलटली')
          : due === 'today' ? t('Due today', 'आज भुगतान देय है', 'आज परतफेड देय आहे') : dateLabel}
        {' · '}<time dateTime={date}>{new Intl.DateTimeFormat(c.locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date))}</time>
        {(due === 'overdue' || due === 'today') && <> · {c.text('outstanding')} {c.money(outstandingPaise / 100)}</>}
      </> : t('No due date', 'भुगतान की तारीख तय नहीं है', 'परतफेडीची तारीख ठरलेली नाही')}
    </p>
    {original ? <form className="space-y-2" onSubmit={event => { event.preventDefault(); void save(); }}>
      <label htmlFor={id} className="block font-medium">{dateLabel}</label>
      <input id={id} type="date" min="1000-01-01" max="9999-12-31" value={value} disabled={saving}
        onChange={event => setValue(event.target.value)} className="block w-full min-w-0 max-w-xs rounded-md border bg-background p-2" />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={saving}>{saving ? c.text('saving') : t('Save due date', 'तारीख सेव करें', 'तारीख जतन करा')}</Button>
        {value && <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => setValue('')}>
          {t('Clear date', 'तारीख हटाएँ', 'तारीख काढा')}
        </Button>}
        <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => { setOriginal(null); setMessage(''); }}>{c.text('cancel')}</Button>
      </div>
    </form> : <Button type="button" variant="outline" size="sm" className="hover:bg-slate-100 hover:text-slate-950" onClick={() => { setOriginal(entry); setValue(date ?? ''); setMessage(''); }}>
      {date ? t('Change due date', 'तारीख बदलें', 'तारीख बदला') : t('Add due date', 'तारीख जोड़ें', 'तारीख जोडा')}
    </Button>}
    {message && <p role="alert">{message}</p>}
  </div>;
}
