import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewRepayment } from '../lib/udhaar-repayment';

test('repayment review fixes the selected customer and preserves paise', () => {
  assert.deepEqual(reviewRepayment('५००.२५', 'Sample Customer', 1500.5), {
    entry: { type: 'udhaar_repaid', partyName: 'Sample Customer', amount: 500.25, description: 'Udhaar repayment' },
    balancePaise: 150050,
    remaining: 1000.25,
    excess: 0,
  });
});

test('full and excess repayment reviews identify the correct outstanding and excess', () => {
  assert.equal(reviewRepayment('500', 'Sample', 500)?.remaining, 0);
  assert.equal(reviewRepayment('500', 'Sample', 500)?.excess, 0);
  assert.equal(reviewRepayment('1000', 'Sample', 500)?.excess, 500);
});

test('invalid amounts cannot produce a repayment draft', () => {
  for (const amount of ['', '0', '-10', '1e3', '1.000', 'abc']) {
    assert.equal(reviewRepayment(amount, 'Sample', 500), null);
  }
});
