import { extractAmount } from '@/lib/parser/numbers';

const endpoint = 'https://api.sarvam.ai/speech-to-text';

export type Mode = 'verbatim' | 'transcribe';

export async function transcribe(key: string, clip: Blob, extension: string, mode: Mode, locale: string) {
  const form = new FormData();
  form.set('file', clip, `clip.${extension}`);
  form.set('model', 'saaras:v4');
  form.set('mode', mode);
  form.set('language_code', locale);
  const started = performance.now();
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'api-subscription-key': key },
      body: form,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      const error = ({
        401: 'Sarvam rejected the server API key.',
        403: 'Sarvam denied access. Check the key and account permissions.',
        402: 'Sarvam credits are unavailable.',
        429: 'Sarvam is rate limiting requests. Try again shortly.',
      } as Record<number, string>)[response.status] ?? 'Sarvam could not process this recording.';
      return { mode, error };
    }
    const payload = await response.json() as { transcript?: unknown };
    if (typeof payload.transcript !== 'string') return { mode, error: 'Sarvam returned an invalid response.' };
    return {
      mode,
      transcript: payload.transcript,
      amount: extractAmount(payload.transcript),
      durationMs: Math.round(performance.now() - started),
    };
  } catch {
    return { mode, error: 'Sarvam did not respond. Try again.' };
  }
}

export function usageLimit(value: string | undefined, fallback: number, max: number) {
  const amount = Number(value?.trim() || fallback);
  return Number.isSafeInteger(amount) && amount >= 0 && amount <= max ? amount : fallback;
}

const globals = globalThis as typeof globalThis & {
  khataSarvamBudget?: { day: string; calls: number; concurrent: number };
};
const budget = globals.khataSarvamBudget ??= { day: '', calls: 0, concurrent: 0 };

export function dailyBudgetRemaining() {
  const today = new Date().toISOString().slice(0, 10);
  if (budget.day !== today) {
    budget.day = today;
    budget.calls = 0;
  }
  return Math.max(0, usageLimit(process.env.SARVAM_DAILY_REQUESTS, 200, 100000) - budget.calls);
}

export function chargeSarvam(count: number): (() => void) | undefined {
  const simultaneous = usageLimit(process.env.SARVAM_MAX_CONCURRENT, 3, 100);
  if (count > dailyBudgetRemaining() || budget.concurrent + count > simultaneous) return;
  budget.calls += count;
  budget.concurrent += count;
  return () => { budget.concurrent -= count; };
}
