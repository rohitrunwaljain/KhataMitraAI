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
    keywords: ['dedh', 'deddh', 'डेढ़', 'डेढ'],
    compute: (u) => 1.5 * u,
  },
  // Dhai = 2.5 × unit.  "dhai hazaar" = 2500, "dhai sau" = 250
  {
    keywords: ['dhai', 'dhayi', 'ढाई', 'ढाइ'],
    compute: (u) => 2.5 * u,
  },
  // Saadhe = number + 0.5.  "saadhe paanch" = 5.5, "saadhe paanch hazaar" = 5500
  // compute(5) = 5.5, then × scale
  {
    keywords: ['saadhe', 'saade', 'साढ़े', 'साढ़े'],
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
    keywords: ['paune', 'pavne', 'पौने', 'पौणे'],
    compute: (u) => u - 0.25,
  },
];

// ─── Devanagari number words (digits 0–100 spoken) ─────────────────────────

const DEVANAGARI_NUMBER_WORDS: Record<string, number> = {
  'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5,
  'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15,
  'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19, 'बीस': 20,
  'पच्चीस': 25, 'तीस': 30, 'पैंतालीस': 45, 'पचास': 50, 'साठ': 60,
};

const DEVANAGARI_MULTIPLIERS: Record<string, number> = {
  'हज़ार': 1000, 'हजार': 1000,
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
function preprocess(text: string): string {
  let s = convertDevanagariDigits(text.trim().toLowerCase());
  s = s.replace(/[₹,]/g, ' ');
  s = s.replace(/\brupaye?\b/g, ' ');
  s = s.replace(/\brupees?\b/g, ' ');
  s = s.replace(/\brs\.?\b/g, ' ');
  // "and" as a connector: "two thousand and five hundred"
  s = s.replace(/\band\b/g, ' ');
  return s;
}

// ─── Fractional expression matcher ──────────────────────────────────────────

/**
 * Try to match a fractional expression at the beginning of the token stream.
 * Returns the computed value and the number of tokens consumed, or null.
 *
 * Examples:
 *   "dedh hazaar" → 1500, consumed 2
 *   "saadhe paanch hazaar" → 5500, consumed 3
 *   "sawa do" → 2500 (sawa do = 2.25 * 1000 when no unit follows... but
 *       actually "sawa do" = 2.25, which as a standalone is ambiguous)
 *   "paune paanch sau" → 475 (4.75 * 100)
 */
function matchFractional(
  tokens: string[],
  startIndex: number,
): { value: number; consumed: number } | null {
  const token = tokens[startIndex];
  if (!token) return null;

  for (const rule of FRACTIONAL_RULES) {
    if (!rule.keywords.includes(token)) continue;

    // Look at the next token(s) to determine the unit value
    const nextToken = tokens[startIndex + 1];
    if (!nextToken) {
      // Fractional word alone (e.g. "dedh" = 1500, "dhai" = 2500)
      // Only valid for dedh/dhai which have default unit of 1000
      if (token === 'dedh' || token === 'deddh' || token === 'डेढ़' || token === 'डेढ') {
        return { value: 1500, consumed: 1 };
      }
      if (token === 'dhai' || token === 'dhayi' || token === 'ढाई' || token === 'ढाइ') {
        return { value: 2500, consumed: 1 };
      }
      return null;
    }

    // Check if next token is a number word
    const nextValue = lookupNumberWord(nextToken);
    if (nextValue !== null) {
      // Check if there's a scale word after the number
      const scaleToken = tokens[startIndex + 2];
      const scaleValue = lookupMultiplier(scaleToken);
      if (scaleValue !== null) {
        // "saadhe paanch hazaar" = compute(5) * 1000 = 7.5*1000... no.
        // saadhe compute = u + 0.5*u = 1.5*u. compute(5) = 7.5... that's wrong.
        // Actually saadhe = unit + half of unit. saadhe 5 = 5 + 2.5 = 5.5
        // So compute should be: u + 0.5*u for saadhe → 5+2.5 = 5.5
        // Then 5.5 * 1000 = 5500. Correct!
        // BUT the current compute for saadhe is (u) => u + 0.5*u = 1.5*u
        // compute(5) = 7.5, not 5.5. That's the bug!
        // Fix: saadhe should be u + 0.5*u where u is the NUMBER, giving 1.5*number
        // Wait no: saadhe paanch = 5.5, which is 5 + 0.5. NOT 5 + 2.5.
        // So saadhe adds 0.5 (not 0.5*u), giving number + 0.5.
        // saadhe paanch hazaar = (5 + 0.5) * 1000 = 5500.
        // dedh = 1 + 0.5 = 1.5 (always 1.5)
        // dhai = 2 + 0.5 = 2.5 (always 2.5)
        // sawa do = 2 + 0.25 = 2.25
        // paune do = 2 - 0.25 = 1.75
        // So: compute(number) = number + 0.5 (saadhe), number + 0.25 (sawa), number - 0.25 (paune)
        // Then multiply by scale.
        return { value: Math.round(rule.compute(nextValue) * scaleValue), consumed: 3 };
      }
      // No scale word — default to ×1000 for sawa/paune/saadhe
      if (token === 'sawa' || token === 'savva' || token === 'सवा' || token === 'सव्वा') {
        return { value: Math.round(rule.compute(nextValue) * 1000), consumed: 2 };
      }
      if (token === 'paune' || token === 'pavne' || token === 'पौने' || token === 'पौणे') {
        return { value: Math.round(rule.compute(nextValue) * 1000), consumed: 2 };
      }
      if (token === 'saadhe' || token === 'saade' || token === 'साढ़े' || token === 'साढ़े') {
        return { value: Math.round(rule.compute(nextValue) * 1000), consumed: 2 };
      }
      // dedh/dhai with a number word (which is typically "sau"=100)
      // "dedh sau" = compute(100) = 1.5 * 100 = 150
      return { value: rule.compute(nextValue), consumed: 2 };
    }

    // Check if next token is directly a scale word (no number in between)
    const directScale = lookupMultiplier(nextToken);
    if (directScale !== null) {
      // "dedh hazaar" = 1.5 * 1000 = 1500 (implicit 1)
      // "sawa hazaar" = 1.25 * 1000 = 1250 (implicit 1)
      // "paune hazaar" = 0.75 * 1000 = 750 (implicit 1)
      // "saadhe hazaar" = 1.5 * 1000 = 1500 (implicit 1)
      return { value: Math.round(rule.compute(1) * directScale), consumed: 2 };
    }

    // "dedh" alone = 1500, "dhai" alone = 2500
    if (token === 'dedh' || token === 'deddh' || token === 'डेढ़' || token === 'डेढ') {
      return { value: 1500, consumed: 1 };
    }
    if (token === 'dhai' || token === 'dhayi' || token === 'ढाई' || token === 'ढाइ') {
      return { value: 2500, consumed: 1 };
    }
  }

  return null;
}

/** Look up a token in all number word dictionaries. */
function lookupNumberWord(token: string): number | null {
  if (!token) return null;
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
function parseSpokenNumber(text: string): number | null {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  let total = 0;
  let current = 0;
  let found = false;
  let i = 0;

  while (i < tokens.length) {
    // 1. Try fractional expression match
    const frac = matchFractional(tokens, i);
    if (frac) {
      total += frac.value;
      found = true;
      i += frac.consumed;
      current = 0;
      continue;
    }

    const token = tokens[i];

    // 2. Check if it's a number word
    const wordValue = lookupNumberWord(token);
    if (wordValue !== null) {
      // English tens + ones compound: "twenty five" → 25
      if (
        ENGLISH_TENS.includes(token) &&
        i + 1 < tokens.length
      ) {
        const nextVal = lookupNumberWord(tokens[i + 1]);
        if (nextVal !== null && nextVal < 10) {
          current += wordValue + nextVal;
          found = true;
          i += 2;
          continue;
        }
      }

      // Hindi/Devanagari "sau" (100) acts as multiplier when preceded by a number
      if (token === 'sau' || token === 'सौ') {
        if (current > 0) {
          total += current * 100;
          current = 0;
        } else {
          current += 100;
        }
        found = true;
        i++;
        continue;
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
      total += current * multValue;
      current = 0;
      found = true;
      i++;
      continue;
    }

    // 4. Unknown token — stop if we've found something, skip if not
    if (found) break;
    i++;
  }

  total += current;
  return found ? total : null;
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
  return result ? result.value : null;
}

/**
 * Extract amount with detailed info including ambiguity detection.
 *
 * Ambiguity cases:
 * - "sawa do" could mean 2250 (2.25×1000) or 225 (2.25×100) — we default
 *   to ×1000 but flag it
 * - "paune do" could mean 1750 or 175 — same issue
 * - Bare fractional words without clear unit context
 */
export function extractAmountDetailed(text: string): AmountExtraction | null {
  if (!text) return null;

  const normalized = preprocess(text);

  // 1. Direct numeric extraction (digits)
  const numericMatch = normalized.match(/\d[\d\s]*\d|\d/);
  if (numericMatch) {
    const num = parseInt(numericMatch[0].replace(/\s/g, ''), 10);
    if (!isNaN(num) && num > 0) {
      return {
        value: num,
        matchedText: numericMatch[0].trim(),
        ambiguous: false,
      };
    }
  }

  // 2. Spoken-word number parsing
  const wordNumber = parseSpokenNumber(normalized);
  if (wordNumber !== null && wordNumber > 0) {
    // Check for ambiguity: bare fractional words (sawa/paune) without
    // explicit unit are ambiguous between ×1000 and ×100
    const ambiguous = isAmbiguousFractional(normalized);
    return {
      value: wordNumber,
      matchedText: '',
      ambiguous,
      alternatives: ambiguous ? [
        `${wordNumber} (×1000)`,
        `${Math.round(wordNumber / 10)} (×100)`,
      ] : undefined,
    };
  }

  return null;
}

/**
 * Check if the text contains a bare "sawa"/"paune" expression without
 * an explicit scale word, making the result ambiguous.
 */
function isAmbiguousFractional(text: string): boolean {
  const tokens = text.split(/\s+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const isSawaPaune = ['sawa', 'savva', 'सवा', 'सव्वा', 'paune', 'pavne', 'पौने', 'पौणे'].includes(t);
    if (!isSawaPaune) continue;

    // Check if there's an explicit scale word after the number
    const numToken = tokens[i + 1];
    const scaleToken = tokens[i + 2];
    const hasScale = scaleToken && lookupMultiplier(scaleToken) !== null;

    // If there's a number but no scale, it's ambiguous
    if (numToken && lookupNumberWord(numToken) !== null && !hasScale) {
      return true;
    }
  }
  return false;
}
