import { test } from 'node:test';
import assert from 'node:assert/strict';
import { businessHealth } from '../lib/business-health';
import { analysis } from '../lib/i18n/business-health';
import { parseCommand } from '../lib/parser/parseCommand';
import { ConversationMachine } from '../lib/voice/conversation';
import { reportStorageAvailable } from '../lib/db';
import type { Transaction } from '../lib/types';

const now = new Date(2026, 0, 7, 12);
function tx(day: number, type: Transaction['type'], amount: number, partyName?: string, hour = 9): Transaction {
  const date = new Date(2026, 0, day, hour);
  return {
    id: String(day) + type + amount,
    type,
    amount,
    partyName,
    description: '',
    date: date.toISOString(),
    createdAt: +date,
  };
}
const week = (...entries: Transaction[]) => businessHealth(entries, 'week', now);

test('paise, zero days, separate categories, daily peaks and averages', () => {
  const data = [
    tx(5, 'sale', 10.1),
    tx(5, 'sale', 20.2),
    tx(6, 'expense', 4.54),
    tx(7, 'expense', 7.58),
    tx(7, 'purchase', 100),
    tx(7, 'receipt', 20),
    tx(7, 'supplier_payment', 14),
  ];
  const original = structuredClone(data);
  const r = week(...data);
  assert.deepEqual(r.current, {
    sale: 3030,
    expense: 1212,
    purchase: 10000,
    receipt: 2000,
    supplier_payment: 1400,
    udhaar_given: 0,
    udhaar_repaid: 0,
  });
  assert.equal(r.count, 7);
  assert.equal(r.salesCount, 2);
  assert.equal(r.sale.daily, 1010);
  assert.equal(r.expense.daily, 404);
  assert.equal(r.averageSale, 1515);
  assert.equal(r.expenseRatio, 40);
  assert.equal(r.sale.best?.date.getDate(), 5);
  assert.equal(r.expense.best?.date.getDate(), 7);
  assert.deepEqual(
    r.days.map((d) => d.sale),
    [3030, 0, 0],
  );
  assert.deepEqual(data, original);
});
test('growth and decline exclude later comparison hours and future entries', () => {
  const r = week(
    tx(0, 'sale', 20),
    tx(0, 'sale', 900, undefined, 13),
    tx(0, 'expense', 20),
    tx(7, 'sale', 30, undefined, 12),
    tx(7, 'expense', 15),
    tx(7, 'sale', 70, undefined, 13),
    tx(8, 'expense', 20),
  );
  assert.equal(r.sale.growth, 50);
  assert.equal(r.expense.growth, -25);
  assert.equal(r.count, 2);
  assert.equal(week(tx(0, 'sale', 10), tx(7, 'sale', 10)).sale.growth, 0);
});
test('empty, future-only and zero denominators never yield fabricated percentages', () => {
  for (const r of [week(), week(tx(8, 'sale', 100))]) {
    assert.equal(r.hasHistory, false);
    assert.equal(r.sale.best, null);
    assert.equal(r.averageSale, null);
    assert.equal(r.expenseRatio, null);
    assert.equal(r.recovery, null);
  }
  assert.equal(week(tx(0, 'expense', 10), tx(5, 'sale', 10)).sale.growth, null);
});
test('credit uses full history, normalized parties and the opening plus new credit base', () => {
  const r = week(
    tx(-10, 'udhaar_given', 100, ' Ana '),
    tx(4, 'udhaar_repaid', 20, 'ANA'),
    tx(5, 'udhaar_given', 20, 'Ben'),
    tx(6, 'udhaar_repaid', 25, 'Ana'),
    tx(8, 'udhaar_given', 70, 'Ben'),
  );
  assert.equal(r.opening, 8000);
  assert.equal(r.closing, 7500);
  assert.equal(r.movement, -500);
  assert.equal(r.recovery, 25);
  assert.deepEqual(
    r.customers.map((x) => x.amount),
    [5500, 2000],
  );
  assert.equal(week(tx(1, 'udhaar_given', 10, 'Ana')).closing, 1000);
});
test('missing names, prior excess or unmatched recoveries suppress the ratio', () => {
  for (const item of [
    tx(6, 'udhaar_given', 50),
    tx(6, 'udhaar_repaid', 10, 'B'),
    tx(2, 'udhaar_repaid', 5, 'B'),
  ]) {
    const r = week(tx(1, 'udhaar_given', 100, 'A'), item);
    assert.equal(r.customers.length, 1);
    assert.equal(r.recovery, null);
    assert.ok(r.uncertain);
  }
  const r = week(tx(5, 'udhaar_repaid', 101, 'A'), tx(6, 'udhaar_given', 200, 'A'));
  assert.equal(r.recovery, null);
});
test('local recommendations use aggregate results without party names', () => {
  const r = week(tx(6, 'udhaar_given', 20, 'Fictional'), tx(7, 'expense', 12));
  for (const lang of ['en', 'hi', 'mr'] as const) {
    const text = analysis(r, lang).join(' ');
    assert.match(text, /₹/);
    assert.doesNotMatch(text, /Fictional/);
  }
});
const questions = [
  ['How is my business doing this week?', 'week'],
  ['Show my business health report.', 'today'],
  ['Meri dukaan ka performance kaisa hai?', 'today'],
  ['इस हफ्ते मेरा कारोबार कैसा रहा?', 'week'],
  ['माझा व्यवसाय कसा चालला आहे?', 'today'],
  ['या महिन्यातील व्यवसायाचा आढावा सांगा.', 'month'],
] as const;
test('Hindi, Marathi, Roman Hindi and English questions remain read-only across voice and text', async () => {
  for (const [q, period] of questions) {
    const query = parseCommand(q).query;
    assert.deepEqual(query, { type: 'business_health', period });
    for (const method of ['handleTranscript', 'handleTextInput'] as const) {
      let saves = 0;
      const queries: unknown[] = [];
      const machine = new ConversationMachine({
        onSpeak(_, done) {
          done();
        },
        async onSave() {
          saves++;
          return 'unexpected';
        },
        async onQuery(value) {
          queries.push(value);
          return { text: 'Report', speech: 'Report' };
        },
      });
      machine.handleTranscript('Aaj paanch hazaar udhaar diye');
      const pending = structuredClone(machine.getPending());
      assert.ok(pending);
      machine[method](q);
      await Promise.resolve();
      assert.deepEqual(queries, [query]);
      assert.deepEqual(machine.getPending(), pending);
      assert.equal(saves, 0);
    }
  }
  assert.equal(parseCommand('Monthly summary').query?.insight?.topic, 'summary');
  assert.equal(parseCommand('Aaj 500 rupaye ki bikri hui').intent, 'record');
});
test('unreadable storage and corrupt fallback are distinct from empty history', () => {
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: {} });
  try {
    for (const value of [null, '[]', 'broken', '{}']) {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: { getItem: () => value },
      });
      assert.equal(reportStorageAvailable(), value === null || value === '[]');
    }
  } finally {
    Reflect.deleteProperty(globalThis, 'indexedDB');
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
  assert.equal(reportStorageAvailable(), false);
});

test('idle report questions take precedence over recognition alternatives that sound like entries', async () => {
  const calls: string[] = [];
  const machine = new ConversationMachine({
    onSpeak(_, done) {
      done();
    },
    async onSave() {
      calls.push('save');
      return 'unexpected';
    },
    async onQuery(q) {
      calls.push(q.type);
      return { text: 'Report', speech: 'Report' };
    },
  });
  machine.handleTranscript('Show my business health report.', ['Aaj 500 rupaye ki bikri hui']);
  await Promise.resolve();
  assert.deepEqual(calls, ['business_health']);
  assert.equal(machine.getPending(), null);
});
