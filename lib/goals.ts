import { format } from 'date-fns';
import { businessHealth } from './business-health';
import { range } from './reporting-periods';
import type { Transaction } from './types';

export const goalPeriods = ['week', 'month'] as const;
export type GoalPeriod = typeof goalPeriods[number];
export const goalsKey = 'khatamitra_sales_goals_v1';
export type Goals = Partial<Record<GoalPeriod, { start: string; paise: number }>>;

export function parseTarget(text: string) {
  const match = /^([0-9]{1,9})(?:\.([0-9]{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return paise > 0 ? paise : null;
}

export function decodeGoals(raw: string | null): Goals {
  if (raw === null) return {};
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid sales goals');
  const goals: Goals = {};
  for (const period of goalPeriods) {
    const goal = (value as Goals)[period];
    if (goal === undefined) continue;
    if (!goal || !/^\d{4}-\d{2}-\d{2}$/.test(goal.start) ||
        !Number.isSafeInteger(goal.paise) || goal.paise <= 0 || goal.paise > 99_999_999_999)
      throw new Error('Invalid sales goal');
    goals[period] = { start: goal.start, paise: goal.paise };
  }
  return goals;
}

export function goalStart(period: GoalPeriod, now: Date) {
  return format(range(period, now)[0], 'yyyy-MM-dd');
}

export function salesGoal(goals: Goals, transactions: Transaction[], period: GoalPeriod, now: Date) {
  const goal = goals[period];
  if (!goal || goal.start !== goalStart(period, now)) return null;
  const sales = businessHealth(transactions, period, now).sale.total;
  return {
    sales, target: goal.paise, percent: sales * 100 / goal.paise,
    remaining: Math.max(0, goal.paise - sales), above: Math.max(0, sales - goal.paise),
  };
}
export type GoalProgress = NonNullable<ReturnType<typeof salesGoal>>;
