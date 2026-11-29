/**
 * Hindi/Devanagari and spoken-number to digit normalizer.
 *
 * Generalized multi-unit parser that handles ALL natural ways Indian merchants
 * express the same financial amount — across Hindi (Roman + Devanagari),
 * Hinglish, English, regional pronunciation variants, colloquial
 * fractional expressions (dedh, dhai, saadhe, sawa, paune), and Indian
 * numbering units (sau, hazaar, lakh, crore).
 *
 * The parser accumulates values across multiple scale units in a single
 * phrase: "do hazaar paanch sau" → 2500, "pachis sau" → 2500,
 * "dhai hazaar" → 2500, "two thousand five hundred" → 2500.
 */

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

// ─── Base number words (0–100) ──────────────────────────────────────────────

const HINDI_NUMBER_WORDS: Record<string, number> = {
  // Zero
  shunya: 0, shoonya: 0, sunna: 0,
  // 1–10
  ek: 1, ik: 1,
  do: 2, be: 2,
  teen: 3, tin: 3,
  char: 4, chaar: 4,
  paanch: 5, panch: 5,
  chhah: 6, chah: 6,
  saat: 7, sat: 7,
  aath: 8, ath: 8,
  nau: 9,
  das: 10,
  // 11–20
  gyarah: 11, gyara: 11,
  barah: 12, bara: 12,
  terah: 13, tera: 13,
  chaudar: 14, chauda: 14,
  pandrah: 15, pandra: 15,
  solah: 16, sola: 16,
  satrah: 17, satra: 17,
  atharah: 18, athara: 18,
  unnees: 19, unis: 19,
  bees: 20, bis: 20,
  // 21–30
  ikkees: 21, ikkis: 21,
  bais: 22,
  teis: 23,
  chaubis: 24,
  pachchees: 25, pacchees: 25, pachis: 25,
  chhabbees: 26, chhabbis: 26,
  sattaees: 27, sattais: 27,
  athhaees: 28, atthais: 28,
  untis: 29, untees: 29,
  tees: 30, tis: 30,
  // 31–40
  ikhattis: 31, iktees: 31,
  battis: 32, bater: 32,
  tentis: 33, taintees: 33,
  paintis: 35, pentees: 35,
  chattis: 36,
  untaalees: 39, untaalis: 39, untalis: 39,
  chalees: 40, chaalees: 40, chalis: 40,
  // 41–60
  ikyawan: 51, ikvvan: 51,
  bawan: 52,
  tirpan: 53, tipan: 53,
  chauwan: 54, cauvan: 54,
  pachpan: 55, pacpan: 55,
  chhappan: 56, chhapan: 56,
  satawan: 57, satavan: 57,
  arhawan: 58, ardhavan: 58,
  unsath: 59, unsaath: 59,
  saath: 60, sath: 60,
  // 61–80
  iksath: 61, eksath: 61,
  basath: 62, basat: 62,
  tirsath: 63,
  chaudsath: 64, caudsath: 64,
  paisath: 65, paunsath: 65,
  chhiyasath: 66, chhiyasat: 66,
  sarsath: 67,
  arhsath: 68,
  unhattar: 69, unhatar: 69,
  sattar: 70, satar: 70,
  ikhattar: 71, ekhattar: 71,
  bahattar: 72, bahatar: 72,
  tirhattar: 73, tirhatar: 73,
  chaudattar: 74, cauhattar: 74,
  pachhattar: 75, pachatar: 75,
  chhihattar: 76, chhiattar: 76,
  sathattar: 77, satattar: 77,
  arhatar: 78, arhattar: 78,
  unasi: 79, unassi: 79,
  assi: 80, ashi: 80,
  // 81–100
  ekasi: 81, ekassi: 81,
  bayasi: 82, beyasi: 82,
  tirasi: 83, tirrasi: 83,
  caurasi: 84, chauasi: 84,
  pachasi: 85, pacasi: 85,
  chhiyasi: 86,
  satasi: 87,
  arharsi: 88, athasi: 88,
  nawasi: 89, nabasi: 89,
  nabbe: 90, nabb: 90,
  ikyanve: 91, ekkanve: 91,
  banve: 92, banyanve: 92,
  tiranve: 93, tiryanve: 93,
  cauranve: 94, chauranve: 94,
  pachanve: 95, pancanve: 95,
  chhiyanve: 96, chhiyyanve: 96,
  satranve: 97, santanve: 97,
  arhanve: 98, arhyanve: 98,
  ninnanve: 99, navanve: 99,
  // Additional colloquial/spoken variants
  pachass: 50, pachas: 50,
  paintalees: 45, paintaalis: 45,
  ekalis: 41, ikalis: 41,
  bayalees: 42, bayalis: 42,
  untalees: 49,
  chhalees: 46, chhalis: 46,
  saintalees: 47, saintis: 47,
  atthalis: 48, athalees: 48,
};

