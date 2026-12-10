import { hasNameChoice } from '../voice/customerName';
import { goalQuestion, insightQuestion, healthPeriod, parseKhata, type KhataQuery } from './khata';
import type { TransactionType, PaymentMethod } from '../types';
import { extractAmount, extractAmountDetailed, convertDevanagariDigits, isAmountReply, stripAmountCorrection } from './numbers';
import {
  TYPE_KEYWORDS,
  CONFIRM_KEYWORDS,
  CANCEL_KEYWORDS,
  PAYMENT_METHOD_KEYWORDS,
} from './vocabulary';

export type ParseIntent =
  | 'record'
  | 'confirm'
  | 'cancel'
  | 'correct'
  | 'query'
  | 'repeat_amount'
  | 'unsupported_credit'
  | 'clarify_type'
  | 'unknown';

export interface ParsedTransaction {
  type: TransactionType;
  amount: number;
  description: string;
  partyName?: string;
  paymentMethod?: PaymentMethod;
  /** True if the parsed amount could have multiple interpretations */
  amountAmbiguous?: boolean;
  /** Human-readable alternatives if ambiguous */
  amountAlternatives?: string[];
}

export interface ParseResult {
  intent: ParseIntent;
  transaction?: ParsedTransaction;
  correctedAmount?: number;
  amount?: number;
  creditDirectionUnclear?: boolean;
  partyName?: string;
  paymentMethod?: PaymentMethod;
  correctionAmbiguous?: boolean;
  query?: {
    type: 'today_sales' | 'today_expenses' | 'today_summary' | 'party_balance' | 'today_total' | 'khata' | 'business_health' | 'business_insights' | 'sales_goals';
    goalPeriod?: ReturnType<typeof goalQuestion>;
    period?: KhataQuery['period'];
    insight?: KhataQuery;
    partyName?: string;
  };
  raw: string;
}

const QUERY_WORDS = ['batao', 'kitna', 'kitni', 'kaisa', 'kaisi', 'bata', 'kitne', 'कितना', 'कितनी', 'कितने', 'बताओ', 'बता'];

