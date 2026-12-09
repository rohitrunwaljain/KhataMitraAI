import { startOfDay, startOfMonth, startOfWeek, subDays, subMonths, subWeeks } from 'date-fns';
import { calculateTotalUdhaar, getUdhaarBalances, normalizeParty } from './calculations';
import type { KhataQuery } from './parser/khata';
import type { AppSettings, Transaction } from './types';

type Language = AppSettings['language'];
export const copy = {
  en: {
    suggestions: ['Today’s sales', 'Expenses this week', 'Monthly summary', 'Who owes me the most?'],
    unknown: 'Try one of the suggested questions.', ask: 'Ask', hint: 'Ask about your business', empty: 'No matching entries',
    sale: 'Sales', expense: 'Expenses', summary: 'Business summary', udhaar: 'Udhaar',
    purchase: 'Purchases', receipt: 'Receipts', supplier_payment: 'Supplier payments',
    udhaar_given: 'Credit given', udhaar_repaid: 'Repaid', balance: 'Outstanding at end',
    average: 'Average', highest: 'Largest', count: 'Entries', top: 'Top outstanding balances',
  },
  hi: {
    suggestions: ['आज की बिक्री', 'इस हफ्ते का खर्च', 'इस महीने का हिसाब', 'सबसे ज़्यादा उधार किस पर है?'],
    unknown: 'सुझाए गए सवालों में से एक पूछें।', ask: 'पूछें', hint: 'कारोबार के बारे में पूछें', empty: 'कोई मिलती हुई एंट्री नहीं',
    sale: 'बिक्री', expense: 'खर्च', summary: 'कारोबार का सारांश', udhaar: 'उधार',
    purchase: 'खरीद', receipt: 'प्राप्त राशि', supplier_payment: 'सप्लायर भुगतान',
    udhaar_given: 'दिया उधार', udhaar_repaid: 'वापस मिला', balance: 'अंत में बाकी',
    average: 'औसत', highest: 'सबसे बड़ी रकम', count: 'एंट्री', top: 'सबसे ज़्यादा बकाया',
  },
  mr: {
    suggestions: ['आजची विक्री', 'या आठवड्याचा खर्च', 'या महिन्याचा हिशोब', 'सर्वाधिक उधारी कोणाकडे आहे?'],
    unknown: 'सुचवलेल्या प्रश्नांपैकी एक विचारा.', ask: 'विचारा', hint: 'व्यवसायाबद्दल विचारा', empty: 'जुळणाऱ्या नोंदी नाहीत',
    sale: 'विक्री', expense: 'खर्च', summary: 'व्यवसायाचा सारांश', udhaar: 'उधारी',
    purchase: 'खरेदी', receipt: 'जमा रक्कम', supplier_payment: 'पुरवठादाराला दिले',
    udhaar_given: 'दिलेली उधारी', udhaar_repaid: 'परत मिळाले', balance: 'शेवटी बाकी',
    average: 'सरासरी', highest: 'सर्वाधिक रक्कम', count: 'नोंदी', top: 'सर्वाधिक थकबाकी',
  },
};

function range(period: KhataQuery['period'], now: Date) {
  const day = startOfDay(now);
  const week = startOfWeek(day, { weekStartsOn: 1 });
  const month = startOfMonth(day);
  switch (period) {
    case 'yesterday': return [subDays(day, 1), new Date(+day - 1)];
    case 'lastWeek': return [subWeeks(week, 1), new Date(+week - 1)];
    case 'lastMonth': return [subMonths(month, 1), new Date(+month - 1)];
    case 'week': return [week, now];
    case 'month': return [month, now];
    default: return [day, now];
  }
}

export function answerKhata(transactions: Transaction[], query: KhataQuery, lang: Language, now = new Date()) {
  const c = copy[lang];
  const { topic, party } = query;
  const [start, end] = range(query.period, now);
  const date = (d: Date) => d.toLocaleDateString(lang + '-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const dates = date(start) === date(end) ? date(end) : date(start) + ' – ' + date(end);
  const money = new Intl.NumberFormat(lang + '-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 });
  const history = transactions.filter(tx => new Date(tx.date) <= end &&
    (!party || normalizeParty(tx.partyName) === party));
  const entries = history.filter(tx => new Date(tx.date) >= start &&
    (topic === 'summary' || (topic === 'udhaar' ? tx.type.startsWith('udhaar_') : tx.type === topic)));
  const rows: [string, string][] = [];
  const top: [string, string][] = [];
  function add(label: string, amount: number) {
    rows.push([label, money.format(amount)]);
  }
  const total = (type: Transaction['type']) => entries.reduce((sum, tx) =>
    sum + (tx.type === type ? Math.round(tx.amount * 100) : 0), 0) / 100;
  if (topic === 'sale' || topic === 'expense') {
    add(c[topic], total(topic));
    if (entries.length) {
      add(c.average, total(topic) / entries.length);
      add(c.highest, entries.reduce((max, tx) => Math.max(max, tx.amount), 0));
    }
  } else {
    if (topic === 'summary') {
      for (const type of ['sale', 'expense', 'purchase', 'receipt', 'supplier_payment'] as const) add(c[type], total(type));
    }
    add(c.udhaar_given, total('udhaar_given'));
    add(c.udhaar_repaid, total('udhaar_repaid'));
    add(c.balance, calculateTotalUdhaar(history));
    if (topic === 'udhaar' && !party) {
      for (const [name, balance] of Array.from(getUdhaarBalances(history))
        .filter(([name, balance]) => name && balance >= 0.005)
        .sort((a, b) => b[1] - a[1]).slice(0, 3)) {
        top.push([name, money.format(balance)]);
      }
    }
  }
  rows.push([c.count, String(entries.length)]);
  const title = party ? c[topic] + ' · ' + party : c[topic];
  const text = [title, dates, ...rows.concat(top).map(row => row.join(' '))].join('. ');
  return { title, dates, rows, top, count: entries.length, text, speech: text };
}