// ─── English number words ───────────────────────────────────────────────────

const ENGLISH_NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
};

// English teens/tens compound: "twenty five" → 25
const ENGLISH_TENS: string[] = [
  'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety',
];

// ─── Scale multipliers (Indian numbering system) ───────────────────────────

const MULTIPLIERS: Record<string, number> = {
  hazar: 1000, hazaar: 1000, hazzaar: 1000, hajr: 1000,
  hazaro: 1000, hazaron: 1000,
  lakh: 100000, laakh: 100000, lak: 100000, lac: 100000, lakhs: 100000,
  crore: 10000000, karod: 10000000, karodh: 10000000, crores: 10000000,
};

// English scale words
const ENGLISH_MULTIPLIERS: Record<string, number> = {
  hundred: 100,
  thousand: 1000,
  lakh: 100000,
  crore: 10000000,
  million: 1000000,
  billion: 1000000000,
};

// "sau" = 100 in Hindi — acts as both a base word and a multiplier
const HINDI_HUNDRED_WORDS: Record<string, number> = {
  sau: 100,
  'सौ': 100,
};

// ─── Fractional/compound expressions (dedh, dhai, saadhe, sawa, paune) ────
//
// These are semi-regular: each applies a formula to the next unit.
// We match them as prefix tokens that modify the following scale word.

interface FractionalRule {
  /** Keywords that trigger this rule (Roman Hindi + Devanagari) */
  keywords: string[];
  implicitBase?: number;
  /**
   * Given the base value of the following unit, compute the amount.
   * E.g. saadhe adds 0.5: saadhe paanch hazaar = (5 + 0.5) * 1000 = 5500
   */
  compute: (unitValue: number) => number;
}

const FRACTIONAL_RULES: FractionalRule[] = [
  // Dedh = 1.5 × unit.  "dedh hazaar" = 1500, "dedh sau" = 150
  // compute(1) = 1.5, compute(100) = 150, compute(1000) = 1500
  {
    keywords: ['dedh', 'deddh', 'deṛh', 'डेढ', 'दीड'],
    implicitBase: 1,
    compute: (u) => 1.5 * u,
  },
  // Dhai = 2.5 × unit.  "dhai hazaar" = 2500, "dhai sau" = 250
  {
    keywords: ['dhai', 'dhaai', 'dhayi', 'ढाई', 'ढाइ', 'अडीच'],
    implicitBase: 1,
    compute: (u) => 2.5 * u,
  },
  // Saadhe = number + 0.5.  "saadhe paanch" = 5.5, "saadhe paanch hazaar" = 5500
  // compute(5) = 5.5, then × scale
  {
    keywords: ['saadhe', 'sadhe', 'saade', 'sade', 'saarhe', 'saaḍhe', 'साढे', 'साडे'],
    compute: (u) => u + 0.5,
  },
  // Sawa = number + 0.25.  "sawa do" = 2.25, "sawa hazaar" = 1.25*1000=1250
  // compute(2) = 2.25, compute(1) = 1.25
  {
    keywords: ['sawa', 'savva', 'सवा', 'सव्वा'],
    compute: (u) => u + 0.25,
  },
  // Paune = number - 0.25.  "paune do" = 1.75, "paune hazaar" = 0.75*1000=750
  // compute(2) = 1.75, compute(1) = 0.75
  {
    keywords: ['paune', 'paunay', 'pone', 'pavne', 'पौने', 'पौणे'],
    compute: (u) => u - 0.25,
  },
];

