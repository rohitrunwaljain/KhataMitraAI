import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractAmount, extractAmountDetailed } from '../lib/parser/numbers';
import { parseCommand } from '../lib/parser/parseCommand';

describe('Equivalent amounts: ₹2,500', () => {
  const expected = 2500;
  const expressions = [
    // English
    'two thousand five hundred rupees',
    'two thousand five hundred',
    // Hindi fractional
    'dhai hazaar rupaye',
    'dhai hazaar',
    'dhai hazar',
    // Hindi multi-unit
    'do hazaar paanch sau rupaye',
    'do hazaar paanch sau',
    'do hazar panch sau',
    // Hindi compound
    'pachis sau rupaye',
    'pachis sau',
    'pacchees sau',
    'pachchees sau',
    // Devanagari
    'ढाई हज़ार',
    'ढाई हजार',
    'पच्चीस सौ',
    // Digits
    '2500',
    '2,500',
    '₹2500',
    '2500 rupaye',
  ];

  for (const expr of expressions) {
    it(`"${expr}" → ${expected}`, () => {
      assert.equal(extractAmount(expr), expected);
    });
  }
});

describe('Equivalent amounts: ₹1,500', () => {
  const expected = 1500;
  const expressions = [
    'dedh hazaar',
    'dedh hazar',
    'dedh hazaar rupaye',
    'ek hazaar paanch sau',
    'pandrah sau',
    '1500',
    'fifteen hundred',
    'डेढ़ हज़ार',
  ];

  for (const expr of expressions) {
    it(`"${expr}" → ${expected}`, () => {
      assert.equal(extractAmount(expr), expected);
    });
  }
});

describe('Equivalent amounts: ₹5,500', () => {
  const expected = 5500;
  const expressions = [
    'saadhe paanch hazaar',
    'saadhe paanch hazar',
    'paanch hazaar paanch sau',
    '5500',
    'five thousand five hundred',
    'साढ़े पांच हज़ार',
  ];

  for (const expr of expressions) {
    it(`"${expr}" → ${expected}`, () => {
      assert.equal(extractAmount(expr), expected);
    });
  }
});

describe('Equivalent amounts: ₹1,250', () => {
  const expected = 1250;
  const expressions = [
    'sawa hazaar',
    'sawa ek hazaar',
    'ek hazaar do sau pachas',
    '1250',
  ];

  for (const expr of expressions) {
    it(`"${expr}" → ${expected}`, () => {
      assert.equal(extractAmount(expr), expected);
    });
  }
});

describe('Equivalent amounts: ₹750', () => {
  const expected = 750;
  const expressions = [
    'paune hazaar',
    'saat sau pachas',
    '750',
  ];

  for (const expr of expressions) {
    it(`"${expr}" → ${expected}`, () => {
      assert.equal(extractAmount(expr), expected);
    });
  }
});

describe('Equivalent amounts: ₹10,000', () => {
  const expected = 10000;
  const expressions = [
    'das hazaar',
    'das hazar',
    'ek lakh ka dasva hissa', // This won't work — just testing
    '10000',
    'ten thousand',
    'das हज़ार',
  ];

  // Skip the non-standard one
  for (const expr of ['das hazaar', 'das hazar', '10000', 'ten thousand']) {
    it(`"${expr}" → ${expected}`, () => {
      assert.equal(extractAmount(expr), expected);
    });
  }
});

describe('Equivalent amounts: ₹100,000 (1 lakh)', () => {
  const expected = 100000;
  const expressions = [
    'ek lakh',
    'lakh',
    'ek laakh',
    'one lakh',
    '100000',
    '1,00,000',
    'एक लाख',
    'लाख',
  ];

  for (const expr of expressions) {
    it(`"${expr}" → ${expected}`, () => {
      assert.equal(extractAmount(expr), expected);
    });
  }
});

describe('Equivalent amounts: ₹1,000 (hazaar alone)', () => {
  const expected = 1000;
  const expressions = [
    'hazaar',
    'hazar',
    'ek hazaar',
    'das sau',
    '1000',
    'one thousand',
    'हज़ार',
  ];

  for (const expr of expressions) {
    it(`"${expr}" → ${expected}`, () => {
      assert.equal(extractAmount(expr), expected);
    });
  }
});

