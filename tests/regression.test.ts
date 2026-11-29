import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand } from '../lib/parser/parseCommand';
import { extractAmount } from '../lib/parser/numbers';
import { TYPE_KEYWORDS } from '../lib/parser/vocabulary';
import { todaySummary, confirmTransaction, missingPartyName, type SummaryData } from '../lib/i18n/responses';

describe('Regression: Udhaar repayment priority', () => {
  it('"udhaar wapas" should be detected as udhaar_repaid, not udhaar_given', () => {
    const result = parseCommand('ramesh ne 5000 udhaar wapas kiya');
    assert.equal(result.intent, 'record');
    assert.equal(result.transaction?.type, 'udhaar_repaid');
    assert.equal(result.transaction?.amount, 5000);
  });

  it('directionless "udhaar ke wapas" should ask for clarification', () => {
    const result = parseCommand('5000 ka udhaar ke wapas');
    assert.equal(result.intent, 'clarify_type');
    assert.equal(result.creditDirectionUnclear, true);
    assert.equal(result.amount, 5000);
  });

  it('"udhaar chukta" should be detected as udhaar_repaid', () => {
    const result = parseCommand('ramesh ne 3000 udhaar chukta kiya');
    assert.equal(result.intent, 'record');
    assert.equal(result.transaction?.type, 'udhaar_repaid');
  });

  it('bare "udhaar" should still be detected as udhaar_given', () => {
    const result = parseCommand('ramesh ko 500 udhaar diya');
    assert.equal(result.intent, 'record');
    assert.equal(result.transaction?.type, 'udhaar_given');
  });

  it('TYPE_KEYWORDS: udhaar_repaid comes before udhaar_given', () => {
    const repaidIdx = TYPE_KEYWORDS.findIndex((k) => k.type === 'udhaar_repaid');
    const givenIdx = TYPE_KEYWORDS.findIndex((k) => k.type === 'udhaar_given');
    assert.ok(repaidIdx < givenIdx, 'udhaar_repaid must come before udhaar_given in TYPE_KEYWORDS');
  });
});

describe('Regression: Receipt vocabulary', () => {
  it('"mila" should be detected as receipt', () => {
    const result = parseCommand('5000 mila');
    assert.equal(result.intent, 'record');
    assert.equal(result.transaction?.type, 'receipt');
    assert.equal(result.transaction?.amount, 5000);
  });

  it('"mile" should be detected as receipt', () => {
    const result = parseCommand('3000 mile');
    assert.equal(result.intent, 'record');
    assert.equal(result.transaction?.type, 'receipt');
  });

  it('"receive hue" should be detected as receipt', () => {
    const result = parseCommand('2000 receive hue');
    assert.equal(result.intent, 'record');
    assert.equal(result.transaction?.type, 'receipt');
  });

  it('"payment mila" should be detected as receipt', () => {
    const result = parseCommand('4000 payment mila');
    assert.equal(result.intent, 'record');
    assert.equal(result.transaction?.type, 'receipt');
  });
});

describe('Regression: Hindi number recognition', () => {
  it('"hazaar" alone should be recognized as 1000', () => {
    assert.equal(extractAmount('hazaar'), 1000);
  });

  it('"hazar" alone should be recognized as 1000', () => {
    assert.equal(extractAmount('hazar'), 1000);
  });

  it('"saadhe paanch hazaar" should be 5500', () => {
    assert.equal(extractAmount('saadhe paanch hazaar'), 5500);
  });

  it('"saadhe paanch hazar" should be 5500 (alternate spelling)', () => {
    assert.equal(extractAmount('saadhe paanch hazar'), 5500);
  });

  it('"dedh hazaar" should be 1500', () => {
    assert.equal(extractAmount('dedh hazaar'), 1500);
  });

  it('"dedh hazar" should be 1500 (alternate spelling)', () => {
    assert.equal(extractAmount('dedh hazar'), 1500);
  });

  it('"lakh" alone should be 100000', () => {
    assert.equal(extractAmount('lakh'), 100000);
  });

  it('"paanch hazaar" should be 5000', () => {
    assert.equal(extractAmount('paanch hazaar'), 5000);
  });

  it('"saath hazaar" should be 60000', () => {
    assert.equal(extractAmount('saath hazaar'), 60000);
  });
});