// ─── Devanagari number words (digits 0–100 spoken) ─────────────────────────

const DEVANAGARI_NUMBER_WORDS: Record<string, number> = {
  'शून्य': 0, 'एक': 1, 'दो': 2, 'दोन': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाच': 5, 'पाँच': 5,
  'छह': 6, 'सहा': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'नऊ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15, 'पन्द्रह': 15,
  'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19, 'बीस': 20,
  'पच्चीस': 25, 'पंचवीस': 25, 'पचपन': 55, 'पंचावन्न': 55, 'तीस': 30, 'इकतीस': 31, 'इकत्तीस': 31, 'पैंतीस': 35, 'पैतीस': 35, 'पैंतालीस': 45, 'पचास': 50, 'साठ': 60,
};

const DEVANAGARI_MULTIPLIERS: Record<string, number> = {
  'शे': 100, 'कोटी': 10000000, 'हज़ार': 1000, 'हजार': 1000,
  'लाख': 100000, 'करोड़': 10000000, 'करोड': 10000000,
};

// ─── Preprocessing ──────────────────────────────────────────────────────────

/** Convert Devanagari digits to Arabic digits in a string. */
export function convertDevanagariDigits(text: string): string {
  let result = text;
  for (const [dev, ar] of Object.entries(DEVANAGARI_DIGITS)) {
    result = result.replaceAll(dev, ar);
  }
  return result;
}

/**
 * Normalize text for number parsing: lowercase, convert Devanagari digits,
 * strip currency symbols and words.
 */
export function normalizeAmountText(text: string): string {
  // NFC can decompose Devanagari nukta letters. Fold nukta consistently on the
  // amount path only, so names and other transcript text keep their spelling.
  let s = convertDevanagariDigits(text.normalize('NFC').toLowerCase())
    .replace(/[\u093C\u200B-\u200D\uFEFF]/gu, '')
    .replace(/\d+(?:,\d+)+/g, (number) =>
      /^\d{1,3}(?:(?:,\d{2})*,\d{3}|(?:,\d{3})+)$/.test(number) ? number.replace(/,/g, '') : number);
  // Marathi also writes hundreds as a single word, such as पाचशे.
  s = s.replace(/[\p{L}\p{M}]+शे(?![\p{L}\p{M}])/gu, (word) => {
    const prefix = word.slice(0, -2);
    return lookupNumberWord(prefix) === null ? word : `${prefix} शे`;
  });
  s = s.match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu)?.join(' ') ?? '';
  // "and" as a connector: "two thousand and five hundred"
  s = s.replace(/\band\b/g, ' ');
  return s.trim().replace(/\s+/g, ' ');
}

// ─── Fractional expression matcher ──────────────────────────────────────────

const FRACTION_BY_TOKEN = new Map(FRACTIONAL_RULES.flatMap((rule) =>
  rule.keywords.map((keyword) => [keyword, rule] as const),
));

function matchFractional(rule: FractionalRule, tokens: string[], index: number) {
  const next = tokens[index + 1];
  const directScale = lookupMultiplier(next);
  const base = lookupNumberWord(next);
  const scale = lookupMultiplier(tokens[index + 2]);
  if (directScale !== null) return { value: Math.round(rule.compute(1) * directScale), consumed: 2, scale: directScale };
  if (rule.implicitBase === undefined && base !== null && Number.isInteger(base) && scale !== null) {
    return { value: Math.round(rule.compute(base) * scale), consumed: 3, scale };
  }
  return null;
}

