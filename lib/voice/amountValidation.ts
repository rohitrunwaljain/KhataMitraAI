import { convertDevanagariDigits, describeAmountTokens, extractAmount, isAmountReply } from '../parser/numbers';
import { parseCommand } from '../parser/parseCommand';

export interface InterimAmountCandidate {
  text: string;
  amount: number;
  complete: boolean;
  at: number;
}

export function interimAmountCandidate(text: string): InterimAmountCandidate | undefined {
  const parsed = parseCommand(text);
  const amount = parsed.transaction?.amount ?? parsed.correctedAmount ?? parsed.amount ?? extractAmount(text);
  if (!amount || parsed.transaction?.amountAmbiguous || parsed.correctionAmbiguous) return;
  const { numberWords, numberScales } = describeAmountTokens(text);
  const complete = Boolean(parsed.transaction || parsed.amount)
    || (isAmountReply(text) && numberScales.length > 0 && numberWords.length > 0);
  return { text, amount, complete, at: Date.now() };
}

export function amountVerificationReason(amount: number, raw: string, history: readonly number[], confidence?: number) {
  if (amount >= 100000) return 'Amount is at least ₹1 lakh';
  const tokens = describeAmountTokens(raw);
  if (amount >= 10000 && !tokens.numberScales.length && /\d/.test(convertDevanagariDigits(raw))) {
    return 'Browser returned a five-digit or larger numeric amount without spoken scale words';
  }
  if (confidence !== undefined && confidence > 0 && confidence < 0.45) return 'Browser reported low confidence';
  const samples = history.filter((value) => Number.isFinite(value) && value > 0).slice(0, 30).sort((a, b) => a - b);
  const median = samples[Math.floor(samples.length / 2)];
  if (samples.length >= 5 && amount >= 10000 && amount >= median * 5) return 'Amount is at least five times the recent median for this category';
}

const digits = [
  '0 zero shunya soonya शून्य जीरो ज़ीरो', '1 one ek एक', '2 two do दो', '3 three teen तीन',
  '4 four chaar char चार', '5 five paanch panch पांच पाँच', '6 six chhah che छः छह',
  '7 seven saat सात', '8 eight aath आठ', '9 nine nau नौ',
].flatMap((group, index) => group.split(' ').map((word) => [word.normalize('NFC'), String(index)] as const));
const digitValues = new Map(digits);

export function parseSpokenDigits(text: string): number | undefined {
  const tokens = convertDevanagariDigits(text.normalize('NFC').toLowerCase()).trim().replace(/[.!?]+$/u, '').split(/[\s,।]+/u);
  const values = tokens.map((token) => digitValues.get(token));
  if (values.length < 2 || values.some((value) => value === undefined) || values[0] === '0') return;
  const amount = Number(values.join(''));
  return Number.isSafeInteger(amount) ? amount : undefined;
}
