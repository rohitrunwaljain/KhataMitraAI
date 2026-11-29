import { speakHindiAmount } from './hindiAmount';
import type { TransactionType } from '../types';

/**
 * Centralized voice response templates.
 * All spoken and displayed responses come from here.
 * Uses Devanagari for Hindi TTS pronunciation quality.
 *
 * Pronunciation notes:
 * - "मित्र" is followed by a comma or exclamation to force a pause,
 *   preventing Chrome TTS from swallowing the final र consonant.
 * - A small delay (comma) after short words helps the TTS engine
 *   articulate the final consonant clearly.
 *
 * Addressing: "Mitra" is the ONLY addressing word. Never Ji/Sir.
 */

export interface ResponseTemplate {
  text: string;      // Display text (Roman/Hinglish)
  speech: string;    // Speech synthesis text (Devanagari for hi-IN)
}

export function greeting(): ResponseTemplate {
  return { text: 'Namaste, Mitra!', speech: 'नमस्ते, मित्र।' };
}

export function readyToListen(): ResponseTemplate {
  return { text: 'Boliye, Mitra!', speech: 'बोलिये, मित्र।' };
}

export function confirmTransaction(type: TransactionType, amount: number, partyName?: string): ResponseTemplate {
  const typeHindi: Record<TransactionType, string> = {
    sale: 'बिक्री',
    purchase: 'खरीद',
    expense: 'खर्च',
    receipt: 'रसीद',
    supplier_payment: 'सप्लायर भुगतान',
    udhaar_given: 'उधार',
    udhaar_repaid: 'उधार वापसी',
  };
  const typeDisplay: Record<TransactionType, string> = {
    sale: 'bikri',
    purchase: 'kharid',
    expense: 'kharcha',
    receipt: 'rasid',
    supplier_payment: 'supplier payment',
    udhaar_given: 'udhaar',
    udhaar_repaid: 'udhaar wapas',
  };
  const partyStr = partyName ? ` (${partyName})` : '';
  const partySpeech = partyName ? ` ${partyName} का` : '';

  // Udhaar-specific confirmation mentions customer name prominently
  if (type === 'udhaar_given' && partyName) {
    return {
      text: `Mitra, ${partyName} ke naam par ${amount} rupaye udhaar diye. Save kar doon?`,
      speech: `मित्र, ${partyName} के नाम पर ${speakHindiAmount(amount)} रुपये उधार दिए। सेव कर दूँ?`,
    };
  }
  if (type === 'udhaar_repaid' && partyName) {
    return {
      text: `${partyName} ne ${amount} rupaye udhaar wapas kiya. Save kar doon?`,
      speech: `${partyName} ने ${speakHindiAmount(amount)} रुपये उधार वापस किया। सेव कर दूँ?`,
    };
  }

  return {
    text: `${amount} rupaye ki ${typeDisplay[type]}${partyStr}. Save kar doon?`,
    speech: `${speakHindiAmount(amount)} रुपये की${partySpeech} ${typeHindi[type]}. सेव कर दूँ?`,
  };
}

export function correctedAmount(type: TransactionType, amount: number, partyName?: string): ResponseTemplate {
  const typeHindi: Record<TransactionType, string> = {
    sale: 'बिक्री',
    purchase: 'खरीद',
    expense: 'खर्च',
    receipt: 'रसीद',
    supplier_payment: 'सप्लायर भुगतान',
    udhaar_given: 'उधार',
    udhaar_repaid: 'उधार वापसी',
  };
  const typeDisplay: Record<TransactionType, string> = {
    sale: 'bikri',
    purchase: 'kharid',
    expense: 'kharcha',
    receipt: 'rasid',
    supplier_payment: 'supplier payment',
    udhaar_given: 'udhaar',
    udhaar_repaid: 'udhaar wapas',
  };
  const partyStr = partyName ? ` (${partyName})` : '';
  const partySpeech = partyName ? ` ${partyName} का` : '';
  return {
    text: `Amount ${amount} kar diya. ${amount} rupaye ki ${typeDisplay[type]}${partyStr}. Save kar doon?`,
    speech: `अमाउंट ${speakHindiAmount(amount)} कर दिया। ${speakHindiAmount(amount)} रुपये की${partySpeech} ${typeHindi[type]}. सेव कर दूँ?`,
  };
}