export function normalize(text: string): string {
  return convertDevanagariDigits(text.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' '));
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) =>
    new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])${escapeRegex(keyword)}(?=$|[^\\p{L}\\p{M}\\p{N}])`, 'u').test(text),
  );
}

function containsAnyDevanagari(text: string, keywords: string[]): boolean {
  return keywords.some((kw) => text.includes(kw));
}

function detectTransactionType(text: string): TransactionType | null {
  for (const { type, keywords } of TYPE_KEYWORDS) {
    // Use includes for Devanagari (word boundaries don't work), regex for Roman
    if (containsAny(text, keywords.filter((k) => /^[a-z]/i.test(k)))) {
      return type;
    }
    if (containsAnyDevanagari(text, keywords.filter((k) => !/^[a-z]/i.test(k)))) {
      return type;
    }
  }
  return null;
}

function detectPaymentMethod(text: string): PaymentMethod | undefined {
  for (const { method, keywords } of PAYMENT_METHOD_KEYWORDS) {
    if (containsAny(text, keywords.filter((k) => /^[a-z]/i.test(k)))) {
      return method;
    }
    if (containsAnyDevanagari(text, keywords.filter((k) => !/^[a-z]/i.test(k)))) {
      return method;
    }
  }
  return undefined;
}

function hasQueryWord(text: string): boolean {
  if (containsAny(text, QUERY_WORDS.filter((k) => /^[a-z]/i.test(k)))) return true;
  if (containsAnyDevanagari(text, QUERY_WORDS.filter((k) => !/^[a-z]/i.test(k)))) return true;
  return false;
}

/**
 * Extract a party name from the text.
 */
function extractPartyName(text: string): string | undefined {
  const match = text.match(/(?:^|\s)((?:[\p{L}\p{M}'’-]+ ){0,3}[\p{L}\p{M}'’-]+) (?:ko|ne|se|ke naam par|को|ने|से|के नाम पर)(?=$|[\s।,.?!])/u)
    ?? text.match(/(?:^|\s)((?:[\p{L}\p{M}'’-]+ ){0,3}[\p{L}\p{M}'’-]+?) ?च्या नावावर(?=$|[\s।,.?!])/u)
    ?? text.match(/^((?:[\p{L}\p{M}'’-]+ ){0,3}[\p{L}\p{M}'’-]+) (?:repaid|paid back)(?: |$)/u);
  if (!match || hasNameChoice(match[1])) return undefined;
  const words = match[1].split(' ');
  while (words.length && /^(?:aaj|kal|customer|supplier|vendor|आज|कल|सप्लायर)$/u.test(words[0])) words.shift();
  if (words.some((word) => extractAmount(word) !== null)) return undefined;
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ') || undefined;
}

/**
 * Detect query intent. Called when query words are present,
 * even if transaction type keywords are also present.
 */
function detectQuery(text: string): ParseResult['query'] {
  const hasToday = containsAny(text, ['aaj', 'today']) || containsAnyDevanagari(text, ['आज']);
  const hasQuery = hasQueryWord(text);

  if (!hasQuery && !hasToday) return undefined;

  // "aaj ki bikri kitni hui" / "aaj ki bikri batao" → today_sales
  if ((containsAny(text, ['bikri', 'sales']) || containsAnyDevanagari(text, ['बिक्री'])) && hasToday && hasQuery) {
    return { type: 'today_sales' };
  }

  // "aaj ka kharcha batao" → today_expenses
  if ((containsAny(text, ['kharch', 'kharcha', 'expense']) || containsAnyDevanagari(text, ['खर्च'])) && hasToday && hasQuery) {
    return { type: 'today_expenses' };
  }

  // "aaj ka hisaab batao" → today_summary
  if ((containsAny(text, ['hisab', 'hisaab']) || containsAnyDevanagari(text, ['हिसाब'])) && hasToday) {
    return { type: 'today_summary' };
  }

  // "aaj ka total" / "aaj ka poora" → today_summary
  if ((containsAny(text, ['total', 'poora']) || containsAnyDevanagari(text, ['पूरा'])) && hasToday) {
    return { type: 'today_summary' };
  }

  // "Ramesh ka udhaar kitna hai" → party_balance
  const partyMatch = text.match(/^([\p{L}\p{M}'’-]+(?: +[\p{L}\p{M}'’-]+){0,3}) +(?:ka|ke|का|के) +(?:(?:kitna|kitni|कितना|कितनी) +)?(?:udhaar|udhar|baaki|baki|outstanding|उधार|बाकी)/u);
  if (partyMatch) {
    const stopWords = ['aaj', 'supplier', 'vendor', 'kal'];
    if (!stopWords.includes(partyMatch[1].toLowerCase())) {
      return { type: 'party_balance', partyName: partyMatch[1].charAt(0).toUpperCase() + partyMatch[1].slice(1) };
    }
  }

  // "kitna udhaar baaki" / "total udhaar"
  if (containsAny(text, ['udhaar', 'udhar', 'baaki', 'baki']) && hasQuery) {
    return { type: 'today_total' };
  }

  return undefined;
}

/**
 * Extract amount with detail, but return null for known non-amount contexts.
 * "save kar do" should not extract "do" (=2) as an amount.
 */
function safeExtractAmountDetailed(text: string, wordCount: number): { amount: number; ambiguous: boolean; alternatives?: string[] } | null {
  // Don't extract amounts from short confirmation phrases
  if (wordCount <= 4 && containsAny(text, CONFIRM_KEYWORDS)) {
    // Unless there's also a clear numeric amount (digits)
    if (/\d/.test(text)) {
      const detail = extractAmountDetailed(text);
      if (detail) return { amount: detail.value, ambiguous: detail.ambiguous, alternatives: detail.alternatives };
    }
    return null;
  }
  const detail = extractAmountDetailed(text);
  if (detail) return { amount: detail.value, ambiguous: detail.ambiguous, alternatives: detail.alternatives };
  return null;
}

/**
 * Main parser: takes a transcript string and returns a structured parse result.
 *
 * Priority order:
 * 1. Query (if query words present AND no amount → it's a question, not a record)
 * 2. Record (transaction type detected, with or without amount)
 * 3. Correction (nahi + amount, or bare amount)
 * 4. Cancel (nahi, cancel)
 * 5. Confirm (haan, save karo)
 * 6. Unknown
 */
export function parseCommand(text: string): ParseResult {
  const raw = text;
  const normalized = normalize(text);
  const goalPeriod = goalQuestion(normalized);
  if (goalPeriod) return { intent: 'query', query: { type: 'sales_goals', goalPeriod }, raw };
  if (insightQuestion(normalized)) return { intent: 'query', query: { type: 'business_insights' }, raw };
  const period = healthPeriod(normalized);
  if (period) return { intent: 'query', query: { type: 'business_health', period }, raw };

  if (!normalized) {
    return { intent: 'unknown', raw };
  }

  if (/^(?:(?:amount|amont|अमाउंट|रकम) +(?:galat|गलत)(?: +(?:hai|है))?|(?:phir se|फिर से) +(?:amount|अमाउंट|रकम) +(?:likho|लिखो)|(?:amount|अमाउंट|रकम) +(?:change karo|चेंज करो|बदलो))[।.!?]*$/u.test(normalized)) {
    return { intent: 'repeat_amount', raw };
  }
  const correction = stripAmountCorrection(normalized);
  if (correction !== normalized && isAmountReply(correction)) {
    const detail = extractAmountDetailed(correction);
    if (detail) return { intent: 'correct', correctedAmount: detail.value, correctionAmbiguous: detail.ambiguous, raw };
  }

  const wordCount = normalized.split(/\s+/).length;

  const amountDetail = safeExtractAmountDetailed(normalized, wordCount);
  const amount = amountDetail?.amount ?? null;
  const isQuery = hasQueryWord(normalized);

  const insight = amount === null ? parseKhata(normalized) : undefined;
  if (insight) {
    const legacy = insight.period === 'today' ? detectQuery(normalized) : undefined;
    return { intent: 'query', raw, query: { ...legacy, type: legacy?.type ?? 'khata', insight } };
  }

  // 1. QUERY: If query words are present and no amount, treat as query
  //    (e.g., "aaj ki bikri kitni hui?" — has "bikri" but also "kitni")
  if (isQuery && amount === null) {
    const query = detectQuery(normalized);
    if (query) {
      return { intent: 'query', query, raw };
    }
  }

  const currency = normalized.includes('₹') || containsAny(normalized, ['rupees', 'rupee', 'rupaye', 'rupay', 'रुपये', 'रुपए', 'रुपया']);
  const canonical = containsAny(normalized, ['udhaar', 'udhar', 'udar', 'उधार', 'ऊधार', 'उधारी']);
  // “उधर” also means “over there”. Require a currency construction that
  // treats it as a noun, not a command such as “500 रुपये उधर भेजो”.
  const contextual = /(?:^| )(?:(?:रुपये|रुपए|rupees?|rupaye) +(?:के|का|की|ka|ki) +उधर(?=$|[ ।.!?])|(?:रुपये|रुपए|rupees?|rupaye) +उधर[।.!? ]*$)/u.test(normalized);
  const credit = canonical || contextual;
  const incoming = containsAny(normalized, [
    'wapas mila', 'wapas mile', 'wapas mili', 'wapis mila', 'wapis mile', 'vapas mila',
    'wapas aaya', 'wapas aaye', 'wapas aayi', 'वापस मिला', 'वापस मिले', 'वापस मिली',
    'वापस आया', 'वापस आए', 'वापस आये', 'वापिस मिला', 'वापिस मिले', 'परत मिळाली', 'परत मिळाले',
    'repaid', 'paid back', 'ki wapsi', 'ki wapasi', 'की वापसी', 'udhaar wapsi', 'udhar wapsi', 'udhaar wapasi', 'उधार वापसी', 'उधारी वापसी',
  ]);
  const settlement = containsAny(normalized, [
    'wapas', 'wapis', 'vapas', 'वापस', 'वापिस', 'परत', 'wapsi', 'वापसी',
    'chukaya', 'chukta', 'चुकाया', 'चुकता', 'jama', 'जमा',
  ]);
  const borrowing = credit && containsAny(normalized, [
    'liya', 'udhaar liye', 'udhar liye', 'lena', 'लेना', 'लिया', 'उधार लिए', 'घेतले', 'घेतली', 'borrow', 'borrowed', 'udhaar mila', 'udhar mila', 'उधार मिला', 'उधारी मिळाली',
  ]);
  const ownRepayment = settlement && containsAny(normalized, ['maine', 'humne', 'मैंने', 'हमने']);
  const otherType = detectTransactionType(normalized);
  if (borrowing || (settlement && ownRepayment)) return { intent: 'unsupported_credit', raw };
  const newCredit = containsAny(normalized, [
    'naya udhaar', 'naya udhar', 'nayi udhari', 'नया उधार', 'नई उधारी',
  ]);
  const customerSettled = settlement && containsAny(normalized, ['ne', 'ने']) && containsAny(normalized, [
    'kiya', 'किया', 'diya', 'diye', 'दिया', 'दिए', 'दिये', 'chukaya', 'चुकाया',
  ]);
  const differentCategory = otherType === 'purchase' || otherType === 'sale' || otherType === 'expense' || otherType === 'supplier_payment';
  const conflict = containsAny(normalized, ['ya', 'या', 'or', 'nahi', 'nahin', 'नहीं', 'नही', 'not'])
    || (newCredit && (incoming || settlement))
    || (incoming && containsAny(normalized, ['udhaar diya', 'udhaar diye', 'उधार दिया', 'उधार दिए']))
    || differentCategory;
  const financeDetails = {
    amount: !amountDetail?.ambiguous ? amount ?? undefined : undefined,
    partyName: extractPartyName(normalized), paymentMethod: detectPaymentMethod(normalized),
  };
  if (credit && (conflict || (settlement && !incoming && !customerSettled))) {
    return { intent: 'clarify_type', creditDirectionUnclear: !differentCategory, ...financeDetails, raw };
  }
  const moneyReturned = incoming && containsAny(normalized, ['paise', 'paisa', 'money', 'पैसे', 'पैसा']);
  const repayment = incoming || customerSettled;
  const supportedOtherType = otherType === 'udhaar_repaid' && !repayment ? null : otherType;
  const txType = credit ? (repayment ? 'udhaar_repaid' : 'udhaar_given')
    : moneyReturned ? 'udhaar_repaid' : supportedOtherType;

  // 2. RECORD: If a transaction type is detected, this is a recording command
  if (txType) {
    return {
      intent: 'record',
      transaction: {
        type: txType,
        amount: amount ?? 0,
        description: buildDescription(txType, amount ?? 0, normalized),
        partyName: extractPartyName(normalized),
        paymentMethod: detectPaymentMethod(normalized),
        amountAmbiguous: amountDetail?.ambiguous,
        amountAlternatives: amountDetail?.alternatives,
      },
      raw,
    };
  }

  if (!isQuery && amountDetail?.ambiguous) {
    return { intent: 'correct', correctionAmbiguous: true, raw };
  }

  // 3. CORRECTION: "nahi" + amount, or bare amount (in context of pending tx)
  if (containsAny(normalized, CANCEL_KEYWORDS) && amount !== null && amount > 0) {
    return { intent: 'correct', correctedAmount: amount, correctionAmbiguous: amountDetail?.ambiguous, raw };
  }

  const paymentUnspecified = containsAny(normalized, ['payment', 'advance', 'भुगतान', 'पेमेंट', 'एडवांस']);
  if (!isQuery && (currency || paymentUnspecified) && amount && !isAmountReply(normalized)) {
    return { intent: 'clarify_type', ...financeDetails, raw };
  }

  // Amount-only replies can include multiple scales and a currency suffix.
  const currencySuffix = /(?:^| )(?:rupees?|rupaye|rupay|रुपये|रुपए)[।.!]?$/u.test(normalized);
  if (!isQuery && amount !== null && amount > 0 && (wordCount <= 4 || currencySuffix || isAmountReply(normalized))) {
    return { intent: 'correct', correctedAmount: amount, correctionAmbiguous: amountDetail?.ambiguous, raw };
  }

  // 4. CANCEL: "nahi", "cancel karo" — short negative without amount
  if (containsAny(normalized, CANCEL_KEYWORDS) && wordCount <= 4) {
    return { intent: 'cancel', raw };
  }

  // 5. CONFIRM: "haan", "save karo", "save kar do"
  if (containsAny(normalized, CONFIRM_KEYWORDS) && wordCount <= 4) {
    return { intent: 'confirm', raw };
  }

  // 6. QUERY: fallback query check (for queries without explicit query words)
  const query = detectQuery(normalized);
  if (query) {
    return { intent: 'query', query, raw };
  }

  return { intent: 'unknown', raw };
}

export function buildDescription(type: TransactionType, amount: number, text: string): string {
  const typeLabels: Record<TransactionType, string> = {
    sale: 'Bikri',
    purchase: 'Kharid',
    expense: 'Kharcha',
    receipt: 'Rasid',
    supplier_payment: 'Supplier payment',
    udhaar_given: 'Udhaar diya',
    udhaar_repaid: 'Udhaar wapas',
  };
  const party = extractPartyName(text);
  const partyStr = party ? ` - ${party}` : '';
  return `${typeLabels[type]}${partyStr}`;
}
