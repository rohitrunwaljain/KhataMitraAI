'use client';

import { useId, useRef, useState } from 'react';
import { reviewRepayment, type RepaymentReview } from '@/lib/udhaar-repayment';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 });
const primary = 'rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';

export function CustomerRepayment({ name, balance, onSave }: {
  name: string;
  balance: number;
  onSave: (review: RepaymentReview) => Promise<'saved' | 'changed'>;
}) {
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
        setMessage('The balance changed. Review the latest amount before saving.');
        return;
      }
      close();
      setSaved(true);
    } catch {
      setMessage('Could not save the repayment. Please try again.');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return <div className="space-y-2 text-sm">
    {saved && <p role="status">Repayment recorded.</p>}
    {!open && balance > 0 && <button type="button" className={primary} onClick={() => { setSaved(false); setOpen(true); }}>
      Record Repayment
    </button>}
    {open && <div className="space-y-3 rounded-lg border p-3">
      {review ? <>
        <p className="break-words">
          Confirm <strong>{money.format(review.entry.amount)}</strong> repayment from <strong>{name}</strong>.
        </p>
        <p>Outstanding before repayment: {money.format(review.balancePaise / 100)}</p>
        <p>Outstanding after repayment: {money.format(review.remaining)}</p>
        {review.excess > 0 && <p className="rounded-md bg-muted p-2">
          This repayment exceeds the recorded outstanding balance by <strong>{money.format(review.excess)}</strong>.
        </p>}
        <div className="flex flex-wrap gap-3">
          <button type="button" className={primary} disabled={saving} onClick={() => void confirm()}>
            {saving ? 'Saving…' : 'Confirm repayment'}
          </button>
          <button type="button" className="underline" disabled={saving} onClick={() => { setReview(null); setMessage(''); }}>Change amount</button>
          <button type="button" className="underline" disabled={saving} onClick={close}>Cancel</button>
        </div>
      </> : <form className="space-y-2" onSubmit={event => {
        event.preventDefault();
        const next = reviewRepayment(amount, name, balance);
        if (!next) { setMessage('Enter a positive amount with up to two decimal places.'); return; }
        if (balance <= 0) { setMessage('This customer has no outstanding Udhaar.'); return; }
        setMessage('');
        setReview(next);
      }}>
        <p>Current outstanding: <strong>{money.format(balance)}</strong></p>
        <label className="block font-medium" htmlFor={id}>Repayment amount in rupees</label>
        <input className="block w-full rounded-md border bg-background px-3 py-2" id={id} inputMode="decimal"
          value={amount} maxLength={16} onChange={event => { setAmount(event.target.value); setMessage(''); }} />
        <div className="flex flex-wrap gap-3">
          <button className={primary}>Review repayment</button>
          <button type="button" className="underline" onClick={close}>Cancel</button>
        </div>
      </form>}
      {message && <p role="alert">{message}</p>}
    </div>}
  </div>;
}
