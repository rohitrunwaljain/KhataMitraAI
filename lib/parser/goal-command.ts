import { parseTarget, type GoalPeriod } from '../goals';
import { extractAmountDetailed, isAmountReply } from './numbers';

export function parseGoalCommand(text: string): { period: GoalPeriod; paise: number } | 'invalid' | undefined {
  const q = text.normalize().toLowerCase();
  const goal = /\b(?:sales (?:goals?|target)|(?:weekly|monthly) (?:goal|target))\b|बिक्री(?:\s+का)?\s+(?:लक्ष्य|लक्ष्?|लक्श्य|लक्षय)(?![\p{L}\p{M}])|विक्री(?:चे|चं)?\s+(?:उद्दिष्ट|लक्ष्य)/u;
  const action = /\b(?:set|change|update|edit)\b|रखो|रखें|ठेवा?|ठरवा?|(?:तय|बदल|सेव|जतन)\s*(?:करें|करो|करा|कर)(?![\p{L}\p{M}])/u;
  if (!goal.test(q)) return;
  const explicitWrite = action.test(q);
  // A spoken goal and amount can be complete even if recognition drops the
  // final verb. Progress questions retain the read-only path.
  if (!explicitWrite && (/\b(?:what|how|show|tell|progress|remaining|left)\b|कितन|किती|बाकी|पूछ|बताओ|सांगा/u.test(q) ||
      !extractAmountDetailed(q.replace(goal, ' ')))) return;
  const week = /\b(?:week|weekly|haft\w*)\b|हफ्त|हफ़्त|सप्ताह|आठवड/u.test(q);
  const month = /\b(?:month|monthly|mahin\w*)\b|महीन|महिन|माह/u.test(q);
  if (week === month || /\b(?:last|previous|next|not|don't|cancel)\b|पिछल|अगल|मागील|पुढील|(?:^|\s)मत(?:\s|$)|नको/u.test(q)) return 'invalid';
  // Validate the entire remaining phrase so an unknown number word cannot
  // silently turn "twenty thousand" into "one thousand".
  const marathi: Record<string, string> = {
    दहा: '10', अकरा: '11', बारा: '12', तेरा: '13', चौदा: '14', पंधरा: '15',
    सोळा: '16', सतरा: '17', अठरा: '18', एकोणीस: '19', वीस: '20', चाळीस: '40',
    पन्नास: '50', सत्तर: '70', ऐंशी: '80', नव्वद: '90', शंभर: '100',
  };
  const amountText = q.replace(goal, ' ').replace(action, ' ')
    .replace(/\b(?:my|our|the|for|this|to|at|please|of|week|weekly|month|monthly|haft\w*|mahin\w*|rupees?|inr)\b|(?:इस|या)\s+|(?:हफ्ते|हफ़्ते|सप्ताह|आठवड्यातील|आठवड्यात|आठवड्याचे|आठवड्याचा|महीने|महिन्यातील|महिन्यात|महिन्याचे|महिन्याचा|माह)|(?:की|का|के|को|लिए|रुपये|रुपए)(?=\s|$)|₹/gu, ' ')
    .replace(/[\p{L}\p{M}]+/gu, word => marathi[word] ?? word);
  if (/[-−]\s*[\d०-९]|\bminus\b|माइनस/u.test(amountText) || !isAmountReply(amountText)) return 'invalid';
  const amount = extractAmountDetailed(amountText);
  const paise = amount && !amount.ambiguous ? parseTarget(String(amount.value)) : null;
  return paise === null ? 'invalid' : { period: week ? 'week' : 'month', paise };
}
