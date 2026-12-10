import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeGoals, goalStart, parseTarget, salesGoal, type Goals } from '../lib/goals';
import { goalCopy, goalSummary } from '../lib/i18n/goals';
import { parseCommand } from '../lib/parser/parseCommand';
import { ConversationMachine } from '../lib/voice/conversation';
import type { Transaction } from '../lib/types';

const now = new Date(2026, 2, 2, 12);
const goals: Goals = {
  week: { start: '2026-03-02', paise: 1000000 },
  month: { start: '2026-03-01', paise: 2000000 },
};

function row(type: Transaction['type'], amount: number, day: number, hour = 10): Transaction {
  const date = new Date(2026, 2, day, hour);
  return { id: type + day + amount, description: '', type, amount, date: date.toISOString(), createdAt: +date };
}

test('validates positive targets and keeps paise precision', () => {
  for (const bad of ['','0','0.00','-1','2.005','1e3','Infinity','1000000000','1,000']) assert.equal(parseTarget(bad), null);
  assert.equal(parseTarget(' 100.05 '), 10005);
  assert.equal(parseTarget('0.01'), 1);
  assert.deepEqual(decodeGoals(JSON.stringify(goals)), goals);
  assert.deepEqual(decodeGoals(null), {});
  for (const raw of ['broken','null','[]','{"week":{"start":"2026-03-02","paise":0}}'])
    assert.throws(() => decodeGoals(raw));
});

test('weekly and monthly goals use local dates, only sales, and no future entries', () => {
  const transactions = [row('sale',6500,2), row('sale',500.25,1), row('receipt',500,2),
    row('udhaar_repaid',800,2), row('sale',900,2,13), row('sale',100,0)];
  const original = structuredClone(transactions);
  assert.deepEqual(salesGoal(goals, transactions, 'week', now),
    { sales:650000,target:1000000,percent:65,remaining:350000,above:0 });
  assert.equal(salesGoal(goals, transactions, 'month', now)?.sales, 700025);
  assert.deepEqual(transactions, original);
  assert.equal(salesGoal(goals, [], 'week', now)?.percent, 0);
});

test('a reached goal shows the actual excess and expires on the next period', () => {
  const progress = salesGoal(goals, [row('sale',11000.01,2)], 'week', now);
  assert.equal(progress?.remaining, 0);
  assert.equal(progress?.above, 100001);
  assert.ok(progress!.percent > 100);
  assert.equal(salesGoal(goals, [], 'week', new Date(2026,2,9)), null);
  assert.equal(salesGoal(goals, [], 'month', new Date(2026,3,1)), null);
  assert.equal(goalStart('week',new Date(2026,0,1)), '2025-12-29');
  for (const lang of ['en','hi','mr'] as const) {
    const c = goalCopy(lang);
    assert.ok(goalSummary('week',progress,c).includes(c.reached));
    assert.ok(goalSummary('week',null,c).includes(c.noGoal));
  }
});

test('multilingual goal queries preserve pending drafts for voice and text', async () => {
  const queries = [
    ['How much is left on my sales goal?', 'both'],
    ['इस हफ्ते बिक्री का लक्ष्य कितना बाकी है?', 'week'],
    ['या महिन्यात विक्रीचे उद्दिष्ट किती बाकी आहे?', 'month'],
  ] as const;
  for (const [text, period] of queries) {
    const expected = { type:'sales_goals', goalPeriod:period };
    assert.deepEqual(parseCommand(text).query, expected);
    for (const method of ['handleTranscript','handleTextInput'] as const) {
      const calls: unknown[] = [];
      const machine = new ConversationMachine({
        onSpeak(_,done) { done(); },
        async onSave() { calls.push('write'); return 'unexpected'; },
        async onQuery(query) { calls.push(query); return { text:'Progress',speech:'Progress' }; },
      });
      machine.handleTranscript('Aaj paanch hazaar udhaar diye');
      const pending = structuredClone(machine.getPending());
      assert.ok(pending);
      machine[method](text);
      await Promise.resolve();
      assert.deepEqual(calls, [expected]);
      assert.deepEqual(machine.getPending(), pending);
    }
  }
  assert.notEqual(parseCommand('Set my sales goal to 10000').query?.type, 'sales_goals');
  assert.equal(parseCommand('Monthly summary').query?.insight?.topic, 'summary');
  assert.equal(parseCommand('Show my business health report').query?.type, 'business_health');
  assert.equal(parseCommand('Show my business alerts').query?.type, 'business_insights');
});

