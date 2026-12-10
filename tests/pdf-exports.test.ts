import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodePdf } from '../lib/pdf-file';
import { bahiKhataPdf, businessHealthPdf, customerStatementPdf, repaymentPdf } from '../lib/pdf-reports';
import { businessHealth } from '../lib/business-health';
import { filterTransactions } from '../lib/calculations';
import { getCustomerUdhaarHistory } from '../lib/udhaar-history';
import type { Transaction } from '../lib/types';

const day = new Date(2026, 11, 10, 10);
const now = new Date(2026, 11, 10, 12);
const credit: Transaction = { id: 'sample', type: 'udhaar_given', amount: 500.25, partyName: 'Sample',
  date: day.toISOString(), createdAt: +day, description: 'sample note' };
const repayment: Transaction = { ...credit, id: 'repayment', type: 'udhaar_repaid', amount: 200.25 };

test('receipt records the selected amount and date, and statement uses the customer’s complete Udhaar history', () => {
  const receipt = repaymentPdf(repayment, 'en');
  assert.ok(receipt.lines.includes('Payment received: ₹200.25'));
  assert.ok(receipt.filename.endsWith('2026-12-10'));
  assert.match(repaymentPdf(repayment, 'hi').title, /रसीद/u);
  assert.match(repaymentPdf(repayment, 'mr').title, /पावती/u);
  assert.throws(() => repaymentPdf(credit, 'en'));
  const [customer] = getCustomerUdhaarHistory([credit, repayment]);
  const statement = customerStatementPdf(customer, 'en', now);
  assert.ok(statement.lines.includes('Recorded outstanding: ₹300'));
  assert.ok(statement.lines.some(line => line.endsWith('₹500.25')));
});

test('ledger report contains only supplied matches and Business Health mirrors the report snapshot', () => {
  const filtered = filterTransactions([credit, repayment], { type: 'udhaar_repaid' });
  const ledger = bahiKhataPdf(filtered, { type: 'udhaar_repaid' }, now);
  assert.ok(ledger.lines.includes('Matching transactions: 1'));
  assert.ok(ledger.lines.includes('Udhaar Repaid: ₹200.25'));
  assert.ok(!ledger.lines.join(' ').includes('₹500.25'));
  const health = businessHealthPdf(businessHealth([credit, repayment], 'today', now), 'en');
  assert.match(health.title, /Today/);
  assert.ok(health.lines.includes('Outstanding at end: ₹300'));
});

test('PDF writer includes both pages and its byte offsets point to the numbered objects', async () => {
  const image = { width: 2, height: 2, jpeg: Uint8Array.of(255, 216, 255, 217) };
  const blob = encodePdf([image, image]);
  const data = Buffer.from(await blob.arrayBuffer());
  assert.equal(blob.type, 'application/pdf');
  assert.ok(data.subarray(0, 8).equals(Buffer.from('%PDF-1.4')));
  const trailer = data.toString('latin1');
  assert.match(trailer, /\/Count 2/);
  const index = Number(trailer.match(/startxref\n(\d+)/)?.[1]);
  const rows = trailer.slice(index).split('\n');
  assert.equal(rows[0], 'xref');
  for (let i = 1; i <= 8; i++) {
    const offset = Number(rows[2 + i].slice(0, 10));
    assert.equal(trailer.slice(offset, offset + 7), i + ' 0 obj');
  }
  assert.throws(() => encodePdf([]));
});
