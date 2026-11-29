import type { TransactionType } from '../types';

export interface TypeKeyword {
  type: TransactionType;
  keywords: string[];
}

/**
 * Multilingual keyword tables for transaction type detection.
 * Covers Hindi (Roman + Devanagari), Hinglish, and English.
 *
 * ORDER MATTERS: udhaar_repaid is checked BEFORE udhaar_given so that
 * "udhaar wapas" is not swallowed by the bare "udhaar" keyword.
 */
export const TYPE_KEYWORDS: TypeKeyword[] = [
  {
    type: 'sale',
    keywords: [
      'bikri', 'bikree', 'bech', 'becha', 'bechi', 'sales', 'sale',
      'sold', 'selling', 'सेल', 'सेल्स', 'विक्री', 'बिक्री', 'बिकरी', 'बेच', 'बेचा', 'बेची',
    ],
  },
  {
    type: 'purchase',
    keywords: [
      'kharid', 'kharidi', 'khareed', 'khareeda', 'purchase', 'bought',
      'buying', 'परचेज', 'पर्चेज', 'खरीदी', 'खरेदी', 'खरीद', 'खरिद', 'खरिदी', 'खरीदा',
    ],
  },
  {
    type: 'expense',
    keywords: [
      'kharcha', 'kharch', 'kharcha hua', 'expense', 'spent', 'spend',
      'खर्च', 'खरचा', 'खर्चा', 'खर्च हुआ', 'एक्सपेंस',
    ],
  },
  {
    type: 'receipt',
    keywords: [
      'rassi', 'rased', 'rasid', 'receipt', 'received', 'paiya',
      'paisa mila', 'paisa mile', 'mila', 'mile', 'receive hue',
      'payment mila', 'payment mile', 'payment receive hua', 'payment received hua',
      'advance payment mila', 'advance mila', 'advance mile', 'received an advance',
      'paise prapt hue', 'paisa prapt hua', 'rashi prapt hui', 'aaya paisa', 'paisa aaya',
      'पैसा मिला', 'पैसा मिले', 'रक्कम जमा', 'रुपये मिळाले', 'पैसे मिळाले',
      'रसीद', 'रसीट', 'रिसीट', 'रीसीट', 'पैसे मिले', 'पेमेंट मिला', 'पेमेंट मिले',
      'पेमेंट रिसीव हुआ', 'पेमेंट रिसीव हुई', 'एडवांस मिला', 'एडवांस मिले',
      'एडवांस पेमेंट मिला', 'अग्रिम भुगतान मिला', 'पैसे प्राप्त हुए', 'राशि प्राप्त', 'मिला',
    ],
  },
  {
    type: 'supplier_payment',
    keywords: [
      'supplier', 'supplier ko diye', 'supplier ko diya', 'supplier payment',
      'vendor ko diye', 'wholesaler ko', 'supplier ko', 'पुरवठादाराला', 'सप्लायर को', 'सप्लायर पेमेंट', 'आपूर्तिकर्ता को',
      'सप्लायर को दिए', 'सप्लायर भुगतान', 'पुरवठादाराला दिले', 'विक्रेता को',
    ],
  },
  // udhaar_repaid MUST come before udhaar_given so "udhaar wapas" matches here first
  {
    type: 'udhaar_repaid',
    keywords: [
      'udhaar wapas', 'udhar wapas', 'udhaar ke wapas', 'udhar ke wapas',
      'udhaar wapsi', 'udhar wapsi',
      'wapas diye', 'wapas diya', 'wapas mila', 'wapas aaya',
      'repaid', 'paid back', 'returned', 'return', 'paisa wapas', 'refund',
      'udhaar chukta', 'udhar chukta', 'chukta',
      'उधारी परत', 'उधार परत', 'उधार वापस', 'वापस मिला', 'वापस मिले', 'लौटाए', 'चुकाया', 'उधार के वापस', 'वापस दिए', 'वापस दिया', 'पैसा वापस',
      'उधार चुकता', 'चुकता',
    ],
  },
  {
    type: 'udhaar_given',
    keywords: [
      'udhaar diya', 'udhar diya', 'udhar given', 'udhaar given',
      'udhaar gaya', 'udhar gaya', 'udhaar de', 'udhar de',
      'credit diya', 'on credit', 'udhaar likha', 'udhar likha',
      'उधारी दिली', 'उधार दिले', 'उधार दिया', 'उधार दे', 'उधार गया', 'उधार लिखा',
    ],
  },
];

/** Confirmation keywords (yes/haan) — bare "karo" removed to avoid false confirms */
export const CONFIRM_KEYWORDS: string[] = [
  'haan', 'haanji', 'han', 'yes', 'yeah', 'yep', 'yup',
  'theek', 'thik', 'thik hai', 'ok', 'okay',
  'save karo', 'save kar do', 'confirm', 'confirm karo',
  'करो', 'कर दो', 'हां', 'हाँ', 'ठीक', 'सेव करो', 'कन्फर्म',
];

/** Cancellation keywords (no/nahi) */
export const CANCEL_KEYWORDS: string[] = [
  'nahi', 'nahin', 'na', 'no', 'nope', 'cancel', 'cancel karo',
  'nai', 'नहीं', 'नही', 'ना', 'कैंसल', 'नाही', 'रद्द करा',
];

/** Correction keywords (change amount) */
export const CORRECTION_KEYWORDS: string[] = [
  'nahi', 'nahin', 'na', 'बदल', 'change', 'correct', 'sahi',
  'actually', 'no not', 'wait', 'रुको', 'रुक',
];

/** Query keywords (asking for information, not recording) */
export const QUERY_KEYWORDS: string[] = [
  'batao', 'kitna', 'kitni', 'kaisa', 'kaisi', 'hisab', 'hisaab',
  'summary', 'total', 'baki', 'baaki', 'outstanding', 'bata',
  'बताओ', 'कितना', 'कितनी', 'हिसाब', 'बाकी', 'बता',
];

/** Party name extraction keywords (ko/ne/from) */
export const PARTY_INDICATORS: string[] = [
  ' ko ', ' ne ', ' se ', ' se ', ' from ', ' to ', ' को ', ' ने ', ' से ',
];

export const PAYMENT_METHOD_KEYWORDS: { method: 'cash' | 'upi' | 'card' | 'cheque'; keywords: string[] }[] = [
  { method: 'upi', keywords: ['upi', 'phonepe', 'phone pe', 'google pay', 'gpay', 'paytm', 'bhim', 'यूपीआई'] },
  { method: 'card', keywords: ['card', 'credit card', 'debit card', 'कार्ड'] },
  { method: 'cheque', keywords: ['cheque', 'check', 'चेक'] },
  { method: 'cash', keywords: ['cash', 'nagad', 'नकद', 'नगद'] },
];
