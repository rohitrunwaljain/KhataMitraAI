import type { CollectionCustomer, CollectionPeriod } from './udhaar-collections';
import type { AppSettings } from './types';

export type ReminderLanguage = AppSettings['language'];

export const reminderCopy = {
  en: {
    review: 'Review Reminder',
    preview: 'Reminder draft',
    copy: 'Copy Reminder',
    close: 'Close',
    copied: 'Reminder copied.',
    manual: 'The message is selected. Use your device’s Copy command.',
    message: (name: string, amount: string) =>
      `Hi ${name}, our khata shows ${amount} outstanding. Please let me know if you’ve already paid. Thank you.`,
  },
  hi: {
    review: 'याद दिलाने वाला संदेश देखें',
    preview: 'संदेश का मसौदा',
    copy: 'संदेश कॉपी करें',
    close: 'बंद करें',
    copied: 'संदेश कॉपी हो गया।',
    manual: 'संदेश चुन लिया गया है। अपने डिवाइस का कॉपी विकल्प इस्तेमाल करें।',
    message: (name: string, amount: string) =>
      `Namaste, ${name}! Hamare khate mein ${amount} udhaar baaki dikh raha hai. Apna baaki bhugtan karke sahyog kariye. Agar aapne bhugtan kar diya hai, to bata dijiye. Dhanyawad. Jai Hind!`,
  },
  mr: {
    review: 'आठवण संदेश पहा',
    preview: 'संदेशाचा मसुदा',
    copy: 'संदेश कॉपी करा',
    close: 'बंद करा',
    copied: 'संदेश कॉपी झाला.',
    manual: 'संदेश निवडला आहे. तुमच्या उपकरणावरील कॉपी पर्याय वापरा.',
    message: (name: string, amount: string) =>
      `नमस्कार ${name}, आमच्या खात्यानुसार ${amount} बाकी आहे. तुम्ही पैसे भरले असतील तर कृपया कळवा. धन्यवाद.`,
  },
};

export function createUdhaarReminder(name: string, balance: number, language: ReminderLanguage) {
  const customer = name.trim();
  if (!customer || !Number.isFinite(balance) || balance < 0.005) return null;
  return reminderCopy[language].message(customer, formatReminderAmount(balance, language));
}

function formatReminderAmount(balance: number, language: ReminderLanguage) {
  return new Intl.NumberFormat(language + '-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(balance);
}

export const dueReminderCopy = {
  en: {
    review: 'Review Due-Date Reminder',
    status: { overdue: 'Past due', today: 'Due today', upcoming: 'Upcoming' },
    intro: (name: string, status: string, total: string) => `Hi ${name}, here’s your Udhaar payment reminder. ${status}: ${total} outstanding.`,
    outro: 'If you’ve already paid, please let us know. Thank you.',
  },
  hi: {
    review: 'देय तारीख का संदेश देखें',
    status: { overdue: 'भुगतान की तारीख बीत गई', today: 'आज भुगतान देय है', upcoming: 'आने वाले भुगतान' },
    intro: (name: string, status: string, total: string) => `नमस्ते ${name}! यह आपके उधार भुगतान की याद दिलाने के लिए है। ${status}: ${total} बाकी है।`,
    outro: 'अगर आपने भुगतान कर दिया है, तो कृपया बता दें। धन्यवाद। जय हिंद!',
  },
  mr: {
    review: 'देय तारखेचा संदेश पहा',
    status: { overdue: 'परतफेडीची तारीख उलटली', today: 'आज परतफेड देय आहे', upcoming: 'येणारी देयके' },
    intro: (name: string, status: string, total: string) => `नमस्कार ${name}! ही तुमच्या उधारीच्या परतफेडीची आठवण आहे. ${status}: ${total} बाकी आहे.`,
    outro: 'तुम्ही पैसे भरले असतील तर कृपया कळवा. धन्यवाद.',
  },
};

export function createDueDateReminder(customer: CollectionCustomer, period: CollectionPeriod, language: ReminderLanguage) {
  const copy = dueReminderCopy[language];
  const dates = new Intl.DateTimeFormat(language + '-IN', { dateStyle: 'long', timeZone: 'UTC' });
  const money = (paise: number) => formatReminderAmount(paise / 100, language);
  const lines = [...customer.amountsByDate].sort(([a], [b]) => a.localeCompare(b))
    .map(([date, paise]) => `${dates.format(new Date(date))} · ${money(paise)}`);
  return [
    copy.intro(customer.name, copy.status[period], money(customer.amountPaise)),
    lines.join('\n'),
    copy.outro,
  ].join('\n\n');
}
