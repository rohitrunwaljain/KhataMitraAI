import { reminderHistoryKey } from './udhaar-reminder-history';
import { isUdhaarDueDate } from './udhaar-due-dates';
import { applyUdhaarVoid, previewUdhaarVoid, sameUdhaarVoid, type UdhaarVoidReview } from "./udhaar-void";
import { applyAmountCorrection, previewAmountCorrection, sameAmountCorrection, type AmountCorrection } from './udhaar-amount-correction';
import { applyNameCorrection, previewNameCorrection, sameCorrection, type NameCorrection } from './udhaar-name-correction';
import { planLedgerRestore, sameTransaction, sameRestorePlan, type LedgerRestorePlan } from "./ledger-restore";
import type { Transaction, Party, AppSettings } from './types';
import { DEFAULT_SETTINGS } from './types';

const DB_NAME = 'khatamitra-db';
const DB_VERSION = 1;
const TX_STORE = 'transactions';
const PARTY_STORE = 'parties';
const SETTINGS_STORE = 'settings';
const SETTINGS_KEY = 'app';

// localStorage fallback keys (used when IndexedDB is unavailable or fails)
const LS_TX_KEY = 'khatamitra_transactions';
const LS_PARTY_KEY = 'khatamitra_parties';
const LS_SETTINGS_KEY = 'khatamitra_settings';

let dbInstance: IDBDatabase | null = null;
let dbFailed = false;

/**
 * Check if IndexedDB is available. In some sandboxed iframe environments
 * (like Bolt preview), IndexedDB may throw or be blocked.
 */
function isIndexedDBAvailable(): boolean {
  if (dbFailed) return false;
  try {
    return typeof indexedDB !== 'undefined';
  } catch {
    dbFailed = true;
    return false;
  }
}

function openDB(): Promise<IDBDatabase> {
  if (dbInstance) return Promise.resolve(dbInstance);
  return new Promise((resolve, reject) => {
    if (!isIndexedDBAvailable()) {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onerror = () => {
        dbFailed = true;
        reject(request.error);
      };
      request.onsuccess = () => {
        dbInstance = request.result;
        resolve(dbInstance);
      };
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(TX_STORE)) {
          const txStore = db.createObjectStore(TX_STORE, { keyPath: 'id' });
          txStore.createIndex('date', 'date', { unique: false });
          txStore.createIndex('type', 'type', { unique: false });
          txStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(PARTY_STORE)) {
          const partyStore = db.createObjectStore(PARTY_STORE, { keyPath: 'id' });
          partyStore.createIndex('name', 'name', { unique: false });
        }
        if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
          db.createObjectStore(SETTINGS_STORE, { keyPath: 'key' });
        }
      };
    } catch {
      dbFailed = true;
      reject(new Error('IndexedDB open failed'));
    }
  });
}

function tx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        try {
          const transaction = db.transaction(storeName, mode);
          const store = transaction.objectStore(storeName);
          const request = fn(store);
          transaction.oncomplete = () => resolve(request.result);
          transaction.onabort = () => reject(transaction.error ?? request.error ?? new Error('Storage transaction aborted'));
          transaction.onerror = () => reject(transaction.error ?? request.error);
        } catch (err) {
          reject(err);
        }
      }),
  );
}

// ─── localStorage fallback helpers ───

function lsGet<T>(key: string): T[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T[] : [];
  } catch {
    return [];
  }
}

function lsSet<T>(key: string, data: T[]): void {
  localStorage.setItem(key, JSON.stringify(data));
}

function lsGetObject<T>(key: string): T | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : null;
  } catch {
    return null;
  }
}

function lsSetObject<T>(key: string, data: T): void {
  localStorage.setItem(key, JSON.stringify(data));
}

