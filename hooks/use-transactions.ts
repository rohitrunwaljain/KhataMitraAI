'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import type { Transaction, AppSettings } from '@/lib/types';
import {
  getAllTransactions,
  addTransaction,
  deleteTransaction,
  clearAllData,
  getSettings,
  saveSettings,
  generateId,
} from '@/lib/db';
import { calculateDashboardStats, calculatePartyBalance, calculateTotalUdhaar } from '@/lib/calculations';
import { DEFAULT_SETTINGS } from '@/lib/types';
import type { PendingTransaction } from '@/lib/voice/conversation';

export function useTransactions() {
  const [ledger, setLedger] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const txs = await getAllTransactions();
      setLedger(txs);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load transactions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const saveTransaction = useCallback(
    async (pending: PendingTransaction): Promise<string> => {
      const now = new Date();
      const tx: Transaction = {
        id: generateId(),
        type: pending.type,
        amount: pending.amount,
        description: pending.description,
        partyName: pending.partyName,
        paymentMethod: pending.paymentMethod,
        date: now.toISOString(),
        createdAt: now.getTime(),
      };
      await addTransaction(tx);
      await refresh();
      return tx.id;
    },
    [refresh],
  );

  const removeTransaction = useCallback(
    async (id: string) => {
      await deleteTransaction(id);
      await refresh();
    },
    [refresh],
  );

  const clearAll = useCallback(async () => {
    await clearAllData();
    await refresh();
  }, [refresh]);

  const transactions = useMemo(() => ledger.filter(row => !row.udhaarVoid), [ledger]);
  const stats = calculateDashboardStats(transactions);

  return {
    transactions,
    ledger,
    loading,
    error,
    stats,
    saveTransaction,
    removeTransaction,
    clearAll,
    refresh,
  };
}

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const s = await getSettings();
      setSettings(s);
    } catch {
      // use defaults
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const update = useCallback(
    async (partial: Partial<AppSettings>) => {
      const newSettings = { ...settings, ...partial };
      setSettings(newSettings);
      await saveSettings(newSettings);
    },
    [settings],
  );

  return { settings, loading, update, refresh };
}

export function usePartyBalance(transactions: Transaction[]) {
  return useCallback(
    (name: string) => calculatePartyBalance(transactions, name),
    [transactions],
  );
}

export function useTotalUdhaar(transactions: Transaction[]) {
  return calculateTotalUdhaar(transactions);
}