function isNumericToken(token: string): boolean {
  return /^\d+(?:\.\d+)?$/.test(token);
}

/** Look up a token in all number word dictionaries. */
function lookupNumberWord(token: string): number | null {
  if (!token) return null;
  if (isNumericToken(token)) return Number(token);
  if (token in HINDI_NUMBER_WORDS) return HINDI_NUMBER_WORDS[token];
  if (token in ENGLISH_NUMBER_WORDS) return ENGLISH_NUMBER_WORDS[token];
  if (token in DEVANAGARI_NUMBER_WORDS) return DEVANAGARI_NUMBER_WORDS[token];
  return null;
}

/** Look up a token in all multiplier dictionaries (including English). */
function lookupMultiplier(token: string): number | null {
  if (!token) return null;
  if (token in MULTIPLIERS) return MULTIPLIERS[token];
  if (token in ENGLISH_MULTIPLIERS) return ENGLISH_MULTIPLIERS[token];
  if (token in HINDI_HUNDRED_WORDS) return HINDI_HUNDRED_WORDS[token];
  if (token in DEVANAGARI_MULTIPLIERS) return DEVANAGARI_MULTIPLIERS[token];
  return null;
}

// ─── Core generalized spoken-number parser ──────────────────────────────────

/**
 * Parse a spoken number from a normalized token stream.
 *
 * Handles multi-unit accumulation:
 *   "do hazaar paanch sau" → 2000 + 500 = 2500
 *   "pachis sau" → 25 * 100 = 2500
 *   "dhai hazaar" → 2500 (via fractional matcher)
 *   "two thousand five hundred" → 2000 + 500 = 2500
 *   "ek lakh pachas hazaar" → 100000 + 50000 = 150000
 *
 * Algorithm:
 *   1. Try fractional expression match first (dedh/dhai/saadhe/sawa/paune)
 *   2. Walk tokens left-to-right, accumulating:
 *      - number words add to `current`
 *      - multiplier words multiply `current` and add to `total`
 *      - English tens + ones compound (e.g. "twenty five" = 25)
 *   3. Return total + current
 */
function parseSpokenNumber(tokens: string[]): number | null {
  if (tokens.length === 0) return null;

  let total = 0;
  let current = 0;
  let lastScale = Infinity;
  let found = false;
  let i = 0;

  while (i < tokens.length) {
    // 1. Try fractional expression match
    const token = tokens[i];
    const rule = FRACTION_BY_TOKEN.get(token);
    if (rule) {
      const frac = matchFractional(rule, tokens, i);
      if (!frac || current > 0 || frac.scale >= lastScale || frac.value >= lastScale) return null;
      lastScale = frac.scale;
      total += frac.value;
      found = true;
      i += frac.consumed;
      continue;
    }

    // 2. Check if it's a number word
    const wordValue = lookupNumberWord(token);
    if (wordValue !== null) {
      if (current > 0) return null;
      // English tens + ones compound: "twenty five" → 25
      if (
        ENGLISH_TENS.includes(token) &&
        i + 1 < tokens.length
      ) {
        const nextVal = lookupNumberWord(tokens[i + 1]);
        if (nextVal !== null && nextVal > 0 && nextVal < 10) {
          current += wordValue + nextVal;
          found = true;
          i += 2;
          continue;
        }
      }

      current += wordValue;
      found = true;
      i++;
      continue;
    }

    // 3. Check if it's a multiplier
    const multValue = lookupMultiplier(token);
    if (multValue !== null) {
      if (current === 0) current = 1;
      const scaled = current * multValue;
      if (multValue >= lastScale || scaled >= lastScale) return null;
      total += scaled;
      lastScale = multValue;
      current = 0;
      found = true;
      i++;
      continue;
    }

    // 4. Unknown token — stop if we've found something, skip if not
    if (found) {
      // A later scale or fractional marker indicates a split compound.
      if (tokens.slice(i + 1).some((part) => lookupMultiplier(part) !== null || FRACTION_BY_TOKEN.has(part) || lookupNumberWord(part) !== null)) return null;
      break;
    }
    i++;
  }

  total += current;
  return found && current < lastScale && total <= Number.MAX_SAFE_INTEGER ? total : null;
}

