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
  const amount = new Intl.NumberFormat(language + '-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(balance);
  return reminderCopy[language].message(customer, amount);
}
