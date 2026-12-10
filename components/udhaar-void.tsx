'use client';

import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { saveUdhaarVoid } from '@/lib/db';
import { ledgerLabels, type LedgerLanguage } from '@/lib/i18n/ledger';
import { previewUdhaarVoid, type UdhaarVoidReview } from '@/lib/udhaar-void';
import type { Transaction } from '@/lib/types';

function label(language: LedgerLanguage, en: string, hi: string, mr: string) {
  return { en, hi, mr }[language];
}

export function VoidedEntryNote({ entry, language }: { entry: Transaction; language: LedgerLanguage }) {
  const audit = entry.udhaarVoid;
  const history = entry.udhaarRestorations ?? [];
  if (!audit && !history.length) return null;
  const t = (en: string, hi: string, mr: string) => label(language, en, hi, mr);
  const event = (title: string, reason: string, at: string) => <p>
    <strong>{title}</strong> · <time dateTime={at}>{new Date(at).toLocaleString(language + '-IN')}</time>
    <br />{t('Reason', 'कारण', 'कारण')}: {reason}
  </p>;
  const voided = t('Voided', 'रद्द की गई एंट्री', 'रद्द केलेली नोंद');
  return <div className="w-full space-y-2 break-words rounded-md bg-muted p-2 text-sm">
    {audit && event(voided, audit.reason, audit.voidedAt)}
    {history.length > 0 && <details>
      <summary className="cursor-pointer font-semibold">{t('Restoration history', 'बहाली का इतिहास', 'पुनर्स्थापनेचा इतिहास')}</summary>
      <ol className="mt-2 space-y-2">
        {history.map((cycle, index) => <li key={index} className="space-y-1 border-t pt-2">
          {event(voided, cycle.reason, cycle.voidedAt)}
          {event(t('Restored', 'बहाल की गई एंट्री', 'पुन्हा सक्रिय केलेली नोंद'), cycle.restoreReason, cycle.restoredAt)}
        </li>)}
      </ol>
    </details>}
  </div>;
}

export function UdhaarVoid({ entry, ledger, language, refresh }: {
  entry: Transaction; ledger: Transaction[]; language: LedgerLanguage; refresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [review, setReview] = useState<UdhaarVoidReview | null>(null);
  const [status, setStatus] = useState<'idle' | 'invalid' | 'saving' | 'stale' | 'error'>('idle');
  const active = useRef(false);
  const id = useId();
  const c = ledgerLabels(language);
  const t = (en: string, hi: string, mr: string) => label(language, en, hi, mr);
  const restoring = Boolean(entry.udhaarVoid);
  const message = {
    idle: '', saving: '',
    invalid: restoring ? t('Enter a reason for restoring this entry.', 'एंट्री बहाल करने का कारण लिखें।', 'नोंद पुन्हा सक्रिय करण्याचे कारण लिहा.') : t('Enter a reason for voiding this entry.', 'एंट्री रद्द करने का कारण लिखें।', 'नोंद रद्द करण्याचे कारण लिहा.'),
    stale: t('The entry or balance changed. Review it again.', 'एंट्री या बकाया बदल गया है। फिर से जाँचें।', 'नोंद किंवा बाकी बदलली आहे. पुन्हा तपासा.'),
    error: restoring ? t('Could not restore the entry. Try again.', 'एंट्री बहाल नहीं हुई। फिर कोशिश करें।', 'नोंद पुन्हा सक्रिय झाली नाही. पुन्हा प्रयत्न करा.') : t('Could not void the entry. Check browser storage and try again.', 'एंट्री रद्द नहीं हुई। ब्राउज़र स्टोरेज जाँचकर फिर कोशिश करें।', 'नोंद रद्द झाली नाही. ब्राउझर स्टोरेज तपासून पुन्हा प्रयत्न करा.'),
  }[status];
  const balance = (paise: number) => (paise < 0
    ? t('Excess repayment', 'बकाया से अधिक भुगतान', 'बाकीपेक्षा जास्त परतफेड')
    : c.text('outstanding')) + ' ' + c.money(Math.abs(paise) / 100);

  async function confirm() {
    if (!review || active.current) return;
    active.current = true;
    setStatus('saving');
    try {
      const saved = await saveUdhaarVoid(review);
      setReview(null);
      setStatus(saved ? 'idle' : 'stale');
      if (saved) setOpen(false);
      await refresh();
    } catch {
      setStatus('error');
    } finally {
      active.current = false;
    }
  }

  return <div className="w-full space-y-2 border-t pt-2 text-sm">
    {!open ? <Button type="button" variant="outline" size="sm" className={restoring ? "border-teal-300 text-teal-800" : "border-red-300 text-red-800 hover:bg-red-50 hover:text-red-950"}
      onClick={() => { setReason(''); setStatus('idle'); setOpen(true); }}>
      {restoring ? t('Restore Entry', 'एंट्री बहाल करें', 'नोंद पुन्हा सक्रिय करा') : t('Void Entry', 'एंट्री रद्द करें', 'नोंद रद्द करा')}
    </Button> : review ? <div className="space-y-2 rounded-md border p-3">
      <p className="break-words font-semibold">{review.original.partyName || t('No saved name','कोई नाम दर्ज नहीं','नाव नोंदलेले नाही')} · {c.money(review.original.amount)}</p>
      <p>{balance(review.before)} → {balance(review.after)}</p>
      <p className="break-words">{t('Reason', 'कारण', 'कारण')}: {review.reason}</p>
      <p>{t('This changes the ledger only. Any actual payment stays as it was.',
        'इससे केवल खाता बदलेगा। किया गया भुगतान वापस नहीं होगा।',
        'यामुळे फक्त खाते बदलेल. प्रत्यक्ष दिलेले पैसे परत होणार नाहीत.')}</p>
      <Button type="button" size="sm" className={restoring ? "bg-teal-800 text-white hover:bg-teal-900" : "bg-red-800 text-white hover:bg-red-900"} disabled={status === 'saving'} onClick={() => void confirm()}>
        {status === 'saving' ? c.text('saving') : restoring ? t('Confirm restore', 'बहाली की पुष्टि करें', 'पुनर्स्थापनेची पुष्टी करा') : t('Confirm void', 'एंट्री रद्द करने की पुष्टि करें', 'नोंद रद्द करण्याची पुष्टी करा')}
      </Button>
    </div> : <form className="space-y-2" onSubmit={event => {
      event.preventDefault();
      const next = previewUdhaarVoid(ledger, entry.id, reason, restoring);
      if (!next) { setStatus('invalid'); return; }
      setStatus('idle');
      setReview(next);
    }}>
      <label htmlFor={id} className="block font-medium">{restoring ? t('Reason for restoring', 'बहाल करने का कारण', 'पुन्हा सक्रिय करण्याचे कारण') : t('Reason for voiding', 'रद्द करने का कारण', 'रद्द करण्याचे कारण')}</label>
      <input id={id} maxLength={200} value={reason} onChange={event => setReason(event.target.value)}
        className="w-full rounded-md border bg-background p-2" />
      <Button variant="outline" size="sm">{restoring ? t('Review restore', 'बहाली की समीक्षा करें', 'पुनर्स्थापना तपासा') : t('Review void', 'बदलाव देखें', 'बदल तपासा')}</Button>
    </form>}
    {open && <Button type="button" size="sm" variant="ghost" className="hover:bg-slate-100 hover:text-slate-950"
      disabled={status === 'saving'} onClick={() => { setOpen(false); setReview(null); setStatus('idle'); }}>{c.text('cancel')}</Button>}
    {message && <p role="alert">{message}</p>}
  </div>;
}