export function success(type: TransactionType, amount: number, partyName?: string): ResponseTemplate {
  const typeHindi: Record<TransactionType, string> = {
    sale: 'बिक्री',
    purchase: 'खरीद',
    expense: 'खर्च',
    receipt: 'रसीद',
    supplier_payment: 'सप्लायर भुगतान',
    udhaar_given: 'उधार',
    udhaar_repaid: 'उधार वापसी',
  };
  const typeDisplay: Record<TransactionType, string> = {
    sale: 'bikri',
    purchase: 'kharid',
    expense: 'kharcha',
    receipt: 'rasid',
    supplier_payment: 'supplier payment',
    udhaar_given: 'udhaar',
    udhaar_repaid: 'udhaar wapas',
  };
  if (type === 'udhaar_given' && partyName) {
    return {
      text: `Ho gaya, Mitra! ${partyName} ke naam par ${amount} rupaye ki udhaar entry save ho gayi.`,
      speech: `हो गया, मित्र! ${partyName} के नाम पर ${speakHindiAmount(amount)} रुपये की उधार एंट्री सेव हो गई।`,
    };
  }
  const partyStr = partyName ? ` (${partyName})` : '';
  const partySpeech = partyName ? ` ${partyName} की` : '';
  return {
    text: `Ho gaya, Mitra! ${amount} rupaye ki ${typeDisplay[type]}${partyStr} save ho gayi.`,
    speech: `हो गया, मित्र। ${speakHindiAmount(amount)} रुपये की${partySpeech} ${typeHindi[type]} सेव हो गई।`,
  };
}

export function cancelled(): ResponseTemplate {
  return { text: 'Entry cancel kar di, Mitra.', speech: 'एंट्री कैंसल कर दी, मित्र।' };
}

export function unclear(): ResponseTemplate {
  return { text: 'Mitra, ek baar phir boliye.', speech: 'मित्र, एक बार फिर बोलिये।' };
}

export function maxRetriesReached(): ResponseTemplate {
  return {
    text: 'Mitra, samajh nahi aaya. Mic tap karke phir boliye.',
    speech: 'मित्र, समझ नहीं आया। माइक टैप करके फिर बोलिये।',
  };
}

export function missingAmount(): ResponseTemplate {
  return { text: 'Mitra, amount kitna hai?', speech: 'मित्र, अमाउंट कितना है?' };
}

export function repeatAmount(): ResponseTemplate {
  return { text: 'Mitra, poora amount phir se boliye.', speech: 'मित्र, पूरा अमाउंट फिर से बोलिए।' };
}

export function ambiguousAmount(value: number, alternatives: string[]): ResponseTemplate {
  const altText = alternatives.join(' ya ');
  const altSpeech = alternatives.join(' या ');
  return {
    text: `Mitra, amount clear nahi hua. ${value} samajh raha hoon. Sahi batao: ${altText}?`,
    speech: `मित्र, अमाउंट क्लियर नहीं हुआ। ${value} समझ रहा हूँ। सही बताइए: ${altSpeech}?`,
  };
}

export function missingPartyName(type: TransactionType): ResponseTemplate {
  if (type === 'udhaar_repaid') {
    return {
      text: 'Mitra, kis ne udhaar wapas kiya?',
      speech: 'मित्र, किसने उधार वापस किया?',
    };
  }
  return {
    text: 'Mitra, kis ke naam par udhaar likhun?',
    speech: 'मित्र, किस के नाम पर उधार लिखूँ?',
  };
}

export function saveFailure(): ResponseTemplate {
  return { text: 'Mitra, entry save nahi hui.', speech: 'मित्र, एंट्री सेव नहीं हुई।' };
}

export function closing(): ResponseTemplate {
  return { text: 'Dhanyavaad, Mitra!', speech: 'धन्यवाद, मित्र।' };
}

