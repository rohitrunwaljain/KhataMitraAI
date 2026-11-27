import type { TransactionType, PaymentMethod } from '../types';
import { extractAmount, extractAmountDetailed, convertDevanagariDigits } from './numbers';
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
  query?: {
    type: 'today_sales' | 'today_expenses' | 'today_summary' | 'party_balance' | 'today_total';
    partyName?: string;
  };
  raw: string;
}

const QUERY_WORDS = ['batao', 'kitna', 'kitni', 'kaisa', 'kaisi', 'bata', 'kitne', 'कितना', 'कितनी', 'कितने', 'बताओ', 'बता'];

function normalize(text: string): string {
  return convertDevanagariDigits(text.toLowerCase().trim());
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsAny(text: string, keywords: string[]): boolean {
  return keywords.some((kw) => {
    if (kw.includes(' ')) {
      return text.includes(kw);
    }
    return new RegExp(`\\b${escapeRegex(kw)}\\b`).test(text);
  });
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
  const stopWords = ['aaj', 'supplier', 'vendor', 'kal', 'jo', 'ne', 'ko', 'se', 'ka', 'ke'];

  const patterns = [
    /\b([a-zA-Z]+)\s+ko\b/,
    /\b([a-zA-Z]+)\s+ne\b/,
    /\b([a-zA-Z]+)\s+se\b/,
    /\b([a-zA-Z]+)\s+ke\s+udhaar\b/,
    /\b([a-zA-Z]+)\s+(?:ka|ke|ne)\s+(?:udhaar|udhar|wapas)/,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const name = match[1];
      if (!stopWords.includes(name.toLowerCase()) && name.length > 1) {
        return name.charAt(0).toUpperCase() + name.slice(1);
      }
    }
  }

  // Devanagari name pattern
  const devPattern = /\b([\u0900-\u097F]+)\s+को\b/;
  const devMatch = text.match(devPattern);
  if (devMatch) {
    return devMatch[1];
  }

  return undefined;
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
  const partyMatch = text.match(/\b([a-zA-Z]+)\s+(?:ka|ke)\s+(?:udhaar|udhar|baaki|baki|outstanding)/);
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

  if (!normalized) {
    return { intent: 'unknown', raw };
  }

  const wordCount = normalized.split(/\s+/).length;
  const txType = detectTransactionType(normalized);
  const amountDetail = safeExtractAmountDetailed(normalized, wordCount);
  const amount = amountDetail?.amount ?? null;
  const isQuery = hasQueryWord(normalized);

  // 1. QUERY: If query words are present and no amount, treat as query
  //    (e.g., "aaj ki bikri kitni hui?" — has "bikri" but also "kitni")
  if (isQuery && amount === null) {
    const query = detectQuery(normalized);
    if (query) {
      return { intent: 'query', query, raw };
    }
  }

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

  // 3. CORRECTION: "nahi" + amount, or bare amount (in context of pending tx)
  if (containsAny(normalized, CANCEL_KEYWORDS) && amount !== null && amount > 0) {
    return { intent: 'correct', correctedAmount: amount, raw };
  }

  // Bare amount with no type → correction (in context of pending tx)
  if (amount !== null && amount > 0 && wordCount <= 4) {
    return { intent: 'correct', correctedAmount: amount, raw };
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

function buildDescription(type: TransactionType, amount: number, text: string): string {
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