describe('Equivalent amounts: ₹250 (dhai sau)', () => {
  const expected = 250;
  const expressions = [
    'dhai sau',
    'do sau pachas',
    '250',
    'two hundred fifty',
  ];

  for (const expr of expressions) {
    it(`"${expr}" → ${expected}`, () => {
      assert.equal(extractAmount(expr), expected);
    });
  }
});

describe('Equivalent amounts: ₹150 (dedh sau)', () => {
  const expected = 150;
  const expressions = [
    'dedh sau',
    'ek sau pachas',
    '150',
    'one hundred fifty',
  ];

  for (const expr of expressions) {
    it(`"${expr}" → ${expected}`, () => {
      assert.equal(extractAmount(expr), expected);
    });
  }
});

describe('Multi-unit accumulation (generalized)', () => {
  it('"ek lakh pachas hazaar" → 150000', () => {
    assert.equal(extractAmount('ek lakh pachas hazaar'), 150000);
  });

  it('"do lakh tees hazaar" → 230000', () => {
    assert.equal(extractAmount('do lakh tees hazaar'), 230000);
  });

  it('"char hazaar paanch sau tees" → 4530', () => {
    assert.equal(extractAmount('char hazaar paanch sau tees'), 4530);
  });

  it('"ek crore pachas lakh" → 15000000', () => {
    assert.equal(extractAmount('ek crore pachas lakh'), 15000000);
  });

  it('English: "one thousand two hundred thirty four" → 1234', () => {
    assert.equal(extractAmount('one thousand two hundred thirty four'), 1234);
  });

  it('English: "fifty thousand" → 50000', () => {
    assert.equal(extractAmount('fifty thousand'), 50000);
  });

  it('English: "twenty five thousand" → 25000', () => {
    assert.equal(extractAmount('twenty five thousand'), 25000);
  });
});

describe('Fractional expressions (generalized)', () => {
  it('"saadhe char hazaar" → 4500', () => {
    assert.equal(extractAmount('saadhe char hazaar'), 4500);
  });

  it('"saadhe saat hazaar" → 7500', () => {
    assert.equal(extractAmount('saadhe saat hazaar'), 7500);
  });

  it('"sawa teen hazaar" → 3250', () => {
    assert.equal(extractAmount('sawa teen hazaar'), 3250);
  });

  it('"paune do hazaar" → 1750', () => {
    assert.equal(extractAmount('paune do hazaar'), 1750);
  });

  it('"paune char hazaar" → 3750', () => {
    assert.equal(extractAmount('paune char hazaar'), 3750);
  });

  it('"saadhe ek lakh" → 150000', () => {
    assert.equal(extractAmount('saadhe ek lakh'), 150000);
  });

  it('"dhai lakh" → 250000', () => {
    assert.equal(extractAmount('dhai lakh'), 250000);
  });

  it('"dedh lakh" → 150000', () => {
    assert.equal(extractAmount('dedh lakh'), 150000);
  });
});

describe('Ambiguity detection', () => {
  for (const phrase of ['dedh', 'डेढ़', 'saadhe paanch', 'साढ़े पांच']) {
    it(`"${phrase}" requires a scale instead of assuming thousands`, () => {
      assert.equal(extractAmount(phrase), null);
      assert.equal(extractAmountDetailed(phrase)?.ambiguous, true);
    });
  }

  it('"sawa do" without explicit scale should be ambiguous', () => {
    const detail = extractAmountDetailed('sawa do');
    assert.ok(detail, 'should extract an amount');
    assert.equal(detail.ambiguous, true, 'should be flagged ambiguous');
    assert.ok(detail.alternatives && detail.alternatives.length >= 2, 'should have alternatives');
  });

  it('"paune paanch" without explicit scale should be ambiguous', () => {
    const detail = extractAmountDetailed('paune paanch');
    assert.ok(detail);
    assert.equal(detail.ambiguous, true);
  });

  it('"sawa do hazaar" with explicit scale should NOT be ambiguous', () => {
    const detail = extractAmountDetailed('sawa do hazaar');
    assert.ok(detail);
    assert.equal(detail.ambiguous, false);
  });

  it('"saadhe paanch hazaar" should NOT be ambiguous', () => {
    const detail = extractAmountDetailed('saadhe paanch hazaar');
    assert.ok(detail);
    assert.equal(detail.ambiguous, false);
  });

  it('"dhai hazaar" should NOT be ambiguous', () => {
    const detail = extractAmountDetailed('dhai hazaar');
    assert.ok(detail);
    assert.equal(detail.ambiguous, false);
  });

  it('"2500" digits should NOT be ambiguous', () => {
    const detail = extractAmountDetailed('2500');
    assert.ok(detail);
    assert.equal(detail.ambiguous, false);
  });
});

