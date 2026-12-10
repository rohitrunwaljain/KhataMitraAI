'use client';

import { useId, useRef, useState } from 'react';
import { ledgerLabels, type LedgerLanguage } from '@/lib/i18n/ledger';
import { reviewRepayment, type RepaymentReview } from '@/lib/udhaar-repayment';

const primary = 'rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';

export function CustomerRepayment({ name, balance, language, onSave }: {
  name: string;
  balance: number;
  language: LedgerLanguage;
  onSave: (review: RepaymentReview) => Promise<'saved' | 'changed'>;
}) {
  const c = ledgerLabels(language);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [review, setReview] = useState<RepaymentReview | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState(false);
  const inFlight = useRef(false);
  const id = useId();

  function close() {
    setOpen(false);
    setReview(null);
    setAmount('');
    setMessage('');
  }

  async function confirm() {
    if (!review || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setMessage('');
    try {
      if (await onSave(review) === 'changed') {
        setReview(null);
        setMessage(c.text('changed'));
        return;
      }
      close();
      setSaved(true);
    } catch {
      setMessage(c.text('saveFailed'));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return <div className="space-y-2 text-sm">
    {saved && <p role="status">{c.text('recorded')}</p>}
    {!open && balance > 0 && <button type="button" className={primary} onClick={() => { setSaved(false); setOpen(true); }}>
      {c.text('record')}
    </button>}
    {open && <div className="space-y-3 rounded-lg border p-3">
      {review ? <>
        <p className="break-words">
          {c.confirmAmount(name, review.entry.amount)}
        </p>
        <p>{c.text('before')}: {c.money(review.balancePaise / 100)}</p>
        <p>{c.text('after')}: {c.money(review.remaining)}</p>
        {review.excess > 0 && <p className="rounded-md bg-muted p-2">
          {c.excess(review.excess)}
        </p>}
        <div className="flex flex-wrap gap-3">
          <button type="button" className={primary} disabled={saving} onClick={() => void confirm()}>
            {saving ? c.text('saving') : c.text('confirm')}
          </button>
          <button type="button" className="underline" disabled={saving} onClick={() => { setReview(null); setMessage(''); }}>{c.text('edit')}</button>
          <button type="button" className="underline" disabled={saving} onClick={close}>{c.text('cancel')}</button>
        </div>
      </> : <form className="space-y-2" onSubmit={event => {
        event.preventDefault();
        const next = reviewRepayment(amount, name, balance);
        if (!next) { setMessage(c.text('invalidAmount')); return; }
        if (balance <= 0) { setMessage(c.text('noBalance')); return; }
        setMessage('');
        setReview(next);
      }}>
        <p>{c.text('current')}: <strong>{c.money(balance)}</strong></p>
        <label className="block font-medium" htmlFor={id}>{c.text('amount')}</label>
        <input className="block w-full rounded-md border bg-background px-3 py-2" id={id} inputMode="decimal"
          value={amount} maxLength={16} onChange={event => { setAmount(event.target.value); setMessage(''); }} />
        <div className="flex flex-wrap gap-3">
          <button className={primary}>{c.text('review')}</button>
          <button type="button" className="underline" onClick={close}>{c.text('cancel')}</button>
        </div>
      </form>}
      {message && <p role="alert">{message}</p>}
    </div>}
  </div>;
}
