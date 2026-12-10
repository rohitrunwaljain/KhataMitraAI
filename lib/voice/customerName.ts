// Normalize recognition formatting while retaining the name's script and letters.
export function normalizeNameText(text: string): string {
  return text.normalize('NFC').replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '')
    .replace(/\s+/gu, ' ').trim()
    .replace(/^[“”"‘’'«»]+|[“”"‘’'«»।॥.,!?…]+$/gu, '').trim();
}

export function stripNamePhrase(text: string): string {
  return text.replace(/[,;:]? (?:ke|के) (?:naam|नाम) (?:par|pe|पर|पे)(?: (?:likho|लिखो))?$/iu, '')
    .replace(/च्या नावावर$/u, '').trim();
}

// A choice between names or a fragment of the preceding utterance needs
// clarification. Never guess which customer should receive the entry.
export function hasNameChoice(text: string): boolean {
  return /(?:^|\s)(?:या\s+(?:फिर|फ़िर)|ya\s+(?:fir|phir)|किंवा|or)(?=$|\s|[।,.!?])/iu.test(normalizeNameText(text));
}
