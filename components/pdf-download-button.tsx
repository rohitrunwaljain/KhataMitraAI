'use client';

import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type { AppSettings } from '@/lib/types';
import type { PdfDocument } from '@/lib/pdf-download';

const descriptions = {
  en: ['Download PDF', 'Preparing PDF…', 'Could not prepare the PDF. Please try again.'],
  hi: ['PDF डाउनलोड करें', 'PDF तैयार हो रही है…', 'PDF तैयार नहीं हुई। फिर कोशिश करें।'],
  mr: ['PDF डाउनलोड करा', 'PDF तयार होत आहे…', 'PDF तयार झाली नाही. पुन्हा प्रयत्न करा.'],
} as const;

export function PdfDownloadButton({ getDocument, language = 'en', size = 'normal' }: {
  getDocument: () => PdfDocument;
  language?: AppSettings['language'];
  size?: 'normal' | 'compact';
}) {
  const active = useRef(false);
  const [status, setStatus] = useState<'idle' | 'busy' | 'error'>('idle');
  const [label, preparing, error] = descriptions[language];
  async function run() {
    if (active.current) return;
    active.current = true;
    setStatus('busy');
    try {
      const report = getDocument();
      const { downloadPdf } = await import('@/lib/pdf-download');
      await downloadPdf(report);
      setStatus('idle');
    } catch {
      setStatus('error');
    } finally {
      active.current = false;
    }
  }
  return <div className="max-w-full">
    <button type="button" className={'inline-flex min-h-10 max-w-full items-center gap-2 rounded-lg border border-sky-300 bg-sky-100 text-left font-semibold text-sky-950 hover:bg-sky-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700 disabled:opacity-60 ' +
      (size === 'compact' ? 'px-3 py-2 text-xs' : 'px-4 py-2 text-sm')}
      onClick={() => void run()} disabled={status === 'busy'}>
      <Download aria-hidden="true" className="h-4 w-4 shrink-0" />{status === 'busy' ? preparing : label}
    </button>
    {status === 'error' && <p role="alert" className="mt-1 text-sm">{error}</p>}
  </div>;
}
