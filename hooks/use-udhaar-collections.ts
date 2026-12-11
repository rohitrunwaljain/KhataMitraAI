'use client';

import { useEffect, useMemo, useState } from 'react';
import { localUdhaarDay, outstandingCreditByEntry } from '@/lib/udhaar-due-dates';
import type { CustomerUdhaar } from '@/lib/udhaar-history';
import { readReminderHistory, reminderHistoryKey, type ReminderRecord } from '@/lib/udhaar-reminder-history';

export function useCollectionsSnapshot(customers: readonly CustomerUdhaar[]) {
  const [tick, setTick] = useState(Date.now);
  useEffect(() => {
    const update = () => setTick(Date.now());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);
  return useMemo(() => {
    const now = new Date(Math.max(tick, Date.now()));
    const outstanding = new Map<string, number>();
    for (const customer of customers) {
      for (const [id, amount] of outstandingCreditByEntry(customer.entries, now)) outstanding.set(id, amount);
    }
    return { outstanding, today: localUdhaarDay(now) };
  }, [customers, tick]);
}

export function useReminderHistory() {
  const [reminders, setReminders] = useState<ReminderRecord[] | null>();
  useEffect(() => {
    function load() {
      try {
        setReminders(readReminderHistory(localStorage));
      } catch {
        setReminders(null);
      }
    }
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key === reminderHistoryKey) load();
    }
    load();
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', load);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', load);
    };
  }, []);
  const history = useMemo(() => {
    const byCustomer = new Map<string, ReminderRecord[]>();
    for (const reminder of reminders ?? []) {
      const customer = byCustomer.get(reminder.customerKey) ?? [];
      customer.push(reminder);
      byCustomer.set(reminder.customerKey, customer);
    }
    return byCustomer;
  }, [reminders]);
  return { history, setReminders, unavailable: reminders === null, loading: reminders === undefined };
}
