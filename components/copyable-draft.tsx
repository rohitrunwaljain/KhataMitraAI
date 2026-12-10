'use client';

import { useId, useRef, useState } from 'react';
import { Copy } from 'lucide-react';
import type { AppSettings } from '@/lib/types';

type CopyLabels = Record<'review' | 'preview' | 'copy' | 'close' | 'copied' | 'manual', string>;

const action = 'inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const green = 'bg-[#25D366] text-[#10271A] hover:bg-[#20BE5C] focus-visible:outline-emerald-800';
const outline = 'border border-navy bg-card text-navy hover:bg-secondary focus-visible:outline-navy';

export function CopyableDraft({ message, copy, language, variant, rows = 4, icon, extraAction, editable = false, markSent }: {
  message: string;
  copy: CopyLabels;
  language: AppSettings['language'];
  variant: 'reminder' | 'receipt';
  rows?: number;
  editable?: boolean;
  icon: React.ReactNode;
  extraAction?: React.ReactNode;
  markSent?: { label: string; saved: string; error: string; record: () => void };
}) {
  const isReminder = variant === 'reminder';
  const buttonClass = action + ' ' + (isReminder ? green : outline);
  const reviewClass = isReminder ? buttonClass : action +
    ' border border-sky-300 bg-sky-100 text-sky-950 hover:bg-sky-200 focus-visible:outline-sky-700';
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? message;
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<'saved' | 'error' | null>(null);
  const recorded = useRef(false);
  const [status, setStatus] = useState<'copied' | 'manual' | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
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
      <button ref={button} type="button" className={reviewClass + " max-w-full whitespace-normal text-start"} aria-expanded={open} aria-controls={open ? id : undefined}
        onClick={() => { setStatus(null); setDraft(null); setSent(null); recorded.current = false; setOpen(!open); }}>
        {icon}{copy.review}
      </button>
      {open && <div id={id} className={'space-y-2 rounded-xl border p-3 ' + (isReminder
        ? 'border-emerald-300 bg-emerald-50 text-[#10271A]' : 'bg-card text-foreground')}>
        <label htmlFor={id + '-draft'} className="block text-sm font-semibold">{copy.preview}</label>
        <textarea ref={field} id={id + '-draft'} readOnly={!editable} rows={rows} value={text}
          onChange={editable ? event => { setDraft(event.target.value); setStatus(null); } : undefined}
          className={'block w-full rounded-md border bg-white p-2 text-sm leading-relaxed ' + (isReminder ? 'border-emerald-400' : 'border-input')} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={buttonClass} disabled={!text.trim()} onClick={() => void copyDraft(text)}>
            <Copy aria-hidden="true" className="h-4 w-4 shrink-0" />{copy.copy}
          </button>
          {markSent && <button type="button" className="min-h-10 rounded-lg border border-current px-2 text-start text-sm font-semibold disabled:opacity-60"
            disabled={!text.trim() || sent === 'saved'} onClick={() => {
              if (recorded.current) return;
              try {
                markSent.record();
                recorded.current = true;
                setSent('saved');
              } catch {
                setSent('error');
              }
            }}>{markSent.label}</button>}
          {extraAction}
          <button type="button" className="min-h-10 px-2 text-sm font-semibold underline"
            onClick={() => { setOpen(false); setStatus(null); button.current?.focus(); }}>{copy.close}</button>
        </div>
        {sent && markSent && <p role={sent === 'error' ? 'alert' : 'status'} className="text-sm">{markSent[sent]}</p>}
        {status && <p role="status" className="text-sm">{copy[status]}</p>}
      </div>}
    </div>
  );
}
