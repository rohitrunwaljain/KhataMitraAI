import { normalizeNameText, stripNamePhrase } from './customerName';

export type NamePrompt = 'standalone' | 'phrase';

function normalizeDiagnosticText(text: string): string {
  return normalizeNameText(text).toLocaleLowerCase('en-IN')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

export function matchesExpectedName(
  transcript: string,
  expectedNames: readonly string[],
  prompt: NamePrompt,
): boolean {
  const candidate = normalizeDiagnosticText(prompt === 'phrase'
    ? stripNamePhrase(normalizeNameText(transcript)) : transcript);
  return !!candidate && expectedNames.some((name) => normalizeDiagnosticText(name) === candidate);
}