test('voice goal setting reads back the amount, then writes only on confirmation', async () => {
  for (const [lang, text, reply, period, paise] of [
    ['en', 'Set weekly sales goal to 10,000', 'yes', 'week', 1000000],
    ['hi', 'इस हफ्ते की बिक्री का लक्ष्य दस हज़ार रुपये रखो', 'हाँ', 'week', 1000000],
    ['hi', 'इस महीने बिक्री का लक्ष्य दो लाख रुपये तय करो', 'हाँ', 'month', 20000000],
    ['hi', 'इस महीने बिक्री का लक्ष्य दो लाख रुपये तय करें।', 'हाँ', 'month', 20000000],
    ['mr', 'या महिन्यात विक्रीचे उद्दिष्ट वीस हजार रुपये ठेवा', 'हो', 'month', 2000000],
  ] as const) {
    const saves: unknown[] = [];
    let spoken = '';
    const machine = new ConversationMachine({
      onSpeak(value, done) { spoken = value; done(); },
      getLanguage: () => lang,
      onGoalSave(p, amount, start) { saves.push([p, amount, start]); return 'saved'; },
      async onSave() { saves.push('transaction'); return 'unexpected'; },
      async onQuery() { return { text:'',speech:'' }; },
    });
    machine.handleTranscript('Aaj 500 rupaye ki bikri hui');
    const pending = structuredClone(machine.getPending());
    assert.ok(pending);
    machine.handleTranscript(text);
    assert.equal(machine.getState(), 'confirming');
    assert.ok(spoken.includes(goalCopy(lang).money(paise)));
    assert.deepEqual(saves, []);
    machine.handleTranscript(reply);
    assert.deepEqual(saves, [[period, paise, goalStart(period, new Date())]]);
    assert.deepEqual(machine.getPending(), pending);
  }
});

test('ambiguous edits and conflicting confirms do not write, and cancellation preserves the ledger draft', () => {
  let writes = 0;
  const machine = new ConversationMachine({
    onSpeak(_, done) { done(); },
    onGoalSave() { writes++; return 'saved'; },
    async onSave() { writes++; return 'unexpected'; },
    async onQuery() { return { text:'',speech:'' }; },
  });
  machine.handleTranscript('Aaj paanch hazaar udhaar diye');
  const pending = structuredClone(machine.getPending());
  for (const command of ['Set sales goal to 10000', 'Set weekly sales goal to -300', 'Set monthly target to 3 or 5', 'इस महीने बिक्री का लक्ष्य दो लाख रुपये तय मत करो']) {
    machine.handleTranscript(command);
    assert.equal(machine.getState(), 'awaiting_name');
    assert.deepEqual(machine.getPending(), pending);
  }
  machine.handleTranscript('Set weekly sales goal to 10000', ['Set weekly sales goal to 1000']);
  assert.equal(machine.getState(), 'awaiting_name');
  machine.handleTranscript('Set monthly sales goal to 20000');
  machine.handleTranscript('yes', ['no']);
  assert.equal(machine.getState(), 'confirming');
  machine.handleTextInput('cancel');
  assert.equal(writes, 0);
  assert.deepEqual(machine.getPending(), pending);
});

test('Sarvam goal transcripts with omitted verbs or shortened लक्ष्य never enter the ledger', () => {
  for (const phrase of [
    'इस हफ़्ते बिक्री का लक्ष्य दस हज़ार',
    'इस हफ़्ते बिक्री का लक्ष दस हज़ार रखो',
    'इस हफ्ते बिक्री का लक्ष् दस हजार रखो',
  ]) {
    let spoken = '';
    let goalsSaved = 0;
    let ledgerWrites = 0;
    const machine = new ConversationMachine({
      getLanguage: () => 'hi',
      onSpeak(value, done) { spoken = value; done(); },
      onGoalSave(period, paise) {
        assert.equal(period, 'week');
        assert.equal(paise, 1000000);
        goalsSaved++;
        return 'saved';
      },
      async onSave() { ledgerWrites++; return 'unexpected'; },
      async onQuery() { assert.fail('Expected a goal confirmation'); },
    });
    machine.handleTranscript(phrase);
    assert.ok(spoken.includes(goalCopy('hi').money(1000000)), phrase);
    assert.equal(machine.getPending(), null);
    assert.equal(goalsSaved, 0);
    machine.handleTranscript('हाँ');
    assert.equal(goalsSaved, 1);
    assert.equal(ledgerWrites, 0);
  }
});

test('a recognition alternative indicating a goal blocks a conflicting sale draft', () => {
  let spoken = '';
  const machine = new ConversationMachine({
    onSpeak(value, done) { spoken = value; done(); },
    onGoalSave() { assert.fail('Must require confirmation'); },
    async onSave() { assert.fail('Must not save a sale'); },
    async onQuery() { assert.fail('Must ask for clarification'); },
  });
  machine.handleTranscript('इस हफ़्ते बिक्री दस हज़ार', ['इस हफ़्ते बिक्री का लक्ष्य दस हज़ार']);
  assert.equal(machine.getPending(), null);
  assert.match(spoken, /whether it is for this week or this month/);
  assert.equal(parseCommand('इस हफ्ते बिक्री का लक्ष कितना बाकी है?').query?.type, 'sales_goals');
  assert.equal(parseCommand('आज 10000 रुपये की बिक्री हुई').intent, 'record');
});
