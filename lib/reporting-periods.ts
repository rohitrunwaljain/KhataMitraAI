import { startOfDay, startOfMonth, startOfWeek, subDays, subMonths, subWeeks } from 'date-fns';
import type { KhataQuery } from './parser/khata';

export type Period = KhataQuery['period'];
export function range(period: Period, now: Date): [Date, Date] {
  const day = startOfDay(now);
  const week = startOfWeek(day, { weekStartsOn: 1 });
  const month = startOfMonth(day);
  switch (period) {
    case 'yesterday':
      return [subDays(day, 1), new Date(+day - 1)];
    case 'lastWeek':
      return [subWeeks(week, 1), new Date(+week - 1)];
    case 'lastMonth':
      return [subMonths(month, 1), new Date(+month - 1)];
    case 'week':
      return [week, now];
    case 'month':
      return [month, now];
    default:
      return [day, now];
  }
}

// Current windows compare through the same local clock time. Completed
// windows compare with the entire preceding calendar day, week or month.
export function reportingPeriods(period: Period, now: Date) {
  const [start, end] = range(period, now);
  const previousStart =
    period === 'month' || period === 'lastMonth'
      ? subMonths(start, 1)
      : period === 'week' || period === 'lastWeek'
        ? subWeeks(start, 1)
        : subDays(start, 1);
  const previousEnd = new Date(+start - 1);
  const shortMonth = period === 'month' && end.getDate() > previousEnd.getDate();
  const comparisonEnd =
    period === 'today'
      ? subDays(end, 1)
      : period === 'week'
        ? subWeeks(end, 1)
        : period === 'month' && !shortMonth
          ? subMonths(end, 1)
          : previousEnd;
  return { start, end, previousStart, previousEnd: comparisonEnd, shortMonth };
}
