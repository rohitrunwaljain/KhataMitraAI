import type { AppSettings, Transaction } from './types';

export const receiptCopy = {
  en: {
    review: 'Review Receipt', preview: 'Repayment receipt preview', copy: 'Copy Receipt', close: 'Close',
    copied: 'Receipt copied.', manual: 'The receipt is selected. Use your device’s Copy command.',
    title: 'Udhaar Repayment Receipt', customer: 'Customer', amount: 'Payment received', date: 'Date',
    thanks: 'Thank you for your payment.',
  },
  hi: {
    review: 'रसीद देखें', preview: 'उधार भुगतान की रसीद', copy: 'रसीद कॉपी करें', close: 'बंद करें',
    copied: 'रसीद कॉपी हो गई।', manual: 'रसीद चुन ली गई है। अपने डिवाइस का कॉपी विकल्प इस्तेमाल करें।',
    title: 'उधार भुगतान की रसीद', customer: 'ग्राहक', amount: 'प्राप्त भुगतान', date: 'तारीख',
    thanks: 'भुगतान के लिए धन्यवाद।',
  },
  mr: {
    review: 'पावती पहा', preview: 'उधारी परतफेडीची पावती', copy: 'पावती कॉपी करा', close: 'बंद करा',
    copied: 'पावती कॉपी झाली.', manual: 'पावती निवडली आहे. तुमच्या उपकरणावरील कॉपी पर्याय वापरा.',
    title: 'उधारी परतफेडीची पावती', customer: 'ग्राहक', amount: 'मिळालेली रक्कम', date: 'दिनांक',
    thanks: 'परतफेड केल्याबद्दल धन्यवाद.',
  },
};

export function createRepaymentReceipt(entry: Transaction, language: AppSettings['language']) {
  if (entry.udhaarVoid || entry.type !== 'udhaar_repaid' || !entry.partyName?.trim() || !Number.isFinite(entry.amount) || entry.amount < 0.005) return null;
  const date = new Date(entry.date);
  if (!Number.isFinite(+date)) return null;
  const locale = language + '-IN';
  const copy = receiptCopy[language];
  const amount = new Intl.NumberFormat(locale, {
    style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(entry.amount);
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(date);
  return [copy.title, copy.customer + ': ' + entry.partyName.trim(), copy.amount + ': ' + amount,
    copy.date + ': ' + day, '', copy.thanks].join('\n');
}
