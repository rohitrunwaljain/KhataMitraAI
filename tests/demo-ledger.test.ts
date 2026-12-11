import assert from 'node:assert/strict';
import { test } from 'node:test';
import { businessHealth } from '../lib/business-health';
import { createDemoLedger, createDemoSampleSale } from '../lib/demo-ledger';
import { answerKhata } from '../lib/khata';
import { summarizeUdhaarCollections } from '../lib/udhaar-collections';
import { localUdhaarDay, outstandingCreditByEntry } from '../lib/udhaar-due-dates';
import { getCustomerUdhaarHistory } from '../lib/udhaar-history';

test('demo ledger supports a useful sample query, report and all collection groups', () => {
  const { now, transactions } = createDemoLedger();
  assert.equal(localUdhaarDay(now), '2026-06-18');
  const answer = answerKhata(transactions, { period: 'today', topic: 'sale' }, 'en', now);
  assert.equal(answer.count, 1);
  assert.ok(answer.rows.some(([, value]) => value === '₹5,500'));
  const week = businessHealth(transactions, 'week', now);
  assert.equal(week.hasHistory, true);
  assert.equal(week.days.length, 4);
  const customers = getCustomerUdhaarHistory(transactions);
  const balances = new Map(customers.flatMap(customer => [...outstandingCreditByEntry(customer.entries, now)]));
  const groups = summarizeUdhaarCollections(customers, balances, localUdhaarDay(now));
  assert.deepEqual([groups.overdue.totalPaise, groups.today.totalPaise, groups.upcoming.totalPaise], [150000, 90000, 65000]);
});

test('the sample phrase produces a ₹500 sale on the demo date', () => {
  const { now, transactions } = createDemoLedger();
  const sample = createDemoSampleSale(now);
  assert.ok(sample);
  assert.equal(sample.type, 'sale');
  assert.equal(sample.amount, 500);
  assert.equal(sample.date, now.toISOString());
  assert.ok(!transactions.some(transaction => transaction.id === sample.id));
  const answer = answerKhata([...transactions, sample], { period: 'today', topic: 'sale' }, 'en', now);
  assert.equal(answer.count, 2);
  assert.ok(answer.rows.some(([, value]) => value === '₹6,000'));
});