// ─── Amount extraction with ambiguity detection ─────────────────────────────

export interface AmountExtraction {
  value: number;
  /** The portion of the input text that was parsed as an amount */
  matchedText: string;
  /** True if the parser found multiple possible interpretations */
  ambiguous: boolean;
  /** Human-readable alternatives if ambiguous */
  alternatives?: string[];
}

/**
 * Extract a numeric amount from a text string.
 * Handles plain digits, Devanagari digits, spoken Hindi/English numbers,
 * fractional expressions, and multi-unit accumulation.
 * Returns null if no amount is found.
 */
export function extractAmount(text: string): number | null {
  const result = extractAmountDetailed(text);
  return result && !result.ambiguous ? result.value : null;
}

/** Extract an amount, or flag a compound that needs to be repeated. */
export function extractAmountDetailed(text: string): AmountExtraction | null {
  const normalized = normalizeAmountText(text);
  const tokens = normalized.split(' ').filter(Boolean);
  if (/(?:^| )\d+(?:\.\d+)? +\d+(?:\.\d+)?(?: |$)/.test(normalized)) {
    return { value: 0, matchedText: '', ambiguous: true };
  }
  for (const [index, token] of tokens.entries()) {
    const rule = FRACTION_BY_TOKEN.get(token);
    if (!rule || matchFractional(rule, tokens, index)) continue;
    const base = rule.implicitBase ?? lookupNumberWord(tokens[index + 1]);
    return {
      value: 0,
      matchedText: tokens.slice(index, index + 3).join(' '),
      ambiguous: true,
      ...(base === null ? {} : { alternatives: [1000, 100].map((scale) => String(Math.round(rule.compute(base) * scale))) }),
    };
  }

  const value = parseSpokenNumber(tokens);
  if (value !== null && value > 0) return { value, matchedText: '', ambiguous: false };
  if (tokens.some((token) => FRACTION_BY_TOKEN.has(token) || lookupMultiplier(token) !== null || lookupNumberWord(token) !== null)) {
    return { value: 0, matchedText: '', ambiguous: true };
  }
  return null;
}

/** A standalone reply can be long, but must contain only amount words. */
export function isAmountReply(text: string): boolean {
  const words = normalizeAmountText(text).split(' ').filter(Boolean);
  return words.length > 0 && words.every((word) => (
    lookupNumberWord(word) !== null || lookupMultiplier(word) !== null ||
    FRACTION_BY_TOKEN.has(word) || /^(?:rupay[ea]?|rupees?|रुपये|रुपए|रुपया)$/u.test(word)
  ));
}

/** Report the number tokens considered by the parser without changing their scale. */
export function describeAmountTokens(text: string) {
  const tokens = normalizeAmountText(text).split(' ');
  return {
    numberWords: tokens.filter((token) => lookupNumberWord(token) !== null || FRACTION_BY_TOKEN.has(token)),
    numberScales: tokens.filter((token) => lookupMultiplier(token) !== null),
  };
}

export function stripAmountCorrection(text: string): string {
  const replacement = text.match(/^(.+?) +(?:nahi|nahin|नहीं|नही)[ ,]+(.+)$/u);
  if (replacement && isAmountReply(replacement[1]) && isAmountReply(replacement[2])) return replacement[2];
  return text.replace(/^(?:maine|मैंने) +/u, '').replace(/ +(?:bola tha|बोला था)[।.!?]*$/u, '')
    .replace(/^(?:nahi|nahin|नहीं|नही|no)[\s,]+/u, '')
    .replace(/^(?:amount|अमाउंट|रकम|रक़म)[\s,:]+/u, '')
    .replace(/(?: +(?:hai|है))[।.!?]*$/u, '');
}
