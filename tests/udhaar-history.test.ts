import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculatePartyBalance } from '../lib/calculations';
import type { Transaction } from '../lib/types';
import { filterCustomers, getCustomerUdhaarHistory } from '../lib/udhaar-history';

function row(id: number, type: Transaction['type'], partyName: string | undefined, amount: number): Transaction {
  const date = new Date(2026, 0, id).toISOString();
  return { id: String(id), type, partyName, amount, date, createdAt: Date.parse(date), description: '' };
}

test('history uses normalized names, shows dated credit and repayment, and agrees with the existing balance', () => {
  const data = [
    row(1, 'udhaar_given', ' Ramesh  Kumar ', 2000.5), row(2, 'udhaar_repaid', 'ramesh kumar', 500),
    row(3, 'sale', 'Ramesh Kumar', 800), row(4, 'udhaar_given', undefined, 50),
    row(5, 'udhaar_given', 'Meena', 100), row(6, 'udhaar_repaid', 'Meena', 100),
  ];
  const original = structuredClone(data);
  const [ramesh, meena] = getCustomerUdhaarHistory(data);
  assert.equal(ramesh.balance, calculatePartyBalance(data, 'Ramesh Kumar'));
  assert.equal(ramesh.balance, 1500.5);
  assert.equal(ramesh.given, 2000.5);
  assert.equal(ramesh.repaid, 500);
  assert.deepEqual(ramesh.entries.map(entry => entry.id), ['2', '1']);
  assert.equal(meena.balance, 0);
  assert.deepEqual(filterCustomers([ramesh, meena], '  KUMAR '), [ramesh]);
  assert.deepEqual(filterCustomers([ramesh, meena], 'meena'), [meena]);
  assert.deepEqual(filterCustomers([ramesh, meena], 'missing'), []);
  assert.deepEqual(data, original);
});

test('empty and non-Udhaar ledgers show no customer histories', () => {
  assert.deepEqual(getCustomerUdhaarHistory([]), []);
  assert.deepEqual(getCustomerUdhaarHistory([row(1, 'receipt', 'Meena', 100)]), []);
});

test('an excess repayment stays visible without reducing another customer’s balance', () => {
  const customers = getCustomerUdhaarHistory([
    row(1, 'udhaar_given', 'Customer A', 500),
    row(2, 'udhaar_repaid', 'Customer A', 1000),
    row(3, 'udhaar_given', 'Customer B', 350),
  ]);
  assert.equal(customers[0].balance, 350);
  assert.equal(customers[1].balance, 0);
  assert.equal(customers[1].excessRepayment, 500);
});
