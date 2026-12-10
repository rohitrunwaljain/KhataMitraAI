import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUdhaarReminder } from '../lib/udhaar-reminder';

test('reminders use the current recorded amount, full customer name, and selected language', () => {
  assert.equal(createUdhaarReminder(' Sample Customer ', 1200.25, 'en'),
    'Hi Sample Customer, our khata shows ₹1,200.25 outstanding. Please let me know if you’ve already paid. Thank you.');
  const amount = new Intl.NumberFormat('hi-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 }).format(700);
  assert.equal(createUdhaarReminder('Ramesh', 700, 'hi'),
    `Namaste, Ramesh! Hamare khate mein ${amount} udhaar baaki dikh raha hai. Apna baaki bhugtan karke sahyog kariye. Agar aapne bhugtan kar diya hai, to bata dijiye. Dhanyawad. Jai Hind!`);
  assert.match(createUdhaarReminder('नमुना', 1200, 'mr')!, /नमस्कार नमुना.*खात्यानुसार/);
});

test('settled, excess and invalid balances never generate a reminder', () => {
  for (const amount of [0, -100, Number.NaN, Infinity, 0.001]) {
    assert.equal(createUdhaarReminder('Sample', amount, 'en'), null);
  }
  assert.equal(createUdhaarReminder(' ', 500, 'en'), null);
});