export function micPermissionDenied(): ResponseTemplate {
  return {
    text: 'Mitra, microphone permission chahiye. Browser settings mein allow karein.',
    speech: 'मित्र, माइक्रोफोन अनुमति चाहिए। ब्राउज़र सेटिंग्स में अलाउ करें।',
  };
}

export function unsupportedBrowser(): ResponseTemplate {
  return {
    text: 'Mitra, voice feature ke liye Chrome browser recommended hai.',
    speech: 'मित्र, वॉइस फ़ीचर के लिए क्रोम ब्राउज़र रेकमेंडेड है।',
  };
}

export interface SummaryData {
  sales: number;
  purchases: number;
  expenses: number;
  receipts: number;
  supplierPayments: number;
  totalUdhaar: number;
  udhaarGiven?: number;
  udhaarRepaid?: number;
}

export function todaySummary(data: SummaryData): ResponseTemplate {
  const parts: string[] = [];
  const speechParts: string[] = [];

  if (data.sales > 0) {
    parts.push(`bikri ${data.sales}`);
    speechParts.push(`बिक्री ${data.sales} रुपये`);
  }
  if (data.purchases > 0) {
    parts.push(`kharid ${data.purchases}`);
    speechParts.push(`खरीद ${data.purchases} रुपये`);
  }
  if (data.expenses > 0) {
    parts.push(`kharcha ${data.expenses}`);
    speechParts.push(`खर्च ${data.expenses} रुपये`);
  }
  if (data.receipts > 0) {
    parts.push(`rasid ${data.receipts}`);
    speechParts.push(`रसीद ${data.receipts} रुपये`);
  }
  if (data.supplierPayments > 0) {
    parts.push(`supplier payment ${data.supplierPayments}`);
    speechParts.push(`सप्लायर भुगतान ${data.supplierPayments} रुपये`);
  }

  if (data.udhaarGiven) {
    parts.push(`udhaar diya ${data.udhaarGiven}`);
    speechParts.push(`उधार दिया ${data.udhaarGiven} रुपये`);
  }
  if (data.udhaarRepaid) {
    parts.push(`udhaar wapas ${data.udhaarRepaid}`);
    speechParts.push(`उधार वापस ${data.udhaarRepaid} रुपये`);
  }

  const summaryText = parts.length > 0
    ? parts.join(', ')
    : 'aaj koi transaction nahi hai';
  const summarySpeech = speechParts.length > 0
    ? speechParts.join(', ')
    : 'आज कोई ट्रांज़ैक्शन नहीं है';

  const udhaarText = data.totalUdhaar > 0
    ? `. Total udhaar ${data.totalUdhaar} baaki`
    : '';
  const udhaarSpeech = data.totalUdhaar > 0
    ? `। कुल उधार ${data.totalUdhaar} बाकी`
    : '';

  return {
    text: `Aaj: ${summaryText}${udhaarText}.`,
    speech: `आज: ${summarySpeech}${udhaarSpeech}।`,
  };
}

export function todaySales(amount: number): ResponseTemplate {
  return {
    text: `Aaj ki bikri ${amount} rupaye ki hai.`,
    speech: `आज की बिक्री ${speakHindiAmount(amount)} रुपये की है।`,
  };
}

export function todayExpenses(amount: number): ResponseTemplate {
  return {
    text: `Aaj ka kharcha ${amount} rupaye ka hai.`,
    speech: `आज का खर्च ${speakHindiAmount(amount)} रुपये का है।`,
  };
}

export function partyBalance(name: string, balance: number): ResponseTemplate {
  return {
    text: `${name} ka Udhaar ${balance} rupaye baaki hai.`,
    speech: `${name} का उधार ${balance} रुपये बाकी है।`,
  };
}

export function noOutstanding(name: string): ResponseTemplate {
  return {
    text: `${name} ka koi Udhaar baaki nahi hai.`,
    speech: `${name} का कोई उधार बाकी नहीं है।`,
  };
}

export function totalUdhaar(amount: number): ResponseTemplate {
  return {
    text: `Total Udhaar ${amount} rupaye baaki hai.`,
    speech: `कुल उधार ${speakHindiAmount(amount)} रुपये बाकी है।`,
  };
}
