export type NamePrompt = 'standalone' | 'phrase';

function normalizeDiagnosticText(text: string): string {
  return text.normalize('NFC').toLocaleLowerCase('en-IN')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

export function matchesExpectedName(
  transcript: string,
  expectedNames: readonly string[],
  prompt: NamePrompt,
): boolean {
  let candidate = normalizeDiagnosticText(transcript);
  if (prompt === 'phrase') {
    const suffix = / (?:ke|के) (?:naam|नाम) (?:par|pe|पर|पे)$/u;
    candidate = candidate.replace(suffix, '');
  }
  return !!candidate && expectedNames.some((name) => normalizeDiagnosticText(name) === candidate);
}
