import { timingSafeEqual } from 'node:crypto';
import { chargeSarvam, transcribe, type Mode } from '@/lib/voice/sarvamServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const maxBytes = 2 * 1024 * 1024;
const extensions: Record<string, string> = {
  'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a',
};
const budgets: number[] = [];

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function GET(request: Request) {
  const token = process.env.SARVAM_DIAGNOSTIC_TOKEN?.trim() ?? '';
  const configured = Boolean(process.env.SARVAM_API_KEY?.trim() && token);
  return reply({ configured, authorized: configured && authorized(request, token), requiresToken: true });
}

function authorized(request: Request, token: string) {
  if (!token) return false;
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

export async function POST(request: Request) {
  const key = process.env.SARVAM_API_KEY?.trim();
  const token = process.env.SARVAM_DIAGNOSTIC_TOKEN?.trim() ?? '';
  if (!key || !token) return reply({ error: 'Sarvam is not configured on this server.' }, 503);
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
  const modes: Mode[] = request.headers.get('x-sarvam-compare') === '1'
    ? ['verbatim', 'transcribe'] : ['verbatim'];
  const now = Date.now();
  while (budgets.length && now - budgets[0] >= 60000) budgets.shift();
  if (budgets.length + modes.length > 12) return reply({ error: 'Diagnostic limit reached. Retry in one minute.' }, 429);
  const release = chargeSarvam(modes.length);
  if (!release) return reply({ error: 'Sarvam daily or concurrent limit reached.' }, 429);
  budgets.push(...modes.map(() => now));
  try {
    return reply({ results: await Promise.all(modes.map((mode) => transcribe(key, clip, extension, mode, 'hi-IN'))) });
  } finally { release(); }
}
