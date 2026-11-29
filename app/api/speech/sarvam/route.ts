import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { chargeSarvam, dailyBudgetRemaining, transcribe, usageLimit } from '@/lib/voice/sarvamServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const cookieName = 'khata-speech';
const sessionAge = 86400;
const maxSeconds = 15;
const maxBytes = maxSeconds * 48000 * 2 + 44;
const windowMs = 60000;
const sessions = new Map<string, number[]>();
const ips = new Map<string, number[]>();
const seenAudio = new Map<string, number>();
let activeUploads = 0;

function reply(body: object, status = 200, cookie?: string) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  if (cookie) headers.set('Set-Cookie', cookie);
  if (status === 429) headers.set('Retry-After', '60');
  return Response.json(body, { status, headers });
}

function signature(id: string, key: string) {
  return createHmac('sha256', key).update('khata-transaction-speech-v1:' + id).digest('hex');
}

function verifiedSession(request: Request, key: string) {
  const token = request.headers.get('cookie')?.split(/;\s*/).find((part) => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  if (!token) return;
  const [uuid, expiresAt, hash, extra] = token.split('.');
  if (extra !== undefined || !/^[a-f\d-]{36}$/.test(uuid) || !/^\d{10}$/.test(expiresAt ?? '') || !/^[a-f\d]{64}$/.test(hash ?? '')) return;
  if (Number(expiresAt) <= Math.floor(Date.now() / 1000)) return;
  if (timingSafeEqual(Buffer.from(hash), Buffer.from(signature(uuid + '.' + expiresAt, key)))) return uuid;
}

function requestIp(request: Request) {
  const header = process.env.SARVAM_CLIENT_IP_HEADER?.trim();
  // Only set this for a header overwritten by the trusted ingress.
  const candidate = header ? request.headers.get(header)?.split(',').at(-1)?.trim() : undefined;
  return candidate && isIP(candidate) ? candidate.toLowerCase() : 'shared';
}

export function GET(request: Request) {
  const key = process.env.SARVAM_API_KEY?.trim();
  const available = Boolean(key && dailyBudgetRemaining() && usageLimit(process.env.SARVAM_MAX_CONCURRENT, 3, 100));
  if (!key || !available || verifiedSession(request, key)) return reply({ available });
  const expires = Math.floor(Date.now() / 1000) + sessionAge;
  const id = randomUUID() + '.' + expires;
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return reply({ available }, 200,
    `${cookieName}=${id}.${signature(id, key)}; Max-Age=${sessionAge}; Path=/api/speech/sarvam; HttpOnly; SameSite=Strict${secure}`);
}

async function readWav(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return;
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 5000);
  const bytes = Buffer.alloc(Math.min(maxBytes, Number(request.headers.get('content-length')) || maxBytes));
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > bytes.length) return;
      bytes.set(value, offset);
      offset += value.length;
    }
  } finally {
    clearTimeout(timeout);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  if (timedOut || offset < 46) return;
  // Accept only our canonical mono, 16-bit PCM WAV. Count actual samples, not declared duration.
  const rate = bytes.readUInt32LE(24);
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.readUInt32LE(4) !== offset - 8 ||
      bytes.toString('ascii', 8, 16) !== 'WAVEfmt ' || bytes.readUInt32LE(16) !== 16 ||
      bytes.readUInt16LE(20) !== 1 || bytes.readUInt16LE(22) !== 1 || rate < 8000 || rate > 48000 ||
      bytes.readUInt32LE(28) !== rate * 2 || bytes.readUInt16LE(32) !== 2 || bytes.readUInt16LE(34) !== 16 ||
      bytes.toString('ascii', 36, 40) !== 'data' || bytes.readUInt32LE(40) !== offset - 44 ||
      (offset - 44) % 2 || (offset - 44) / (rate * 2) > maxSeconds) return;
  return bytes.subarray(0, offset);
}

function prune(now: number) {
  for (const map of [sessions, ips]) {
    for (const [id, attempts] of map) if (now - attempts.at(-1)! >= windowMs) map.delete(id);
  }
  for (const [digest, accepted] of seenAudio) if (now - accepted >= windowMs) seenAudio.delete(digest);
}

export async function POST(request: Request) {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) return reply({ error: 'Sarvam unavailable' }, 503);
  const site = request.headers.get('sec-fetch-site');
  const session = verifiedSession(request, key);
  if (!session || (site && site !== 'same-origin')) return reply({ error: 'Invalid voice session' }, 403);
  if (request.headers.get('content-type') !== 'audio/wav') return reply({ error: 'Expected PCM WAV' }, 415);
  const length = request.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > maxBytes)) return reply({ error: 'Recording too large' }, 413);
  const locale = request.headers.get('x-sarvam-locale') ?? 'hi-IN';
  if (!['hi-IN', 'mr-IN', 'en-IN'].includes(locale)) return reply({ error: 'Invalid language' }, 400);
  if (!dailyBudgetRemaining()) return reply({ error: 'Daily voice limit reached' }, 429);

  // Count upload attempts as well as successful requests, before reading the body.
  const now = Date.now();
  prune(now);
  const ip = requestIp(request);
  const perSession = (sessions.get(session) ?? []).filter((at) => now - at < windowMs);
  const perIp = (ips.get(ip) ?? []).filter((at) => now - at < windowMs);
  if (perSession.length >= usageLimit(process.env.SARVAM_SESSION_PER_MINUTE, 12, 1000) ||
      perIp.length >= usageLimit(process.env.SARVAM_IP_PER_MINUTE, 30, 10000)) {
    return reply({ error: 'Voice rate limit reached' }, 429);
  }
  sessions.set(session, [...perSession, now]);
  ips.set(ip, [...perIp, now]);

  if (activeUploads >= 8) return reply({ error: 'Voice uploads are busy' }, 429);
  activeUploads++;
  const bytes = await readWav(request).catch(() => undefined).finally(() => { activeUploads--; });
  if (!bytes) return reply({ error: 'Invalid recording or duration over 15 seconds' }, 400);
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (seenAudio.has(digest)) return reply({ error: 'Duplicate recording' }, 409);
  const release = chargeSarvam(1);
  if (!release) return reply({ error: 'Daily or concurrent voice limit reached' }, 429);
  seenAudio.set(digest, Date.now());
  try {
    const result = await transcribe(key, new Blob([new Uint8Array(bytes)], { type: 'audio/wav' }), 'wav', 'verbatim', locale);
    return 'error' in result ? reply({ error: 'Sarvam service unavailable' }, 503) : reply({ results: [result] });
  } finally { release(); }
}