describe('Regression: Confirm keywords — bare "karo" removed', () => {
  it('CONFIRM_KEYWORDS should not contain bare "karo"', () => {
    // "karo" alone could cause false confirms from noise
    const { CONFIRM_KEYWORDS } = require('../lib/parser/vocabulary');
    assert.ok(!CONFIRM_KEYWORDS.includes('karo'), 'bare "karo" should not be a confirm keyword');
  });

  it('"save karo" should still confirm', () => {
    const result = parseCommand('save karo');
    assert.equal(result.intent, 'confirm');
  });

  it('"save kar do" should still confirm', () => {
    const result = parseCommand('save kar do');
    assert.equal(result.intent, 'confirm');
  });

  it('"haan" should still confirm', () => {
    const result = parseCommand('haan');
    assert.equal(result.intent, 'confirm');
  });
});

describe('Regression: Udhaar party name extraction', () => {
  it('"Ramesh ko 500 udhaar diya" should extract partyName Ramesh', () => {
    const result = parseCommand('Ramesh ko 500 udhaar diya');
    assert.equal(result.transaction?.partyName, 'Ramesh');
    assert.equal(result.transaction?.type, 'udhaar_given');
  });

  it('"Ramesh ne 3000 udhaar wapas kiya" should extract partyName Ramesh', () => {
    const result = parseCommand('Ramesh ne 3000 udhaar wapas kiya');
    assert.equal(result.transaction?.partyName, 'Ramesh');
    assert.equal(result.transaction?.type, 'udhaar_repaid');
  });
});

describe('Regression: Complete daily summary', () => {
  it('todaySummary should include all transaction types', () => {
    const data: SummaryData = {
      sales: 5000,
      purchases: 2000,
      expenses: 500,
      receipts: 1000,
      supplierPayments: 800,
      totalUdhaar: 3000,
    };
    const resp = todaySummary(data);
    assert.ok(resp.text.includes('5000'), 'summary should include sales');
    assert.ok(resp.text.includes('2000'), 'summary should include purchases');
    assert.ok(resp.text.includes('500'), 'summary should include expenses');
    assert.ok(resp.text.includes('1000'), 'summary should include receipts');
    assert.ok(resp.text.includes('800'), 'summary should include supplier payments');
    assert.ok(resp.text.includes('3000'), 'summary should include total udhaar');
  });

  it('todaySummary should handle zero transactions gracefully', () => {
    const data: SummaryData = {
      sales: 0,
      purchases: 0,
      expenses: 0,
      receipts: 0,
      supplierPayments: 0,
      totalUdhaar: 0,
    };
    const resp = todaySummary(data);
    assert.ok(resp.text.includes('koi transaction nahi'), 'should say no transactions');
  });

  it('todaySummary speech should include Devanagari text', () => {
    const data: SummaryData = {
      sales: 5000,
      purchases: 0,
      expenses: 0,
      receipts: 0,
      supplierPayments: 0,
      totalUdhaar: 2000,
    };
    const resp = todaySummary(data);
    assert.ok(resp.speech.includes('बिक्री'), 'speech should include Hindi for sales');
    assert.ok(resp.speech.includes('उधार'), 'speech should include Hindi for udhaar');
  });
});

describe('Regression: Udhaar confirmation templates', () => {
  it('udhaar_given confirmation should mention customer name prominently', () => {
    const resp = confirmTransaction('udhaar_given', 500, 'Ramesh');
    assert.ok(resp.text.includes('Ramesh'), 'udhaar confirmation should mention party name');
    assert.ok(resp.text.includes('udhaar'), 'should mention udhaar');
  });

  it('udhaar_repaid confirmation should mention customer name', () => {
    const resp = confirmTransaction('udhaar_repaid', 3000, 'Suresh');
    assert.ok(resp.text.includes('Suresh'), 'repaid confirmation should mention party name');
    assert.ok(resp.text.includes('wapas'), 'should mention wapas');
  });
});

describe('Regression: Missing party name template', () => {
  it('missingPartyName for udhaar_given should ask for name', () => {
    const resp = missingPartyName('udhaar_given');
    assert.ok(resp.text.includes('naam'), 'should ask for name');
    assert.ok(resp.text.includes('udhaar'), 'should mention udhaar');
  });

  it('missingPartyName for udhaar_repaid should ask who repaid', () => {
    const resp = missingPartyName('udhaar_repaid');
    assert.ok(resp.text.includes('udhaar'), 'should mention udhaar');
  });
});

it('asks for a repeat when Chrome gives a time-like number transcript', () => {
  assert.equal(parseCommand('5:3000 रुपये की बिक्री').transaction?.amountAmbiguous, true);
  assert.equal(parseCommand('५:३००० रुपये').correctionAmbiguous, true);
});

