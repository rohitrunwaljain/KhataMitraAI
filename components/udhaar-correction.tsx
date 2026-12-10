'use client';

import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { saveCustomerNameCorrection, saveUdhaarAmountCorrection } from '@/lib/db';
import { ledgerLabels, type LedgerLanguage } from '@/lib/i18n/ledger';
import { previewNameCorrection, type NameCorrection } from '@/lib/udhaar-name-correction';
import { previewAmountCorrection, type AmountCorrection } from '@/lib/udhaar-amount-correction';
import type { Transaction } from '@/lib/types';

export function UdhaarCorrection({ entry, ledger, language, refresh, field }: {
  field: 'name' | 'amount';
  entry: Transaction; ledger: Transaction[]; language: LedgerLanguage; refresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const isName = field === 'name';
  const [value, setValue] = useState('');
  const [review, setReview] = useState<NameCorrection | AmountCorrection | null>(null);
  const [status, setStatus] = useState<'idle' | 'invalid' | 'saving' | 'changed' | 'error' | 'saved'>('idle');
  const busy = useRef(false);
  const id = useId();
  const c = ledgerLabels(language);
  const choose = (en: string, hi: string, mr: string) => ({ en, hi, mr })[language];
  const unnamed = choose('No saved name', 'कोई नाम दर्ज नहीं', 'नाव नोंदलेले नाही');
  const money = (value: number) => c.money(Math.abs(value) / 100);
  const message = {
    idle: '', saving: '', saved: isName ? choose('Customer name corrected.', 'ग्राहक का नाम सुधार दिया गया।', 'ग्राहकाचे नाव दुरुस्त केले.')
      : choose('Amount corrected.', 'राशि सुधार दी गई।', 'रक्कम दुरुस्त केली.'),

    invalid: isName ? choose('Enter a different customer name with up to 100 characters.',
      '100 अक्षरों तक का अलग ग्राहक नाम दर्ज करें।', '100 अक्षरांपर्यंत वेगळे ग्राहक नाव लिहा.')
      : choose('Enter a different positive amount with up to two decimal places.',
        'शून्य से बड़ी अलग राशि दर्ज करें। दशमलव के बाद अधिकतम दो अंक रखें।',
        'शून्यापेक्षा मोठी वेगळी रक्कम लिहा. दशांशानंतर जास्तीत जास्त दोन अंक वापरा.'),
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
      const saved = await ('name' in review ? saveCustomerNameCorrection(review) : saveUdhaarAmountCorrection(review));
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
      onClick={() => { setValue(isName ? entry.partyName ?? '' : String(entry.amount)); setStatus('idle'); setOpen(true); }}>
      {isName ? choose('Correct Customer Name', 'ग्राहक का नाम सुधारें', 'ग्राहकाचे नाव दुरुस्त करा')
        : choose('Correct Amount', 'राशि सुधारें', 'रक्कम दुरुस्त करा')}
    </Button>}
    {open && (review ? <div className="space-y-2 rounded-md border p-3">
      <p className="break-words">
        {'name' in review ? <><strong>{review.original.partyName || unnamed}</strong> → <strong>{review.name}</strong></>
          : <><strong>{c.money(review.original.amount)}</strong> → <strong>{c.money(review.amount)}</strong></>}
      </p>
      <p>{choose('Before → After', 'पहले → बाद में', 'आधी → नंतर')}</p>
      <ul className="space-y-2">
        {review.balances.map(row => <li key={row.key} className="break-words">
          <strong>{row.label || unnamed}</strong>
          <p>{balanceLabel(row.before)} → {balanceLabel(row.after)}</p>
        </li>)}
      </ul>
      <Button type="button" size="sm" className="bg-navy text-white hover:bg-navy/90" disabled={status === 'saving'} onClick={() => void confirm()}>
        {status === 'saving' ? c.text('saving') : isName ? choose('Confirm name correction', 'नाम सुधार की पुष्टि करें', 'नाव दुरुस्ती निश्चित करा')
          : choose('Confirm amount correction', 'राशि सुधार की पुष्टि करें', 'रक्कम दुरुस्ती निश्चित करा')}
      </Button>
    </div> : <form className="space-y-2" onSubmit={event => {
      event.preventDefault();
      const next = isName ? previewNameCorrection(ledger, entry.id, value) : previewAmountCorrection(ledger, entry.id, value);
      if (!next) { setStatus('invalid'); return; }
      setStatus('idle');
      setReview(next);
    }}>
      <label htmlFor={id} className="block font-medium">{isName ? choose('Correct customer name', 'सही ग्राहक का नाम', 'ग्राहकाचे योग्य नाव')
        : choose('Correct amount in rupees', 'सही राशि रुपये में', 'योग्य रक्कम रुपयांत')}</label>
      <input id={id} className="w-full rounded-md border bg-background p-2" value={value}
        inputMode={isName ? 'text' : 'decimal'} maxLength={isName ? 100 : 16}
        onChange={event => setValue(event.target.value)} />
      <Button size="sm" variant="outline">{choose('Review changes', 'बदलाव देखें', 'बदल तपासा')}</Button>
    </form>)}
    {open && <Button type="button" size="sm" variant="ghost" className="text-navy hover:bg-slate-100 hover:text-slate-950" disabled={status === 'saving'}
      onClick={() => { setOpen(false); setReview(null); setStatus('idle'); }}>{c.text('cancel')}</Button>}
    {message && <p role={status === 'saved' ? 'status' : 'alert'}>{message}</p>}
    {isName && !!entry.customerNameEdits?.length && <details>
      <summary className="cursor-pointer">{choose('Name edit history', 'नाम में बदलाव का इतिहास', 'नाव बदलाचा इतिहास')}</summary>
      <ul className="mt-1 space-y-1">
        {entry.customerNameEdits.map((edit, index) => <li key={index} className="break-words">
          {edit.from || unnamed} → {edit.to} · <time dateTime={edit.editedAt}>{new Date(edit.editedAt).toLocaleString(c.locale)}</time>
        </li>)}
      </ul>
    </details>}
    {!isName && !!entry.udhaarAmountEdits?.length && <details>
      <summary className="cursor-pointer">{choose('Amount edit history', 'राशि में बदलाव का इतिहास', 'रक्कम बदलाचा इतिहास')}</summary>
      <ul className="mt-1 space-y-1">
        {entry.udhaarAmountEdits.map((edit, index) => <li key={index} className="break-words">
          {c.money(edit.from)} → {c.money(edit.to)} · <time dateTime={edit.editedAt}>{new Date(edit.editedAt).toLocaleString(c.locale)}</time>
        </li>)}
      </ul>
    </details>}
  </div>;
}
