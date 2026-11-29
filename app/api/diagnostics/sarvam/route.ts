import { timingSafeEqual } from 'node:crypto';
import { extractAmount } from '@/lib/parser/numbers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const endpoint = 'https://api.sarvam.ai/speech-to-text';
const maxBytes = 2 * 1024 * 1024;
const extensions: Record<string, string> = {
  'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a',
};
const budgets: number[] = [];

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function localDevelopment(request: Request) {
  const host = new URL(request.url).hostname;
  return process.env.NODE_ENV === 'development' && ['localhost', '127.0.0.1', '[::1]'].includes(host);
}

export function GET(request: Request) {
  const token = process.env.SARVAM_DIAGNOSTIC_TOKEN?.trim() ?? '';
  const requiresToken = Boolean(token) || !localDevelopment(request);
  const configured = Boolean(process.env.SARVAM_API_KEY?.trim() && (!requiresToken || token));
  return reply({
    configured,
    authorized: configured && authorized(request, token),
    requiresToken,
  });
}

function authorized(request: Request, token: string) {
  if (!token) return localDevelopment(request);
  const actual = Buffer.from(request.headers.get('x-sarvam-diagnostic-token') ?? '');
  const expected = Buffer.from(token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function readClip(request: Request, type: string) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: BlobPart[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(new Uint8Array(value));
    }
    return size ? new Blob(chunks, { type }) : null;
  } finally {
    reader.releaseLock();
  }
}

type Mode = 'verbatim' | 'transcribe';

async function transcribe(key: string, clip: Blob, extension: string, mode: Mode, locale: string) {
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

export async function POST(request: Request) {
  const key = process.env.SARVAM_API_KEY?.trim();
  const token = process.env.SARVAM_DIAGNOSTIC_TOKEN?.trim() ?? '';
  if (!key || (!token && !localDevelopment(request))) return reply({ error: 'Sarvam is not configured on this server.' }, 503);
  const site = request.headers.get('sec-fetch-site');
  if ((site && site !== 'same-origin') || !authorized(request, token)) {
    return reply({ error: 'Enter the correct diagnostic access token.' }, 403);
  }

  const type = request.headers.get('content-type')?.split(';')[0].toLowerCase() ?? '';
  const extension = Object.hasOwn(extensions, type) ? extensions[type] : undefined;
  if (!extension) return reply({ error: 'Unsupported recording format.' }, 415);
  if (Number(request.headers.get('content-length')) > maxBytes) return reply({ error: 'Recording is too large.' }, 413);

  const clip = await readClip(request, type).catch(() => null);
  if (!clip) return reply({ error: 'Record a nonempty clip under 2 MB.' }, 400);
  const conversation = request.headers.get('x-sarvam-purpose') === 'conversation';
  const locale = conversation ? request.headers.get('x-sarvam-locale') ?? 'hi-IN' : 'hi-IN';
  if (!['hi-IN', 'mr-IN', 'en-IN'].includes(locale)) return reply({ error: 'Unsupported recognition language.' }, 400);
  const modes: Mode[] = !conversation && request.headers.get('x-sarvam-compare') === '1'
    ? ['verbatim', 'transcribe'] : ['verbatim'];
  const now = Date.now();
  while (budgets.length && now - budgets[0] >= 60000) budgets.shift();
  if (budgets.length + modes.length > 12) return reply({ error: 'Diagnostic limit reached. Retry in one minute.' }, 429);
  budgets.push(...modes.map(() => now));

  return reply({ results: await Promise.all(modes.map((mode) => transcribe(key, clip, extension, mode, locale))) });
}