it('parses Marathi numbers with transaction vocabulary', () => {
  for (const [transcript, type, amount] of [
    ['आज साडे पाच हजार रुपये विक्री झाली', 'sale', 5500],
    ['आज दीड हजार रुपये खरेदी केली', 'purchase', 1500],
    ['पाचशे रुपये उधारी परत मिळाली', 'udhaar_repaid', 500],
  ] as const) {
    const result = parseCommand(transcript);
    assert.equal(result.transaction?.type, type);
    assert.equal(result.transaction?.amount, amount);
  }
});

it('defaults contextual credit variants to Udhaar Given and retains the amount', () => {
  for (const transcript of [
    'ढाई हजार रुपए की उधर', 'ढाई हजार रुपये का ऊधार', 'dhai hazaar rupaye ka udar',
    'dhai hazaar udhar', '2500 udhaar',
  ]) {
    const result = parseCommand(transcript);
    assert.equal(result.transaction?.type, 'udhaar_given', transcript);
    assert.equal(result.transaction?.amount, 2500, transcript);
  }
  assert.equal(parseCommand('वह उधर गया').intent, 'unknown');
  assert.equal(parseCommand('500 रुपये उधर भेजो').creditDirectionUnclear, undefined);
  assert.equal(parseCommand('ढाई हजार रुपए की उधर दिए').transaction?.type, 'udhaar_given');
  assert.equal(parseCommand('ढाई हजार रुपए की उधर वापस मिली').transaction?.type, 'udhaar_repaid');
});

it('matches common Hindi transaction transcript variants by category', () => {
  for (const [transcript, type] of [
    ['500 रुपए की बिकरी', 'sale'],
    ['500 रुपए की खरिदी', 'purchase'],
    ['500 रुपए का खरचा', 'expense'],
    ['500 रुपए पेमेंट मिला', 'receipt'],
    ['500 रुपए सप्लायर पेमेंट', 'supplier_payment'],
    ['500 rupaye udar diye', 'udhaar_given'],
    ['500 rupaye udar wapis mile', 'udhaar_repaid'],
  ]) {
    const result = parseCommand(transcript);
    assert.equal(result.transaction?.type, type, transcript);
    assert.equal(result.transaction?.amount, 500, transcript);
  }
});

it('preserves Indian denominations across Hindi, English and mixed numeric transcripts', () => {
  const cases = [
    [1500, 'ek hazaar paanch sau', 'एक हजार पाँच सौ', 'one thousand five hundred', '1 हजार 5 सौ'],
    [2500, 'do hazaar paanch sau', 'दो हजार पाँच सौ', 'two thousand five hundred', '2 हजार ५ सौ'],
    [3500, 'teen hazaar paanch sau', 'तीन हजार पाँच सौ', 'three thousand five hundred', '3 हजार 5 सौ'],
    [4500, 'chaar hazaar paanch sau', 'चार हजार पाँच सौ', 'four thousand five hundred', '४ hazaar 5 sau'],
    [5500, 'paanch hazaar paanch sau', 'पाँच हजार पाँच सौ', 'five thousand five hundred', '5 हजार ५ सौ'],
    [2500, 'dhai hazaar', 'ढाई हजार', '2.5 thousand'],
    [1500, 'dedh hazaar', 'डेढ़ हजार', '1.5 thousand'],
    [3500, 'saadhe teen hazaar', 'साढ़े तीन हज़ार', 'साढ़े 3 हजार', '3.5 thousand'],
    [31500, 'iktees hazaar paanch sau', 'इकतीस हजार पाँच सौ', 'thirty one thousand five hundred', '31 हजार 5 सौ'],
    [200500, 'do lakh paanch sau', 'दो लाख पाँच सौ', 'two lakh five hundred', '2 लाख 5 सौ'],
  ] as const;
  for (const [expected, ...forms] of cases) {
    for (const form of forms) assert.equal(extractAmount(form), expected, form);
  }
});

it('rejects split numbers, combined coefficients and repeated or ascending scales', () => {
  for (const transcript of [
    'do teen hazaar paanch sau', 'तीन एक हजार पाँच सौ',
    'दो हजार और फिर पाँच', 'do hazaar paanch lakh', 'do hazaar teen hazaar',
    'दो हजार पचास सौ', '5:3000',
  ]) {
    assert.equal(extractAmount(transcript), null, transcript);
    assert.equal(parseCommand(`${transcript} रुपये की बिक्री`).transaction?.amountAmbiguous, true, transcript);
  }
});

