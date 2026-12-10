export type KhataQuery = {
  period: 'today' | 'yesterday' | 'week' | 'lastWeek' | 'month' | 'lastMonth';
  topic: 'sale' | 'expense' | 'udhaar' | 'summary';
  party?: string;
};

// Only called for amount-free utterances. Leave incomplete entry commands to Munim.
export function parseKhata(text: string): KhataQuery | undefined {
  const q = text.replace(/[?.!।]/g, '').trim();
  if (/\b(year|yearly|quarter|annual|profit|forecast|compare|comparison)\b|साल|वर्ष|मुनाफा|नफा|तुलना/.test(q)) return;
  const parsedPeriod = parsePeriod(q);
  if (!parsedPeriod) return;
  const { period, explicit } = parsedPeriod;
  const sale = /\b(sales?|bikri|vikri|revenue)\b|बिक्री|विक्री/.test(q);
  const expense = /\b(expenses?|kharch[ae]?|spending|spent|spend)\b|खर्च/.test(q);
  const credit = /\b(udhaa?r|baaki|baki|outstanding|owes?|pending|dues?|balance)\b|उधार|उधारी|बाकी|थकबाकी/.test(q);
  const summary = /\b(summary|report|hisaab|hisab|business)\b|हिसाब|हिशोब|सारांश|व्यवसाय|कारोबार/.test(q);
  const question = /\b(show|what|how|who|tell|kitn\w*|batao|total|top)\b|कित|बताओ|दिखा|सांगा|दाखवा|कोण|किस|एकूण|कुल/.test(q);
  if (!(sale || expense || credit || summary)) return;
  if (!question && !summary && /\b(hui|hua|diya|liya|kiya|paid|given|received)\b|हुई|हुआ|दिया|लिया|झाली|केला|दिले/.test(q)) return;
  if (/\b(add|record|save|enter|next|tomorrow)\b|जोड़|नोंद|उद्या/.test(q)) return;

  const nameQuery = q.replace(/^(?:what(?:'s| is)|show me|show|tell me) /, '');
  const party = credit && (
    nameQuery.match(/^(.+?) (?:पर|से|कडे) (?:कितना |किती )?(?:उधार|बाकी)/)?.[1] ??
    nameQuery.match(/^how much does (.+?) owe\b/)?.[1] ??
    nameQuery.match(/(?:balance|udhaa?r|outstanding) (?:for|of) (.+)$/)?.[1] ??
    nameQuery.match(/^(.+?)(?:'s|’s| का| के| ka| ke|ची|चे|चा) (?:kitna |kitni |कितना |कितनी |किती )?(?:udhaa?r|उधार|बाकी|baaki|balance|outstanding)/)?.[1]
  );
  if (!(explicit || question || summary || /outstanding|balance|थकबाकी/.test(q))) return;
  const topic = summary || Number(sale) + Number(expense) + Number(credit) > 1
    ? 'summary' : credit ? 'udhaar' : sale ? 'sale' : 'expense';
  return { period, topic, party: party && !/आज|काल|महीन|हफ्त|आठवड|महिन|किस|कोण|\b(aaj|kal|who|today|month|week)\b/.test(party) ? party : undefined };
}

function parsePeriod(q: string) {
  const week = /\b(weeks?|weekly|haft\w*|saptah)\b|हफ्त|हफ़्त|सप्ताह|आठवड/.test(q);
  const month = /\b(months?|monthly|mahin\w*|mahinay)\b|महीन|महिन|माह/.test(q);
  const yesterday = /\b(yesterday|kal)\b|कल\s|काल/.test(q);
  const today = /\b(today|aaj|daily)\b|आज/.test(q);
  const last = /\b(last|previous|pich\w*)\b|पिछल|मागील|गेल्या/.test(q);
  if ([today, yesterday, week, month].filter(Boolean).length > 1) return;
  const period: KhataQuery['period'] = month ? (last ? 'lastMonth' : 'month') : week ? (last ? 'lastWeek' : 'week')
    : yesterday ? 'yesterday' : 'today';
  return { period, explicit: today || yesterday || week || month };
}

export function healthPeriod(text: string) {
  const q = text.normalize().toLowerCase().trim();
  if (!/business (?:health|performance|doing|report)|how (?:is|was|did) (?:my |our )?business|dukaan ka performance|(?:कारोबार|व्यापार|दुकान|व्यवसाय).*?(?:कैस|कस|आढावा|स्वास्थ्य|स्थिति|आरोग्य|अहवाल|रिपोर्ट)/u.test(q)) return;
  return parsePeriod(q)?.period;
}

export function insightQuestion(text: string): boolean {
  const q = text.normalize().toLowerCase().replace(/\s+/g, ' ').trim();
  return /\b(?:business (?:alerts?|insights?)|what needs my attention|show (?:me )?(?:my )?(?:alerts|insights))\b|किस बात पर ध्यान|कारोबार की (?:जरूरी|ज़रूरी|ज़रूरी) जानकारी|कशाकडे लक्ष|व्यवसायातील (?:महत्त्वाच्या|महत्वाच्या) सूचना/u.test(q);
}

export function goalQuestion(text: string): 'week' | 'month' | 'both' | undefined {
  const q = text.normalize().toLowerCase().replace(/\s+/g, ' ').trim();
  if (/\b(?:set|edit|update|save|change|add)\b|(?:तय|बदल|सेव|जतन)\s*(?:कर|करें|करा)/u.test(q)) return;
  if (!/\b(?:sales (?:goal|target)s?|(?:weekly|monthly) (?:goal|target)|goal progress|bikri ka target)\b|बिक्री(?:\s+(?:का|के))?\s+(?:लक्ष्य|लक्ष्?|लक्श्य|लक्षय)(?![\p{L}\p{M}])|विक्री(?:चे|चं|च्या) उद्दिष्ट|विक्रीचे लक्ष्य/u.test(q)) return;
  const period = parsePeriod(q)?.period;
  if (period === 'lastWeek' || period === 'lastMonth' || period === 'yesterday') return;
  return period === 'week' || period === 'month' ? period : 'both';
}
