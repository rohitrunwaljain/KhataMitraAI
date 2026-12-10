'use client';

import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { saveCustomerNameCorrection } from '@/lib/db';
import { ledgerLabels, type LedgerLanguage } from '@/lib/i18n/ledger';
import { previewNameCorrection, type NameCorrection } from '@/lib/udhaar-name-correction';
import type { Transaction } from '@/lib/types';

export function CustomerNameCorrection({ entry, ledger, language, refresh }: {
  entry: Transaction; ledger: Transaction[]; language: LedgerLanguage; refresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [review, setReview] = useState<NameCorrection | null>(null);
  const [status, setStatus] = useState<'idle' | 'invalid' | 'saving' | 'changed' | 'error' | 'saved'>('idle');
  const busy = useRef(false);
  const id = useId();
  const c = ledgerLabels(language);
  const choose = (en: string, hi: string, mr: string) => ({ en, hi, mr })[language];
  const unnamed = choose('No saved name', 'कोई नाम दर्ज नहीं', 'नाव नोंदलेले नाही');
  const money = (value: number) => c.money(Math.abs(value) / 100);
  const message = {
    idle: '', saving: '', saved: choose('Customer name corrected.', 'ग्राहक का नाम सुधार दिया गया।', 'ग्राहकाचे नाव दुरुस्त केले.'),
    invalid: choose('Enter a different customer name with up to 100 characters.',
      '100 अक्षरों तक का अलग ग्राहक नाम दर्ज करें।', '100 अक्षरांपर्यंत वेगळे ग्राहक नाव लिहा.'),
    changed: choose('The entry or balance changed. Review the latest details and try again.',
      'एंट्री या बकाया बदल गया है। नई जानकारी देखकर फिर कोशिश करें।',
      'नोंद किंवा बाकी बदलली आहे. नवीन तपशील तपासून पुन्हा प्रयत्न करा.'),
    error: choose('Could not save the correction. Check browser storage and try again.',
      'सुधार सेव नहीं हुआ। ब्राउज़र स्टोरेज जाँचकर फिर कोशिश करें।',
      'दुरुस्ती जतन झाली नाही. ब्राउझर स्टोरेज तपासून पुन्हा प्रयत्न करा.'),
  }[status];
  const balanceLabel = (value: number) => value < 0
    ? choose('Excess repayment', 'बकाया से अधिक भुगतान', 'बाकीपेक्षा जास्त परतफेड') + ' ' + money(value)
    : c.text('outstanding') + ' ' + money(value);

  async function confirm() {
    if (!review || busy.current) return;
    busy.current = true;
    setStatus('saving');
    try {
      const saved = await saveCustomerNameCorrection(review);
      setReview(null);
      setStatus(saved ? 'saved' : 'changed');
      if (saved) setOpen(false);
      void refresh();
    } catch {
      setStatus('error');
    } finally {
      busy.current = false;
    }
  }

  return <div className="w-full space-y-2 border-t pt-2 text-sm">
    {!open && <Button type="button" variant="outline" size="sm"
      onClick={() => { setName(entry.partyName ?? ''); setStatus('idle'); setOpen(true); }}>
      {choose('Correct Customer Name', 'ग्राहक का नाम सुधारें', 'ग्राहकाचे नाव दुरुस्त करा')}
    </Button>}
    {open && (review ? <div className="space-y-2 rounded-md border p-3">
      <p className="break-words"><strong>{review.original.partyName || unnamed}</strong> → <strong>{review.name}</strong></p>
      <p>{choose('Before → After', 'पहले → बाद में', 'आधी → नंतर')}</p>
      <ul className="space-y-2">
        {review.balances.map(row => <li key={row.key} className="break-words">
          <strong>{row.label || unnamed}</strong>
          <p>{balanceLabel(row.before)} → {balanceLabel(row.after)}</p>
        </li>)}
      </ul>
      <Button type="button" size="sm" className="bg-navy text-white hover:bg-navy/90" disabled={status === 'saving'} onClick={() => void confirm()}>
        {status === 'saving' ? c.text('saving') : choose('Confirm name correction', 'नाम सुधार की पुष्टि करें', 'नाव दुरुस्ती निश्चित करा')}
      </Button>
    </div> : <form className="space-y-2" onSubmit={event => {
      event.preventDefault();
      const next = previewNameCorrection(ledger, entry.id, name);
      if (!next) { setStatus('invalid'); return; }
      setStatus('idle');
      setReview(next);
    }}>
      <label htmlFor={id} className="block font-medium">{choose('Correct customer name', 'सही ग्राहक का नाम', 'ग्राहकाचे योग्य नाव')}</label>
      <input id={id} className="w-full rounded-md border bg-background p-2" value={name} maxLength={100}
        onChange={event => setName(event.target.value)} />
      <Button size="sm" variant="outline">{choose('Review changes', 'बदलाव देखें', 'बदल तपासा')}</Button>
    </form>)}
    {open && <Button type="button" size="sm" variant="ghost" disabled={status === 'saving'}
      onClick={() => { setOpen(false); setReview(null); setStatus('idle'); }}>{c.text('cancel')}</Button>}
    {message && <p role={status === 'saved' ? 'status' : 'alert'}>{message}</p>}
    {!!entry.customerNameEdits?.length && <details>
      <summary className="cursor-pointer">{choose('Name edit history', 'नाम में बदलाव का इतिहास', 'नाव बदलाचा इतिहास')}</summary>
      <ul className="mt-1 space-y-1">
        {entry.customerNameEdits.map((edit, index) => <li key={index} className="break-words">
          {edit.from || unnamed} → {edit.to} · <time dateTime={edit.editedAt}>{new Date(edit.editedAt).toLocaleString(c.locale)}</time>
        </li>)}
      </ul>
    </details>}
  </div>;
}
