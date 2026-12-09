import { copy } from '../khata';
import type { Health } from '../business-health';
import type { AppSettings } from '../types';

export type Language = AppSettings['language'];
export const periods = ['today', 'yesterday', 'week', 'lastWeek', 'month', 'lastMonth'] as const;

export function labels(lang: Language) {
  const t = (en: string, hi: string, mr: string) => ({ en, hi, mr })[lang];
  const locale = lang + '-IN';
  const currency = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
  });
  const date = (d: Date) => d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const stamp = (d: Date) =>
    date(d) + ' ' + d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return {
    ...copy[lang],
    t,
    date,
    stamp,
    money: (n: number | null) => (n === null ? '—' : currency.format(n / 100)),
    pct: (n: number | null) =>
      n === null ? '—' : n.toLocaleString(locale, { maximumFractionDigits: 2 }) + '%',
    title: t('Business Health Report', 'कारोबार की रिपोर्ट', 'व्यवसायाचा आढावा'),
    view: t('View Full Report', 'पूरी रिपोर्ट देखें', 'पूर्ण अहवाल पहा'),
    today: t('Today', 'आज', 'आज'),
    yesterday: t('Yesterday', 'कल', 'काल'),
    week: t('This week', 'इस हफ्ते', 'या आठवड्यात'),
    lastWeek: t('Last week', 'पिछले हफ्ते', 'मागील आठवडा'),
    month: t('This month', 'इस महीने', 'या महिन्यात'),
    lastMonth: t('Last month', 'पिछले महीने', 'मागील महिना'),
    loading: t('Reading entries…', 'एंट्री पढ़ रहे हैं…', 'नोंदी वाचत आहोत…'),
    error: t(
      'Could not read the full ledger. Check browser storage and retry.',
      'पूरा खाता नहीं खुला। ब्राउज़र स्टोरेज जाँचकर फिर कोशिश करें।',
      'पूर्ण खाते वाचता आले नाही. ब्राउझर स्टोरेज तपासून पुन्हा प्रयत्न करा.',
    ),
    noHistory: t(
      'No entries through this date. Record a transaction or choose another period.',
      'इस तारीख तक कोई एंट्री नहीं। लेनदेन दर्ज करें या अवधि बदलें।',
      'या तारखेपर्यंत नोंदी नाहीत. व्यवहार नोंदवा किंवा कालावधी बदला.',
    ),
    noPeriod: t(
      'No entries in this period. Check dates and missing entries.',
      'इस अवधि में एंट्री नहीं। तारीख और छूटी एंट्री जाँचें।',
      'या काळात नोंदी नाहीत. तारखा आणि राहिलेल्या नोंदी तपासा.',
    ),
    prior: t('Compared with', 'तुलना', 'तुलना'),
    noPrior: t('No comparison entries', 'तुलना के लिए एंट्री नहीं', 'तुलनेसाठी नोंदी नाहीत'),
    daily: t('Daily average', 'दैनिक औसत', 'दैनिक सरासरी'),
    peak: t('Highest day', 'सबसे अधिक', 'सर्वाधिक दिवस'),
    perSale: t('Average per sale', 'प्रति बिक्री औसत', 'प्रति विक्री सरासरी'),
    salesCount: t('Sale entries', 'बिक्री की एंट्री', 'विक्रीच्या नोंदी'),
    expenseRatio: t('Expenses / sales', 'खर्च / बिक्री', 'खर्च / विक्री'),
    opening: t('Opening outstanding', 'शुरुआती बकाया', 'सुरुवातीची थकबाकी'),
    movement: t('Change in outstanding', 'बकाये में बदलाव', 'थकबाकीतील बदल'),
    named: t('Named customers with balances', 'बकाया वाले नामित ग्राहक', 'थकबाकी असलेले नामांकित ग्राहक'),
    recovery: t(
      'Recovered / (opening + new credit)',
      'वसूली / (शुरुआती बकाया + नया उधार)',
      'वसुली / (सुरुवातीची थकबाकी + नवीन उधारी)',
    ),
    uncertain: t(
      'Check unnamed credit or unmatched repayments. Balances may be incomplete.',
      'बिना नाम के उधार या बेमेल वसूली जाँचें। बकाया अधूरा हो सकता है।',
      'नाव नसलेली उधारी किंवा न जुळलेली वसुली तपासा. थकबाकी अपूर्ण असू शकते.',
    ),
    direction: (n: number) =>
      n > 0 ? t('Up', 'वृद्धि', 'वाढ') : n < 0 ? t('Down', 'कमी', 'घट') : t('Unchanged', 'स्थिर', 'स्थिर'),
  };
}

export function analysis(r: Health, lang: Language) {
  const c = labels(lang);
  const { t, money } = c;
  if (!r.hasHistory) return [c.noHistory];
  const lines = [
    r.count
      ? [c.sale + ' ' + money(r.sale.total), c.expense + ' ' + money(r.expense.total)].join(' · ')
      : c.noPeriod,
  ];
  if (r.count && r.priorCount) {
    for (const key of ['sale', 'expense'] as const) {
      const metric = r[key];
      lines.push(c[key] + ' · ' + c.direction(metric.delta) + ' ' + money(Math.abs(metric.delta)));
    }
  } else if (r.count) lines.push(c.noPrior);
  if (r.opening || r.current.udhaar_given || r.current.udhaar_repaid) {
    lines.push(
      c.udhaar_repaid + ' ' + money(r.current.udhaar_repaid) + ' · ' + c.balance + ' ' + money(r.closing),
    );
  }
  if (r.uncertain) lines.push(c.uncertain);
  else if (r.movement > 0)
    lines.push(
      t('Outstanding rose by ', 'बकाया बढ़ा ', 'थकबाकी वाढली ') +
        money(r.movement) +
        t('. Review the largest balances.', '। बड़े बकाये जाँचें।', '. मोठी शिल्लक तपासा.'),
    );
  if (r.expense.total > r.sale.total || (r.priorCount && r.expense.delta > 0)) {
    lines.push(
      t('Review your highest expense day, ', 'इस दिन के खर्च जाँचें ', 'या दिवसाचे खर्च तपासा ') +
        c.date(r.expense.best!.date),
    );
  } else if (r.sale.best) {
    lines.push(
      t(
        'Review your largest sales day, ',
        'इस दिन की सबसे अधिक बिक्री की एंट्री देखें ',
        'या दिवशी सर्वाधिक विक्री कशामुळे झाली ते पहा ',
      ) + c.date(r.sale.best.date),
    );
  } else if (r.count)
    lines.push(
      t(
        'No sales recorded. Check for missing sales.',
        'बिक्री दर्ज नहीं है। छूटी बिक्री जाँचें।',
        'विक्री नोंदलेली नाही. राहिलेली विक्री तपासा.',
      ),
    );
  return lines;
}
