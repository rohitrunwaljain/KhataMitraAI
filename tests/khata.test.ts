import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerKhata, copy } from '../lib/khata';
import { parseCommand } from '../lib/parser/parseCommand';
import { ConversationMachine } from '../lib/voice/conversation';
import type { Transaction } from '../lib/types';

const now = new Date(2026, 0, 7, 12);
function entry(day: number, type: Transaction['type'], amount: number, partyName?: string): Transaction {
  const date = new Date(2026, 0, day);
  return { id: String(day), type, amount, partyName, description: '', date: date.toISOString(), createdAt: +date };
}
function ask(text: string, data: Transaction[]) {
  const query = parseCommand(text).query?.insight;
  assert.ok(query, text);
  const result = answerKhata(data, query, 'en', now);
  return { ...result, values: Object.fromEntries(result.rows) };
}

test('Every localized suggestion reaches the expected read-only answer', () => {
  for (const c of Object.values(copy)) {
    assert.deepEqual(c.suggestions.map(text => {
      const q = parseCommand(text).query?.insight;
      return [q?.topic, q?.period, q?.party];
    }), [['sale', 'today', undefined], ['expense', 'week', undefined],
      ['summary', 'month', undefined], ['udhaar', 'today', undefined]]);
  }
});

test('Local calendar windows include Monday, exclude future entries, and cross years', () => {
  const data = [0, 1, 4, 5, 6, 7, 8].map(day => entry(day, 'sale', day + 1));
  const original = structuredClone(data);
  for (const [question, expected] of [
    ['आज कितनी बिक्री हुई?', 8], ['Yesterday sales', 7], ['या आठवड्यात किती विक्री झाली?', 21],
    ['last week sales', 8], ['इस महीने की बिक्री', 28], ['मागील महिन्याची विक्री', 1],
  ] as const) assert.equal(ask(question, data).values.Sales, '₹' + expected, question);
  assert.deepEqual(data, original);
});

test('Expenses exclude purchases and payments, preserve paise and handle empty days', () => {
  const data = [entry(7, 'expense', 2.25), entry(6, 'expense', 4.75), entry(7, 'purchase', 50),
    entry(7, 'supplier_payment', 30), entry(7, 'receipt', 60)];
  const result = ask('Weekly expenses', data);
  assert.equal(result.values.Expenses, '₹7');
  assert.equal(result.values.Average, '₹3.5');
  assert.equal(result.values.Largest, '₹4.75');
  assert.equal(ask('Last month expenses', data).count, 0);
  assert.equal(ask('आज का हिसाब', data).values.Purchases, '₹50');
});

test('Udhaar separates period activity from closing balances by party', () => {
  const data = [entry(0, 'udhaar_given', 120, ' Ramesh '), entry(6, 'udhaar_repaid', 20, 'RAMESH'),
    entry(7, 'udhaar_given', 50, 'राम'), entry(7, 'udhaar_repaid', 200, 'Other')];
  const result = ask('Who owes me the most?', data);
  assert.equal(result.values['Outstanding at end'], '₹150');
  assert.equal(result.values['Credit given'], '₹50');
  assert.deepEqual(result.top, [['ramesh', '₹100'], ['राम', '₹50']]);
  assert.equal(ask('Last month outstanding', data).values['Outstanding at end'], '₹120');
  for (const q of ['How much does Ramesh owe me?', 'Ramesh ka udhaar kitna hai', "What is Ramesh's balance?"]) {
    assert.equal(ask(q, data).values['Outstanding at end'], '₹100');
  }
  assert.equal(ask('रामची उधारी किती आहे?', data).values['Outstanding at end'], '₹50');
});

test('Munim routes a voice transcript to a query without triggering a save', async () => {
  let spoken = '';
  let saves = 0;
  const machine = new ConversationMachine({
    onSpeak(text) { spoken = text; },
    async onSave() { saves++; return 'unexpected'; },
    async onQuery(query) {
      assert.ok(query.insight);
      return answerKhata([entry(6, 'expense', 125)], query.insight, 'mr', now);
    },
  });
  machine.handleTranscript('या आठवड्यात किती खर्च झाला?');
  await Promise.resolve();
  assert.match(spoken, /खर्च/);
  assert.ok(spoken.includes((125).toLocaleString("mr-IN")));
  assert.equal(saves, 0);
});

test('Entry commands and unsupported questions are not financial answers', () => {
  for (const text of ['aaj bikri hui', 'Aaj 5000 rupaye ki bikri hui', 'Ramesh ko 800 rupaye udhaar diya',
    'Compare sales this year', 'profit this month', 'save karo']) {
    assert.equal(parseCommand(text).query?.insight, undefined, text);
  }
});
