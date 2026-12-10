import { differenceInCalendarDays, eachDayOfInterval } from 'date-fns';
import { normalizeParty, toPaise } from './calculations';
import { reportingPeriods, type Period } from './reporting-periods';
import type { Transaction } from './types';

export const categories = [
  'sale',
  'expense',
  'purchase',
  'receipt',
  'supplier_payment',
  'udhaar_given',
  'udhaar_repaid',
] as const;
export const ratio = (part: number, base: number) => (base > 0 ? (part * 100) / base : null);

function totals() {
  return {
    sale: 0,
    expense: 0,
    purchase: 0,
    receipt: 0,
    supplier_payment: 0,
    udhaar_given: 0,
    udhaar_repaid: 0,
  };
}

// All monetary results stay in paise until display. Retain signed balances per
// party, so an excess payment cannot reduce another customer's outstanding.
export function businessHealth(transactions: Transaction[], period: Period, now = new Date()) {
  const dates = reportingPeriods(period, now);
  const { start, end, previousStart, previousEnd } = dates;
  const days = eachDayOfInterval({ start, end }).map((date) => ({ date, sale: 0, expense: 0 }));
  const current = totals(),
    previous = totals();
  const balances = new Map<string, number>();
  const names = new Map<string, string>();
  let count = 0,
    priorCount = 0,
    salesCount = 0,
    opening = 0;
  let uncertain = false;
  const history = transactions
    .filter((t) => !t.udhaarVoid && new Date(t.date) <= end)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || a.createdAt - b.createdAt);
  for (const tx of history) {
    const date = new Date(tx.date);
    const amount = toPaise(tx.amount);
    const type = tx.type;
    if (date >= start) {
      count++;
      current[type] += amount;
      if (type === 'sale') salesCount++;
      if (type === 'sale' || type === 'expense') days[differenceInCalendarDays(date, start)][type] += amount;
    } else if (date >= previousStart && date <= previousEnd) {
      priorCount++;
      previous[type] += amount;
    }
    if (type !== 'udhaar_given' && type !== 'udhaar_repaid') continue;
    const key = normalizeParty(tx.partyName);
    if (key) names.set(key, tx.partyName!.trim());
    const before = balances.get(key) ?? 0;
    const after = before + (type === 'udhaar_given' ? amount : -amount);
    if (!key || after < 0) uncertain = true;
    balances.set(key, after);
    if (date < start) opening += Math.max(0, after) - Math.max(0, before);
  }
  const positive = Array.from(balances).filter(([, value]) => value > 0);
  const closing = positive.reduce((sum, [, value]) => sum + value, 0);
  const customers = positive
    .filter(([key]) => key)
    .sort((a, b) => b[1] - a[1])
    .map(([key, amount]) => ({ name: names.get(key)!, amount }));
  function performance(type: 'sale' | 'expense') {
    const total = current[type];
    const best = days.reduce((a, b) => (b[type] > a[type] ? b : a));
    const delta = total - previous[type];
    return {
      total,
      previous: previous[type],
      delta,
      growth: priorCount && count ? ratio(delta, previous[type]) : null,
      daily: total / days.length,
      best: best[type] ? best : null,
    };
  }
  return {
    period,
    dates,
    days,
    current,
    count,
    priorCount,
    hasHistory: history.length > 0,
    sale: performance('sale'),
    expense: performance('expense'),
    salesCount,
    averageSale: salesCount ? current.sale / salesCount : null,
    expenseRatio: ratio(current.expense, current.sale),
    opening,
    closing,
    movement: closing - opening,
    customers,
    uncertain,
    recovery: uncertain ? null : ratio(current.udhaar_repaid, opening + current.udhaar_given),
  };
}

export type Health = ReturnType<typeof businessHealth>;
