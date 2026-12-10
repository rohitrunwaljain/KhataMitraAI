'use client';

import { useId, useRef, useState } from 'react';
import { Copy, MessageCircle } from 'lucide-react';
import { createUdhaarReminder, reminderCopy, type ReminderLanguage } from '@/lib/udhaar-reminder';

const green = 'inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#25D366] px-4 py-2 text-sm font-semibold text-[#10271A] hover:bg-[#20BE5C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800';

export function CustomerReminder({ name, balance, language }: {
  name: string;
  balance: number;
  language: ReminderLanguage;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<'copied' | 'manual' | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const message = createUdhaarReminder(name, balance, language);
  const copy = reminderCopy[language];
  if (!message) return null;

  async function copyDraft(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus('manual');
    }
  }

  return (
    <div lang={language} className="space-y-2">
      <button ref={button} type="button" className={green} aria-expanded={open} aria-controls={open ? id : undefined}
        onClick={() => { setStatus(null); setOpen(!open); }}>
        <MessageCircle aria-hidden="true" className="h-4 w-4 shrink-0" />{copy.review}
      </button>
      {open && <div id={id} className="space-y-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-[#10271A]">
        <label htmlFor={id + '-draft'} className="block text-sm font-semibold">{copy.preview}</label>
        <textarea ref={field} id={id + '-draft'} readOnly rows={4} value={message}
          className="block w-full rounded-md border border-emerald-400 bg-white p-2 text-sm leading-relaxed" />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={green} onClick={() => void copyDraft(message)}>
            <Copy aria-hidden="true" className="h-4 w-4 shrink-0" />{copy.copy}
          </button>
          <button type="button" className="min-h-10 px-2 text-sm font-semibold underline"
            onClick={() => { setOpen(false); setStatus(null); button.current?.focus(); }}>{copy.close}</button>
        </div>
        {status && <p role="status" className="text-sm">{copy[status]}</p>}
      </div>}
    </div>
  );
}
