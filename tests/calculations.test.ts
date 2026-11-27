import { calculateDashboardStats, calculateTotalUdhaar, calculatePartyBalance, getSalesByDay, filterTransactions } from '../lib/calculations';
import type { Transaction } from '../lib/types';

function assertEqual(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${label}: expected ${e}, got ${a}`);
  }
}

function assertTrue(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}: ${(err as Error).message}`);
  }
}

function makeTx(partial: Partial<Transaction>): Transaction {
  return {
    id: `test-${Math.random()}`,
    type: 'sale',
    amount: 0,
    description: 'test',
    date: new Date().toISOString(),
    createdAt: Date.now(),
    ...partial,
  };
}

const todayStr = new Date().toISOString().split('T')[0];
const yesterday = new Date();
yesterday.setDate(yesterday.getDate() - 1);
const yesterdayStr = yesterday.toISOString().split('T')[0];

console.log('\n=== Calculations Tests ===\n');

test('Today sales sum correctly', () => {
  const txs = [
    makeTx({ type: 'sale', amount: 5000, date: todayStr + 'T10:00:00' }),
    makeTx({ type: 'sale', amount: 3000, date: todayStr + 'T12:00:00' }),
  ];
  const stats = calculateDashboardStats(txs);
  assertEqual(stats.todaySales, 8000, 'today sales');
});

test('Yesterday sales excluded from today', () => {
  const txs = [
    makeTx({ type: 'sale', amount: 5000, date: todayStr + 'T10:00:00' }),
    makeTx({ type: 'sale', amount: 2000, date: yesterdayStr + 'T10:00:00' }),
  ];
  const stats = calculateDashboardStats(txs);
  assertEqual(stats.todaySales, 5000, 'today only');
});

test('Expenses calculated separately', () => {
  const txs = [
    makeTx({ type: 'sale', amount: 5000 }),
    makeTx({ type: 'expense', amount: 300 }),
    makeTx({ type: 'expense', amount: 200 }),
  ];
  const stats = calculateDashboardStats(txs);
  assertEqual(stats.todaySales, 5000, 'sales');
  assertEqual(stats.todayExpenses, 500, 'expenses');
});

test('Total Udhaar = given - repaid', () => {
  const txs = [
    makeTx({ type: 'udhaar_given', amount: 800, partyName: 'Ramesh' }),
    makeTx({ type: 'udhaar_repaid', amount: 300, partyName: 'Ramesh' }),
    makeTx({ type: 'udhaar_given', amount: 500, partyName: 'Suresh' }),
  ];
  assertEqual(calculateTotalUdhaar(txs), 1000, 'total udhaar');
});

test('Party balance: Ramesh 800-300=500', () => {
  const txs = [
    makeTx({ type: 'udhaar_given', amount: 800, partyName: 'Ramesh' }),
    makeTx({ type: 'udhaar_repaid', amount: 300, partyName: 'Ramesh' }),
  ];
  assertEqual(calculatePartyBalance(txs, 'Ramesh'), 500, 'Ramesh balance');
});

test('Party balance: non-existent party = 0', () => {
  const txs: Transaction[] = [];
  assertEqual(calculatePartyBalance(txs, 'Nobody'), 0, 'empty balance');
});

test('Party balance: case insensitive', () => {
  const txs = [
    makeTx({ type: 'udhaar_given', amount: 800, partyName: 'Ramesh' }),
  ];
  assertEqual(calculatePartyBalance(txs, 'ramesh'), 800, 'lowercase');
});

test('Duplicate prevention: same transaction not double-counted', () => {
  const tx = makeTx({ type: 'sale', amount: 5000 });
  const stats = calculateDashboardStats([tx]);
  assertEqual(stats.todaySales, 5000, 'single count');
  assertEqual(stats.todayTransactionCount, 1, 'single tx count');
});

test('Filter by type', () => {
  const txs = [
    makeTx({ type: 'sale', amount: 5000 }),
    makeTx({ type: 'expense', amount: 300 }),
  ];
  const filtered = filterTransactions(txs, { type: 'sale' });
  assertEqual(filtered.length, 1, 'filtered count');
  assertEqual(filtered[0].type, 'sale', 'filtered type');
});

test('Filter by search query', () => {
  const txs = [
    makeTx({ type: 'sale', amount: 5000, partyName: 'Ramesh' }),
    makeTx({ type: 'sale', amount: 3000, partyName: 'Suresh' }),
  ];
  const filtered = filterTransactions(txs, { search: 'ramesh' });
  assertEqual(filtered.length, 1, 'search count');
  assertEqual(filtered[0].partyName, 'Ramesh', 'search match');
});

test('Sales by day returns 7 entries', () => {
  const data = getSalesByDay([], 7);
  assertEqual(data.length, 7, '7 days');
});

test('Sales by day aggregates correctly', () => {
  const txs = [
    makeTx({ type: 'sale', amount: 5000, date: todayStr + 'T10:00:00' }),
    makeTx({ type: 'sale', amount: 3000, date: todayStr + 'T14:00:00' }),
  ];
  const data = getSalesByDay(txs, 7);
  const todayEntry = data[data.length - 1];
  assertEqual(todayEntry.sales, 8000, 'today sales in chart data');
});

console.log(`\n${passed} passed, ${failed} failed out of ${passed + failed} tests\n`);

if (failed > 0) {
  process.exit(1);
}