// Fall back after an IndexedDB open failure. A failure after opening is
// surfaced to the caller so a failed write cannot switch the active ledger.
async function withStorage<T>(primary: () => Promise<T>, fallback: () => T): Promise<T> {
  if (!isIndexedDBAvailable()) return fallback();
  try {
    return await primary();
  } catch (error) {
    if (!dbFailed) throw error;
    return fallback();
  }
}

function mergeRecords<T extends { id: string }>(legacy: T[], primary: T[]): T[] {
  return [...new Map([...legacy, ...primary].map((record) => [record.id, record])).values()];
}

function updateFallback<T extends { id: string }>(key: string, record: T): void {
  lsSet(key, mergeRecords(lsGet<T>(key), [record]));
}

function removeFallback<T extends { id: string }>(key: string, id?: string): void {
  const records = lsGet<T>(key);
  const remaining = id ? records.filter((record) => record.id !== id) : [];
  if (remaining.length !== records.length) lsSet(key, remaining);
}

export async function getAllTransactions(): Promise<Transaction[]> {
  const primary = await withStorage(() => tx<Transaction[]>(TX_STORE, 'readonly', (s) => s.getAll()), () => []);
  return mergeRecords(lsGet<Transaction>(LS_TX_KEY), primary).sort((a, b) => b.createdAt - a.createdAt);
}

export async function addTransaction(transaction: Transaction): Promise<void> {
  if (!Number.isFinite(transaction.amount) || transaction.amount <= 0) throw new Error('Invalid amount');
  await withStorage<unknown>(
    () => tx(TX_STORE, 'readwrite', (s) => s.add(transaction)),
    () => updateFallback(LS_TX_KEY, transaction),
  );
}

export async function deleteTransaction(id: string): Promise<void> {
  await withStorage(() => tx(TX_STORE, 'readwrite', (s) => s.delete(id)), () => undefined);
  removeFallback<Transaction>(LS_TX_KEY, id);
}

export async function clearAllTransactions(): Promise<void> {
  await withStorage(() => tx(TX_STORE, 'readwrite', (s) => s.clear()), () => undefined);
  removeFallback<Transaction>(LS_TX_KEY);
}

export async function getAllParties(): Promise<Party[]> {
  const primary = await withStorage(() => tx<Party[]>(PARTY_STORE, 'readonly', (s) => s.getAll()), () => []);
  return mergeRecords(lsGet<Party>(LS_PARTY_KEY), primary);
}

export async function upsertParty(party: Party): Promise<void> {
  await withStorage<unknown>(
    () => tx(PARTY_STORE, 'readwrite', (s) => s.put(party)),
    () => updateFallback(LS_PARTY_KEY, party),
  );
}

export async function clearAllParties(): Promise<void> {
  await withStorage(() => tx(PARTY_STORE, 'readwrite', (s) => s.clear()), () => undefined);
  removeFallback<Party>(LS_PARTY_KEY);
}

export async function getSettings(): Promise<AppSettings> {
  const result = await withStorage(
    () => tx<{ key: string; value: AppSettings } | undefined>(SETTINGS_STORE, 'readonly', (s) => s.get(SETTINGS_KEY)),
    () => undefined,
  );
  return { ...DEFAULT_SETTINGS, ...(result?.value ?? lsGetObject<AppSettings>(LS_SETTINGS_KEY)) };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await withStorage<unknown>(
    () => tx(SETTINGS_STORE, 'readwrite', (s) => s.put({ key: SETTINGS_KEY, value: settings })),
    () => lsSetObject(LS_SETTINGS_KEY, settings),
  );
}

export async function clearAllData(): Promise<void> {
  await clearAllTransactions();
  await clearAllParties();
  if (typeof localStorage !== 'undefined') localStorage.removeItem(reminderHistoryKey);
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

// A fallback read may appear empty after an open failure. Financial reports
// require both sources of the merged ledger to be readable.
export function reportStorageAvailable() {
  try {
    if (!isIndexedDBAvailable()) return false;
    const legacy = localStorage.getItem(LS_TX_KEY);
    return legacy === null || Array.isArray(JSON.parse(legacy));
  } catch {
    return false;
  }
}

function readLegacyLedger(): Transaction[] {
  const raw = localStorage.getItem(LS_TX_KEY);
  const value: unknown = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(value) || value.some(row => !row || typeof row.id !== 'string')) {
    throw new Error('Could not read the full ledger');
  }
  return value as Transaction[];
}

