import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ledgerLabels } from '../lib/i18n/ledger';

test('ledger labels and count follow the selected language', () => {
  assert.equal(ledgerLabels('en').count(1), '1 matching transaction');
  assert.equal(ledgerLabels('en').count(2), '2 matching transactions');
  assert.equal(ledgerLabels('hi').text('record'), 'भुगतान दर्ज करें');
  assert.equal(ledgerLabels('mr').type('udhaar_repaid'), 'परत मिळालेली उधारी');
});

test('localized repayment confirmation preserves the exact customer name and amount', () => {
  for (const language of ['en', 'hi', 'mr'] as const) {
    const c = ledgerLabels(language);
    const name = 'Demo ग्राहक';
    const text = c.confirmAmount(name, 250.75);
    assert.ok(text.includes(name));
    assert.ok(text.includes(c.money(250.75)));
    assert.notEqual(c.excess(250), c.excessHistory(250));
  }
});
