'use client';

import { PdfDownloadButton } from './pdf-download-button';
import { repaymentPdf } from '@/lib/pdf-reports';
import { Receipt } from 'lucide-react';
import type { AppSettings, Transaction } from '@/lib/types';
import { createRepaymentReceipt, receiptCopy } from '@/lib/udhaar-receipt';
import { CopyableDraft } from './copyable-draft';

export function CustomerReceipt({ entry, language }: { entry: Transaction; language: AppSettings['language'] }) {
  const message = createRepaymentReceipt(entry, language);
  if (!message) return null;
  return <div className="w-full min-w-0 pt-2">
    <CopyableDraft message={message} copy={receiptCopy[language]} language={language} variant="receipt" rows={6}
      extraAction={<PdfDownloadButton language={language} size="compact" getDocument={() => repaymentPdf(entry, language)} />}
      icon={<Receipt aria-hidden="true" className="h-4 w-4 shrink-0" />} />
  </div>;
}
