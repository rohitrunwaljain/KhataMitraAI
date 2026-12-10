import { format } from 'date-fns';
import { categories, type Health } from './business-health';
import { labels } from './i18n/business-health';
import { summarizeKhata } from './khata-summary';
import { TRANSACTION_TYPE_LABELS } from './types';
import type { CustomerUdhaar } from './udhaar-history';
import { createRepaymentReceipt } from './udhaar-receipt';
import type { AppSettings, Transaction } from './types';
import type { PdfDocument } from './pdf-download';

type Language = AppSettings['language'];

export function repaymentPdf(entry: Transaction, language: Language): PdfDocument {
  const receipt = createRepaymentReceipt(entry, language);
  if (!receipt) throw new Error('Invalid repayment');
  const [title, ...lines] = receipt.split('\n');
  return { title, lines, filename: 'khatamitra-receipt-' + format(new Date(entry.date), 'yyyy-MM-dd') };
}

function dateLabel(value: string, language: Language) {
  const c = labels(language);
  const date = new Date(value);
  return Number.isFinite(+date) ? c.date(date) : c.t('Date unavailable', 'तारीख उपलब्ध नहीं', 'दिनांक उपलब्ध नाही');
}

export function customerStatementPdf(customer: CustomerUdhaar, language: Language, now = new Date()): PdfDocument {
  const c = labels(language);
  const { t, money } = c;
  return {
    title: t('Customer Udhaar Statement', 'ग्राहक का उधार विवरण', 'ग्राहकाचे उधारी विवरण'),
    filename: 'khatamitra-udhaar-statement-' + format(now, 'yyyy-MM-dd'),
    lines: [
      t('Customer', 'ग्राहक', 'ग्राहक') + ': ' + customer.name,
      t('Prepared on', 'तैयार किया गया', 'तयार केल्याचा दिनांक') + ': ' + c.date(now),
      '',
      c.udhaar_given + ': ' + money(Math.round(customer.given * 100)),
      c.udhaar_repaid + ': ' + money(Math.round(customer.repaid * 100)),
      t('Recorded outstanding', 'दर्ज बकाया', 'नोंदलेली थकबाकी') + ': ' + money(Math.round(customer.balance * 100)),
      ...(customer.excessRepayment > 0 ? [
        t('Repayments exceed recorded credit by', 'वसूली दर्ज उधार से अधिक', 'वसुली नोंदलेल्या उधारीपेक्षा जास्त') +
          ' ' + money(Math.round(customer.excessRepayment * 100)),
      ] : []),
      '',
      ...customer.entries.filter(row => !row.udhaarVoid).map(entry => [
        dateLabel(entry.date, language),
        entry.type === 'udhaar_given' ? c.udhaar_given : c.udhaar_repaid,
        money(Math.round(entry.amount * 100)),
      ].join(' · ')),
    ],
  };
}

type LedgerFilters = { fromDate?: string | null; toDate?: string | null; type?: string | null; search?: string };

export function bahiKhataPdf(transactions: Transaction[], filters: LedgerFilters, now = new Date()): PdfDocument {
  const c = labels('en');
  const summary = summarizeKhata(transactions);
  const typeLabel = (type: string) => TRANSACTION_TYPE_LABELS[type as Transaction['type']]?.en ?? type;
  return {
    title: 'Bahi Khata · Filtered Report',
    filename: 'khatamitra-bahi-khata-' + format(now, 'yyyy-MM-dd'),
    lines: [
      'Dates: ' + (filters.fromDate || 'Any start') + ' to ' + (filters.toDate || 'Any end'),
      'Type: ' + (filters.type ? typeLabel(filters.type) : 'All types'),
      ...(filters.search?.trim() ? ['Search: ' + filters.search.trim()] : []),
      'Matching transactions: ' + summary.count,
      ...summary.totals.map(row => row.label + ': ' + c.money(row.paise)),
      '',
      ...transactions.filter(row => !row.udhaarVoid).flatMap(entry => [
        [dateLabel(entry.date, 'en'), typeLabel(entry.type), c.money(Math.round(entry.amount * 100)), entry.partyName].filter(Boolean).join(' · '),
        ...(entry.description ? [entry.description] : []),
      ]),
    ],
  };
}

export function businessHealthPdf(report: Health, language: Language): PdfDocument {
  const c = labels(language);
  const { stamp, date, money, pct, t } = c;
  const { dates } = report;
  return {
    title: c.title + ' · ' + c[report.period],
    filename: 'khatamitra-business-health-' + format(dates.start, 'yyyy-MM-dd') + '-' + report.period,
    lines: [
      stamp(dates.start) + ' – ' + stamp(dates.end),
      c.prior + ': ' + stamp(dates.previousStart) + ' – ' + stamp(dates.previousEnd),
      ...(dates.shortMonth ? [t('Comparison uses the full shorter previous month.', 'तुलना पूरे पिछले छोटे महीने से है।', 'तुलना संपूर्ण लहान मागील महिन्याशी आहे.')] : []),
      '',
      ...categories.map(key => c[key] + ': ' + money(report.current[key])),
      c.count + ': ' + report.count,
      '',
      ...(['sale', 'expense'] as const).flatMap(key => {
        const m = report[key];
        return [
          c[key] + ' · ' + c.daily + ': ' + money(m.daily),
          c[key] + ' · ' + c.peak + ': ' + (m.best ? date(m.best.date) + ' · ' + money(m.best[key]) : '—'),
          c[key] + ' · ' + (!report.count ? c.noPeriod : !report.priorCount ? c.noPrior : c.direction(m.delta) + ' · ' + pct(m.growth) + ' · ' + c.prior + ' ' + money(m.previous)),
        ];
      }),
      c.salesCount + ': ' + report.salesCount,
      c.perSale + ': ' + money(report.averageSale),
      c.expenseRatio + ': ' + pct(report.expenseRatio),
      '',
      c.udhaar,
      c.opening + ': ' + money(report.opening),
      c.balance + ': ' + money(report.closing),
      c.movement + ': ' + c.direction(report.movement) + ' · ' + money(Math.abs(report.movement)),
      c.named + ': ' + report.customers.length,
      c.recovery + ': ' + pct(report.recovery),
      ...(report.uncertain ? [c.uncertain] : []),
      ...(report.customers.length ? [c.top, ...report.customers.slice(0, 5).map(x => x.name + ' · ' + money(x.amount))] : []),
      '',
      t('Daily trend', 'दैनिक रुझान', 'दैनिक कल') + ' · ' + c.sale + ' / ' + c.expense,
      ...report.days.map(day => date(day.date) + ' · ' + money(day.sale) + ' / ' + money(day.expense)),
    ],
  };
}
