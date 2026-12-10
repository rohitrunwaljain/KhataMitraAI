'use client';

import { MessageCircle } from 'lucide-react';
import { createUdhaarReminder, reminderCopy, type ReminderLanguage } from '@/lib/udhaar-reminder';
import { CopyableDraft } from './copyable-draft';

export function CustomerReminder({ name, balance, language }: {
  name: string;
  balance: number;
  language: ReminderLanguage;
}) {
  const message = createUdhaarReminder(name, balance, language);
  if (!message) return null;
  return <CopyableDraft message={message} copy={reminderCopy[language]} language={language} variant="reminder"
    icon={<MessageCircle aria-hidden="true" className="h-4 w-4 shrink-0" />} />;
}
