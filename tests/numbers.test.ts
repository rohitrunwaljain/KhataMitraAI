import { extractAmount, convertDevanagariDigits } from '../lib/parser/numbers';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEqual(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${label}: expected ${e}, got ${a}`);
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

console.log('\n=== Number Normalizer Tests ===\n');

test('Devanagari digits: ५००० → 5000', () => {
  assertEqual(convertDevanagariDigits('५०००'), '5000', 'Devanagari 5000');
});

test('Devanagari digits: १२३४ → 1234', () => {
  assertEqual(convertDevanagariDigits('१२३४'), '1234', 'Devanagari 1234');
});

test('Plain digits: "5000" → 5000', () => {
  assertEqual(extractAmount('5000'), 5000, 'plain 5000');
});

test('With currency symbol: "₹5000" → 5000', () => {
  assertEqual(extractAmount('₹5000'), 5000, 'rupee symbol');
});

test('With commas: "5,500" → 5500', () => {
  assertEqual(extractAmount('5,500'), 5500, 'comma formatting');
});

test('With "rupaye": "5000 rupaye" → 5000', () => {
  assertEqual(extractAmount('5000 rupaye'), 5000, 'rupaye suffix');
});

test('Devanagari digits: "५००० रुपये" → 5000', () => {
  assertEqual(extractAmount('५००० रुपये'), 5000, 'Devanagari with rupaye');
});

test('Spoken: "paanch hazaar" → 5000', () => {
  assertEqual(extractAmount('paanch hazaar'), 5000, 'paanch hazaar');
});

test('Spoken: "paanch hazar" → 5000', () => {
  assertEqual(extractAmount('paanch hazar'), 5000, 'paanch hazar alt');
});

test('Spoken: "saadhe paanch hazaar" → 5500', () => {
  assertEqual(extractAmount('saadhe paanch hazaar'), 5500, 'saadhe paanch hazaar');
});

test('Spoken: "saadhe paanch" requires a scale', () => {
  assertEqual(extractAmount('saadhe paanch'), null, 'requires scale');
});

test('Spoken: "dedh hazaar" → 1500', () => {
  assertEqual(extractAmount('dedh hazaar'), 1500, 'dedh hazaar');
});

test('Spoken: "dhai hazaar" → 2500', () => {
  assertEqual(extractAmount('dhai hazaar'), 2500, 'dhai hazaar');
});

test('Spoken: "dedh" requires a scale', () => {
  assertEqual(extractAmount('dedh'), null, 'requires scale');
});

test('Spoken: "dhai" requires a scale', () => {
  assertEqual(extractAmount('dhai'), null, 'requires scale');
});

test('Spoken: "ek lakh" → 100000', () => {
  assertEqual(extractAmount('ek lakh'), 100000, 'ek lakh');
});

test('Spoken: "do lakh" → 200000', () => {
  assertEqual(extractAmount('do lakh'), 200000, 'do lakh');
});

test('Spoken: "do hazaar" → 2000', () => {
  assertEqual(extractAmount('do hazaar'), 2000, 'do hazaar');
});

test('Spoken: "teen hazaar" → 3000', () => {
  assertEqual(extractAmount('teen hazaar'), 3000, 'teen hazaar');
});

test('Spoken: "char hazaar" → 4000', () => {
  assertEqual(extractAmount('char hazaar'), 4000, 'char hazaar');
});

test('Spoken: "das hazaar" → 10000', () => {
  assertEqual(extractAmount('das hazaar'), 10000, 'das hazaar');
});

test('Spoken: "bees hazaar" → 20000', () => {
  assertEqual(extractAmount('bees hazaar'), 20000, 'bees hazaar');
});

test('In sentence: "aaj 5000 rupaye ki bikri hui" → 5000', () => {
  assertEqual(extractAmount('aaj 5000 rupaye ki bikri hui'), 5000, 'in sentence');
});

test('In sentence: "aaj paanch hazaar ki bikri" → 5000', () => {
  assertEqual(extractAmount('aaj paanch hazaar ki bikri'), 5000, 'spoken in sentence');
});

test('No amount: "aaj ki bikri hui" → null', () => {
  assertEqual(extractAmount('aaj ki bikri hui'), null, 'no amount');
});

test('Empty string → null', () => {
  assertEqual(extractAmount(''), null, 'empty');
});

test('Mixed: "5500 rupaye" → 5500', () => {
  assertEqual(extractAmount('5500 rupaye'), 5500, '5500 rupaye');
});

test('Rs prefix: "Rs 5000" → 5000', () => {
  assertEqual(extractAmount('Rs 5000'), 5000, 'Rs prefix');
});

console.log(`\n${passed} passed, ${failed} failed out of ${passed + failed} tests\n`);

if (failed > 0) {
  process.exit(1);
}
