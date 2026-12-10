'use client';

import { useEffect, useMemo, useState } from 'react';
import { decodeGoals, goalPeriods, goalsKey, goalStart, salesGoal, type GoalPeriod, type Goals } from '@/lib/goals';
import { reportStorageAvailable } from '@/lib/db';
import type { Transaction } from '@/lib/types';

export function useGoals(transactions: Transaction[], loading: boolean, ledgerError: string | null, refresh: () => Promise<void>) {
  const [goals, setGoals] = useState<Goals>({});
  const [ready, setReady] = useState(false);
  const [goalError, setGoalError] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    function sync() {
      try {
        setGoals(decodeGoals(localStorage.getItem(goalsKey)));
        setGoalError(false);
      } catch {
        setGoalError(true);
      } finally {
        setReady(true);
      }
    }
    function onStorage(event: StorageEvent) {
      if (event.key === goalsKey || event.key === null) sync();
    }
    function focus() { sync(); setTick(Date.now()); void refresh(); }
    sync();
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', focus);
    const timer = window.setInterval(() => setTick(Date.now()), 30_000);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', focus);
    };
  }, [refresh]);

  const status = !ready || loading ? 'loading' : ledgerError || !reportStorageAvailable() || goalError ? 'error' : 'ready';
  const { now, progress } = useMemo(() => {
    const now = new Date(Math.max(tick, Date.now()));
    return { now, progress: {
      week: status === 'ready' ? salesGoal(goals, transactions, 'week', now) : null,
      month: status === 'ready' ? salesGoal(goals, transactions, 'month', now) : null,
    } };
  }, [goals, transactions, tick, status]);

  function save(period: GoalPeriod, paise: number, start: string) {
    const currentTime = new Date();
    if (start !== goalStart(period, currentTime)) {
      setTick(+currentTime);
      return 'rollover' as const;
    }
    try {
      const next = decodeGoals(localStorage.getItem(goalsKey));
      next[period] = { start, paise };
      localStorage.setItem(goalsKey, JSON.stringify(next));
      setGoals(next);
      return 'saved' as const;
    } catch {
      return 'failed' as const;
    }
  }
  return { status, progress, save, now, goalPeriods };
}
