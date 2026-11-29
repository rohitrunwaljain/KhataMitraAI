import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addTransaction, getAllTransactions, getSettings, saveSettings } from '../lib/db';
import { DEFAULT_SETTINGS, type Transaction } from '../lib/types';

const entry: Transaction = {
  id: 'test-sale', amount: 2500, type: 'sale', description: '',
  date: new Date().toISOString(), createdAt: 0,
};

test('IndexedDB request success does not announce a save before commit', async () => {
  const request = { result: entry.id };
  const transaction = {
    oncomplete: () => {},
    onabort: () => {},
    error: new Error('disk full'),
    objectStore: () => ({ add: () => request }),
  };
  const open = {
    onerror: () => {},
    onsuccess: () => {},
    result: { transaction: () => transaction },
  };
  Object.defineProperty(globalThis, 'indexedDB', {
    configurable: true,
    value: { open: () => { queueMicrotask(() => open.onsuccess()); return open; } },
  });
  const saving = addTransaction(entry);
  try {
    await new Promise<void>((resolve) => setImmediate(resolve));
    transaction.onabort();
    await assert.rejects(saving, /disk full/);
    const retry = addTransaction(entry);
    await new Promise<void>((resolve) => setImmediate(resolve));
    transaction.oncomplete();
    await retry;
  } finally {
    Reflect.deleteProperty(globalThis, 'indexedDB');
  }
});

test('fallback persists rows and settings, deduplicates repeated IDs, and reports write failure', async () => {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    },
  });
  try {
    await addTransaction(entry);
    await addTransaction(entry);
    assert.deepEqual(await getAllTransactions(), [entry]);
    await saveSettings({ ...DEFAULT_SETTINGS, shopName: 'Test Dukaan' });
    assert.equal((await getSettings()).shopName, 'Test Dukaan');
    Object.defineProperty(globalThis.localStorage, 'setItem', {
      value() { throw new Error('quota exhausted'); },
    });
    await assert.rejects(addTransaction({ ...entry, id: 'another-sale' }), /quota exhausted/);
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