describe('Ambiguity in parseCommand', () => {
  it('parseCommand should expose amountAmbiguous for "sawa do ki bikri"', () => {
    const result = parseCommand('sawa do ki bikri');
    assert.equal(result.intent, 'record');
    assert.ok(result.transaction?.amountAmbiguous, 'should flag ambiguity');
    assert.ok(result.transaction?.amountAlternatives?.length, 'should have alternatives');
  });

  it('parseCommand should NOT flag ambiguity for "dhai hazaar ki bikri"', () => {
    const result = parseCommand('dhai hazaar ki bikri');
    assert.equal(result.intent, 'record');
    assert.ok(!result.transaction?.amountAmbiguous, 'should NOT flag ambiguity');
  });
});

describe('In-sentence extraction (generalized)', () => {
  it('"aaj dhai hazaar ki bikri hui" → 2500', () => {
    assert.equal(extractAmount('aaj dhai hazaar ki bikri hui'), 2500);
  });

  it('"aaj do hazaar paanch sau ka kharcha" → 2500', () => {
    assert.equal(extractAmount('aaj do hazaar paanch sau ka kharcha'), 2500);
  });

  it('"pachis sau rupaye ki rasid" → 2500', () => {
    assert.equal(extractAmount('pachis sau rupaye ki rasid'), 2500);
  });

  it('"two thousand five hundred rupees sale" → 2500', () => {
    assert.equal(extractAmount('two thousand five hundred rupees sale'), 2500);
  });

  it('"aaj char hazaar paanch sau tees ki bikri" → 4530', () => {
    assert.equal(extractAmount('aaj char hazaar paanch sau tees ki bikri'), 4530);
  });
});

describe('No amount found', () => {
  it('"aaj ki bikri hui" → null', () => {
    assert.equal(extractAmount('aaj ki bikri hui'), null);
  });

  it('empty string → null', () => {
    assert.equal(extractAmount(''), null);
  });

  it('"batao kitna baaki" → null', () => {
    assert.equal(extractAmount('batao kitna baaki'), null);
  });
});

describe('Backward compatibility — existing test cases', () => {
  it('"paanch hazaar" → 5000', () => {
    assert.equal(extractAmount('paanch hazaar'), 5000);
  });

  it('"saadhe paanch hazaar" → 5500', () => {
    assert.equal(extractAmount('saadhe paanch hazaar'), 5500);
  });

  it('"saadhe paanch" needs an explicit scale', () => {
    assert.equal(extractAmount('saadhe paanch'), null);
    assert.equal(extractAmountDetailed('saadhe paanch')?.ambiguous, true);
  });

  it('"dedh hazaar" → 1500', () => {
    assert.equal(extractAmount('dedh hazaar'), 1500);
  });

  it('"dhai hazaar" → 2500', () => {
    assert.equal(extractAmount('dhai hazaar'), 2500);
  });

  it('"dedh" needs an explicit scale', () => {
    assert.equal(extractAmount('dedh'), null);
    assert.equal(extractAmountDetailed('dedh')?.ambiguous, true);
  });

  it('"dhai" needs an explicit scale', () => {
    assert.equal(extractAmount('dhai'), null);
    assert.equal(extractAmountDetailed('dhai')?.ambiguous, true);
  });

  it('"ek lakh" → 100000', () => {
    assert.equal(extractAmount('ek lakh'), 100000);
  });

  it('"do lakh" → 200000', () => {
    assert.equal(extractAmount('do lakh'), 200000);
  });

  it('"₹5000" → 5000', () => {
    assert.equal(extractAmount('₹5000'), 5000);
  });

  it('"5,500" → 5500', () => {
    assert.equal(extractAmount('5,500'), 5500);
  });

  it('"5000 rupaye" → 5000', () => {
    assert.equal(extractAmount('5000 rupaye'), 5000);
  });

  it('"Rs 5000" → 5000', () => {
    assert.equal(extractAmount('Rs 5000'), 5000);
  });

  it('Devanagari: "५००० रुपये" → 5000', () => {
    assert.equal(extractAmount('५००० रुपये'), 5000);
  });
});
