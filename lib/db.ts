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
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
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
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // storage full or blocked — silently fail
  }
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
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // silently fail
  }
}

// ─── Transaction operations (with fallback) ───

export async function getAllTransactions(): Promise<Transaction[]> {
  if (!isIndexedDBAvailable()) {
    return lsGet<Transaction>(LS_TX_KEY).sort((a, b) => b.createdAt - a.createdAt);
  }
  try {
    const result = await tx<Transaction[]>(TX_STORE, 'readonly', (s) => s.getAll());
    return (result || []).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    dbFailed = true;
    return lsGet<Transaction>(LS_TX_KEY).sort((a, b) => b.createdAt - a.createdAt);
  }
}

export async function addTransaction(transaction: Transaction): Promise<void> {
  if (!isIndexedDBAvailable()) {
    const txs = lsGet<Transaction>(LS_TX_KEY);
    txs.push(transaction);
    lsSet(LS_TX_KEY, txs);
    return;
  }
  try {
    await tx(TX_STORE, 'readwrite', (s) => s.add(transaction));
  } catch {
    dbFailed = true;
    const txs = lsGet<Transaction>(LS_TX_KEY);
    txs.push(transaction);
    lsSet(LS_TX_KEY, txs);
  }
}

export async function deleteTransaction(id: string): Promise<void> {
  if (!isIndexedDBAvailable()) {
    const txs = lsGet<Transaction>(LS_TX_KEY).filter((t) => t.id !== id);
    lsSet(LS_TX_KEY, txs);
    return;
  }
  try {
    await tx(TX_STORE, 'readwrite', (s) => s.delete(id));
  } catch {
    dbFailed = true;
    const txs = lsGet<Transaction>(LS_TX_KEY).filter((t) => t.id !== id);
    lsSet(LS_TX_KEY, txs);
  }
}

export async function clearAllTransactions(): Promise<void> {
  if (!isIndexedDBAvailable()) {
    lsSet(LS_TX_KEY, []);
    return;
  }
  try {
    await tx(TX_STORE, 'readwrite', (s) => s.clear());
  } catch {
    dbFailed = true;
    lsSet(LS_TX_KEY, []);
  }
}

// ─── Party operations (with fallback) ───

export async function getAllParties(): Promise<Party[]> {
  if (!isIndexedDBAvailable()) {
    return lsGet<Party>(LS_PARTY_KEY);
  }
  try {
    const result = await tx<Party[]>(PARTY_STORE, 'readonly', (s) => s.getAll());
    return result || [];
  } catch {
    dbFailed = true;
    return lsGet<Party>(LS_PARTY_KEY);
  }
}

export async function upsertParty(party: Party): Promise<void> {
  if (!isIndexedDBAvailable()) {
    const parties = lsGet<Party>(LS_PARTY_KEY);
    const idx = parties.findIndex((p) => p.id === party.id);
    if (idx >= 0) parties[idx] = party;
    else parties.push(party);
    lsSet(LS_PARTY_KEY, parties);
    return;
  }
  try {
    await tx(PARTY_STORE, 'readwrite', (s) => s.put(party));
  } catch {
    dbFailed = true;
    const parties = lsGet<Party>(LS_PARTY_KEY);
    const idx = parties.findIndex((p) => p.id === party.id);
    if (idx >= 0) parties[idx] = party;
    else parties.push(party);
    lsSet(LS_PARTY_KEY, parties);
  }
}

export async function clearAllParties(): Promise<void> {
  if (!isIndexedDBAvailable()) {
    lsSet(LS_PARTY_KEY, []);
    return;
  }
  try {
    await tx(PARTY_STORE, 'readwrite', (s) => s.clear());
  } catch {
    dbFailed = true;
    lsSet(LS_PARTY_KEY, []);
  }
}

// ─── Settings operations (with fallback) ───

export async function getSettings(): Promise<AppSettings> {
  if (!isIndexedDBAvailable()) {
    const result = lsGetObject<AppSettings>(LS_SETTINGS_KEY);
    return result ? { ...DEFAULT_SETTINGS, ...result } : { ...DEFAULT_SETTINGS };
  }
  try {
    const result = await tx<{ key: string; value: AppSettings } | undefined>(
      SETTINGS_STORE,
      'readonly',
      (s) => s.get(SETTINGS_KEY),
    );
    if (result?.value) {
      return { ...DEFAULT_SETTINGS, ...result.value };
    }
  } catch {
    dbFailed = true;
  }
  // Try localStorage as secondary fallback
  const lsResult = lsGetObject<AppSettings>(LS_SETTINGS_KEY);
  return lsResult ? { ...DEFAULT_SETTINGS, ...lsResult } : { ...DEFAULT_SETTINGS };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  // Always also save to localStorage as a backup
  lsSetObject(LS_SETTINGS_KEY, settings);

  if (!isIndexedDBAvailable()) return;
  try {
    await tx(SETTINGS_STORE, 'readwrite', (s) =>
      s.put({ key: SETTINGS_KEY, value: settings }),
    );
  } catch {
    dbFailed = true;
  }
}

export async function clearAllData(): Promise<void> {
  await clearAllTransactions();
  await clearAllParties();
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}