it('defaults ordinary Udhaar commands and keeps repayment and borrowing distinct', () => {
  for (const transcript of [
    'Udhaar', 'Udhaar diya', 'Udhaar diye', 'rupaye ka udhaar', 'Naya udhaar',
    'Udhaar likh do', 'Udhaar ki entry karo', '500 rupaye udhar', 'नया उधार लिख दो',
  ]) assert.equal(parseCommand(transcript).transaction?.type, 'udhaar_given', transcript);

  for (const transcript of [
    'Udhaar wapas mila', 'Udhaar ki wapsi', 'Paise wapas aaye',
    'Ramesh ne 2500 udhaar chukaya', 'रमेश ने ढाई हजार रुपये उधार जमा किया',
  ]) assert.equal(parseCommand(transcript).transaction?.type, 'udhaar_repaid', transcript);

  for (const transcript of ['Maine Ramesh se 2500 udhaar liya', 'मैंने 2500 रुपये उधार चुकाया', 'मुझे 2500 रुपये उधार मिला']) {
    assert.equal(parseCommand(transcript).intent, 'unsupported_credit', transcript);
  }
  for (const transcript of ['2500 udhaar chukaya', '2500 udhaar jama kiya', 'नया उधार वापस मिला']) {
    assert.equal(parseCommand(transcript).creditDirectionUnclear, true, transcript);
  }
  assert.equal(parseCommand('2500 rupaye udhaar pe kharidi').intent, 'clarify_type');
});

it('recognizes amount-free categories and complete transaction commands in Hindi and Hinglish', () => {
  for (const [type, labels, commands] of [
    ['sale', ['Sales', 'बिक्री'], ['Aaj 3000 rupaye ki bikri hui', 'आज 3000 रुपए की सेल हुई']],
    ['purchase', ['Purchase', 'खरीदी'], ['Aaj 3000 rupaye ki kharidi hui', 'आज 3000 रुपए की परचेज हुई']],
    ['expense', ['Expense', 'खर्च'], ['Aaj 3000 rupaye kharcha hua', 'आज 3000 रुपए का एक्सपेंस हुआ']],
    ['receipt', ['Receipt entry', 'रिसीट एंट्री'], ['Aaj 3000 rupaye advance mile', 'आज 3000 रुपए एडवांस मिले']],
    ['supplier_payment', ['Supplier Payment', 'सप्लायर भुगतान'], ['Aaj supplier ko 3000 rupaye diye', 'आज सप्लायर को 3000 रुपए दिए']],
    ['udhaar_given', ['Udhaar Given', 'उधार दिया'], ['Ramesh ko 3000 rupaye udhaar diye', 'रमेश के नाम पर 3000 रुपए का उधार']],
    ['udhaar_repaid', ['Udhaar Repaid', 'उधार वापसी'], ['Ramesh se 3000 rupaye udhaar wapas mile', 'रमेश से 3000 रुपए उधार वापस मिले']],
  ] as const) {
    for (const label of labels) assert.equal(parseCommand(label).transaction?.type, type, label);
    for (const command of commands) {
      assert.equal(parseCommand(command).transaction?.type, type, command);
      assert.equal(parseCommand(command).transaction?.amount, 3000, command);
    }
  }
});

it('recognizes receipt wording and preserves explicit credit repayment priority', () => {
  for (const phrase of [
    'Advance payment mila', 'Advance mila', 'Payment receive hua', 'Paise prapt hue', 'Rashi prapt hui',
    'पेमेंट रिसीव हुआ', 'एडवांस पेमेंट मिला', 'अग्रिम भुगतान मिला', 'पैसे प्राप्त हुए', 'राशि प्राप्त हुई',
  ]) assert.equal(parseCommand(`Aaj 3000 rupaye ${phrase}`).transaction?.type, 'receipt', phrase);
  assert.equal(parseCommand('रमेश से 3000 रुपए उधार वापस मिले, पेमेंट रिसीव हुआ').transaction?.type, 'udhaar_repaid');
  for (const phrase of ['Aaj 3000 payment', 'रमेश के नाम पर 3000 रुपए का पेमेंट']) {
    const draft = parseCommand(phrase);
    assert.equal(draft.intent, 'clarify_type');
    assert.equal(draft.amount, 3000);
  }
});
