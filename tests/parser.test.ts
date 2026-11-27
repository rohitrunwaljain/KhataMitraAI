import { parseCommand } from '../lib/parser/parseCommand';

function assertEqual(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${label}: expected ${e}, got ${a}`);
  }
}

function assertTrue(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}: ${(err as Error).message}`);
  }
}

console.log('\n=== Command Parser Tests ===\n');

test('Sale: "aaj 5000 rupaye ki bikri hui" → record/sale/5000', () => {
  const result = parseCommand('aaj 5000 rupaye ki bikri hui');
  assertEqual(result.intent, 'record', 'intent');
  assertTrue(!!result.transaction, 'has transaction');
  assertEqual(result.transaction!.type, 'sale', 'type');
  assertEqual(result.transaction!.amount, 5000, 'amount');
});

test('Sale spoken: "aaj paanch hazaar ki bikri" → record/sale/5000', () => {
  const result = parseCommand('aaj paanch hazaar ki bikri');
  assertEqual(result.intent, 'record', 'intent');
  assertEqual(result.transaction!.type, 'sale', 'type');
  assertEqual(result.transaction!.amount, 5000, 'amount');
});

test('Purchase: "2000 ka kharid" → record/purchase/2000', () => {
  const result = parseCommand('2000 ka kharid');
  assertEqual(result.intent, 'record', 'intent');
  assertEqual(result.transaction!.type, 'purchase', 'type');
  assertEqual(result.transaction!.amount, 2000, 'amount');
});

test('Expense: "300 rupaye kharcha hua" → record/expense/300', () => {
  const result = parseCommand('300 rupaye kharcha hua');
  assertEqual(result.intent, 'record', 'intent');
  assertEqual(result.transaction!.type, 'expense', 'type');
  assertEqual(result.transaction!.amount, 300, 'amount');
});

test('Supplier payment: "2000 supplier ko diye" → record/supplier_payment/2000', () => {
  const result = parseCommand('2000 supplier ko diye');
  assertEqual(result.intent, 'record', 'intent');
  assertEqual(result.transaction!.type, 'supplier_payment', 'type');
  assertEqual(result.transaction!.amount, 2000, 'amount');
});

test('Udhaar given: "Ramesh ko 800 rupaye ka udhaar diya" → record/udhaar_given/800', () => {
  const result = parseCommand('Ramesh ko 800 rupaye ka udhaar diya');
  assertEqual(result.intent, 'record', 'intent');
  assertEqual(result.transaction!.type, 'udhaar_given', 'type');
  assertEqual(result.transaction!.amount, 800, 'amount');
  assertEqual(result.transaction!.partyName, 'Ramesh', 'party name');
});

test('Udhaar repaid: "Ramesh ne 300 rupaye wapas diye" → record/udhaar_repaid/300', () => {
  const result = parseCommand('Ramesh ne 300 rupaye wapas diye');
  assertEqual(result.intent, 'record', 'intent');
  assertEqual(result.transaction!.type, 'udhaar_repaid', 'type');
  assertEqual(result.transaction!.amount, 300, 'amount');
});

test('Confirm: "haan" → confirm', () => {
  const result = parseCommand('haan');
  assertEqual(result.intent, 'confirm', 'intent');
});

test('Confirm: "haan save karo" → confirm', () => {
  const result = parseCommand('haan save karo');
  assertEqual(result.intent, 'confirm', 'intent');
});

test('Confirm: "save kar do" → confirm', () => {
  const result = parseCommand('save kar do');
  assertEqual(result.intent, 'confirm', 'intent');
});

test('Cancel: "nahi" → cancel', () => {
  const result = parseCommand('nahi');
  assertEqual(result.intent, 'cancel', 'intent');
});

test('Cancel: "cancel karo" → cancel', () => {
  const result = parseCommand('cancel karo');
  assertEqual(result.intent, 'cancel', 'intent');
});

test('Correction: "nahi 5500 rupaye" → correct/5500', () => {
  const result = parseCommand('nahi 5500 rupaye');
  assertEqual(result.intent, 'correct', 'intent');
  assertEqual(result.correctedAmount, 5500, 'corrected amount');
});

test('Correction: "nahi saadhe paanch hazaar" → correct/5500', () => {
  const result = parseCommand('nahi saadhe paanch hazaar');
  assertEqual(result.intent, 'correct', 'intent');
  assertEqual(result.correctedAmount, 5500, 'corrected amount spoken');
});

test('Bare amount as correction: "5500" → correct/5500', () => {
  const result = parseCommand('5500');
  assertEqual(result.intent, 'correct', 'intent');
  assertEqual(result.correctedAmount, 5500, 'bare amount');
});

test('Query: "aaj ki bikri kitni hui" → query/today_sales', () => {
  const result = parseCommand('aaj ki bikri kitni hui');
  assertEqual(result.intent, 'query', 'intent');
  assertEqual(result.query!.type, 'today_sales', 'query type');
});

test('Query: "aaj ka kharcha batao" → query/today_expenses', () => {
  const result = parseCommand('aaj ka kharcha batao');
  assertEqual(result.intent, 'query', 'intent');
  assertEqual(result.query!.type, 'today_expenses', 'query type');
});

test('Query: "aaj ka hisaab batao" → query/today_summary', () => {
  const result = parseCommand('aaj ka hisaab batao');
  assertEqual(result.intent, 'query', 'intent');
  assertEqual(result.query!.type, 'today_summary', 'query type');
});

test('Query: "Ramesh ka udhaar kitna baaki" → query/party_balance/Ramesh', () => {
  const result = parseCommand('Ramesh ka udhaar kitna baaki hai');
  assertEqual(result.intent, 'query', 'intent');
  assertEqual(result.query!.type, 'party_balance', 'query type');
  assertEqual(result.query!.partyName, 'Ramesh', 'party name');
});

test('Unknown: "kya kar rahe ho" → unknown', () => {
  const result = parseCommand('kya kar rahe ho');
  assertEqual(result.intent, 'unknown', 'intent');
});

test('Devanagari sale: "आज ५००० रुपये की बिक्री" → record/sale/5000', () => {
  const result = parseCommand('आज ५००० रुपये की बिक्री');
  assertEqual(result.intent, 'record', 'intent');
  assertEqual(result.transaction!.type, 'sale', 'type');
  assertEqual(result.transaction!.amount, 5000, 'amount');
});

test('Missing amount: "aaj bikri hui" → record with amount 0', () => {
  const result = parseCommand('aaj bikri hui');
  assertEqual(result.intent, 'record', 'intent');
  assertEqual(result.transaction!.type, 'sale', 'type');
  assertEqual(result.transaction!.amount, 0, 'amount should be 0');
});

test('Receipt: "5000 ki rasid" → record/receipt/5000', () => {
  const result = parseCommand('5000 ki rasid');
  assertEqual(result.intent, 'record', 'intent');
  assertEqual(result.transaction!.type, 'receipt', 'type');
  assertEqual(result.transaction!.amount, 5000, 'amount');
});

test('UPI payment method detected', () => {
  const result = parseCommand('5000 ki bikri upi se');
  assertEqual(result.transaction!.paymentMethod, 'upi', 'payment method');
});

test('Cash payment method detected', () => {
  const result = parseCommand('5000 ki bikri cash me');
  assertEqual(result.transaction!.paymentMethod, 'cash', 'payment method');
});

console.log(`\n${passed} passed, ${failed} failed out of ${passed + failed} tests\n`);

if (failed > 0) {
  process.exit(1);
}