export async function previewLedgerRestore(incoming: readonly Transaction[]): Promise<LedgerRestorePlan> {
  const primary = await tx<Transaction[]>(TX_STORE, 'readonly', store => store.getAll());
  return planLedgerRestore(incoming, mergeRecords(readLegacyLedger(), primary));
}

export async function restoreLedgerBackup(incoming: readonly Transaction[], approved: LedgerRestorePlan) {
  const db = await openDB();
  return new Promise<{ status: 'saved' | 'changed'; plan: LedgerRestorePlan }>((resolve, reject) => {
    const transaction = db.transaction(TX_STORE, 'readwrite');
    const store = transaction.objectStore(TX_STORE);
    const request = store.getAll();
    let result: { status: 'saved' | 'changed'; plan: LedgerRestorePlan };
    let failure: unknown;
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Restore aborted'));
    request.onsuccess = () => {
      try {
        const plan = planLedgerRestore(incoming, mergeRecords(readLegacyLedger(), request.result));
        if (!sameRestorePlan(plan, approved)) {
          result = { status: 'changed', plan };
          return;
        }
        result = { status: 'saved', plan };
        // add() cannot replace any existing row. The whole batch rolls back on error.
        for (const row of plan.additions) store.add(row);
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
  });
}


async function commitUdhaarCorrection(update: (ledger: Transaction[]) => Transaction | null): Promise<boolean> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(TX_STORE, 'readwrite');
    const store = transaction.objectStore(TX_STORE);
    const request = store.getAll();
    let saved = false;
    let failure: unknown;
    transaction.oncomplete = () => resolve(saved);
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Correction aborted'));
    request.onsuccess = () => {
      try {
        const ledger = mergeRecords(readLegacyLedger(), request.result);
        const corrected = update(ledger);
        if (!corrected) return;
        // The IndexedDB row takes precedence over a legacy copy of the same ID.
        store.put(corrected);
        saved = true;
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
  });
}

export function saveCustomerNameCorrection(approved: NameCorrection) {
  return commitUdhaarCorrection(ledger => {
    const latest = previewNameCorrection(ledger, approved.original.id, approved.name);
    return latest && sameCorrection(latest, approved) ? applyNameCorrection(latest, new Date()) : null;
  });
}

export function saveUdhaarAmountCorrection(approved: AmountCorrection) {
  return commitUdhaarCorrection(ledger => {
    const latest = previewAmountCorrection(ledger, approved.original.id, String(approved.amount));
    return latest && sameAmountCorrection(latest, approved) ? applyAmountCorrection(latest, new Date()) : null;
  });
}

export function saveUdhaarVoid(approved: UdhaarVoidReview) {
  return commitUdhaarCorrection(ledger => {
    const latest = previewUdhaarVoid(ledger, approved.original.id, approved.reason, Boolean(approved.original.udhaarVoid));
    return latest && sameUdhaarVoid(latest, approved) ? applyUdhaarVoid(latest, new Date()) : null;
  });
}

export function saveUdhaarDueDate(original: Transaction, dueDate: string) {
  return commitUdhaarCorrection(ledger => {
    const latest = ledger.find(entry => entry.id === original.id);
    if (!latest || latest.type !== 'udhaar_given' || latest.udhaarVoid || !sameTransaction(latest, original)) return null;
    if (dueDate && !isUdhaarDueDate(dueDate)) return null;
    const updated = { ...latest };
    if (dueDate) updated.udhaarDueDate = dueDate;
    else delete updated.udhaarDueDate;
    return updated;
  });
}
