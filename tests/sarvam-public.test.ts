import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { GET, POST } from '../app/api/speech/sarvam/route';

function wav(marker: number, samples = 1600) {
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(16000, 24);
  bytes.writeUInt32LE(32000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(samples * 2, 40);
  bytes.writeInt16LE(marker, 44);
  return new Uint8Array(bytes);
}

test('public Sarvam sessions need no credentials and enforce audio, replay, IP and usage limits', async (context) => {
  const restore = { ...process.env };
  const key = randomBytes(24).toString('hex');
  const url = 'https://preview.example.test/api/speech/sarvam';
  const get = (cookie?: string) => GET(new Request(url, { headers: cookie ? { cookie } : {} }));
  const session = () => get().headers.get('set-cookie')?.split(';')[0] ?? '';
  const request = (cookie: string, clip: Uint8Array, ip = '192.0.2.8', site = 'same-origin') => new Request(url, {
    method: 'POST',
    headers: { cookie, 'content-type': 'audio/wav', 'sec-fetch-site': site,
      'x-test-client-ip': ip, 'x-sarvam-compare': '1' },
    body: new Uint8Array(clip),
  });
  try {
    delete process.env.SARVAM_API_KEY;
    delete process.env.SARVAM_DIAGNOSTIC_TOKEN;
    assert.deepEqual(await get().json(), { available: false });
    assert.equal((await POST(request('', wav(1)))).status, 503);

    process.env.SARVAM_API_KEY = key;
    process.env.SARVAM_DAILY_REQUESTS = '100';
    process.env.SARVAM_MAX_CONCURRENT = '1';
    process.env.SARVAM_IP_PER_MINUTE = '30';
    process.env.SARVAM_SESSION_PER_MINUTE = '12';
    process.env.SARVAM_CLIENT_IP_HEADER = 'x-test-client-ip';
    const mock = context.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      assert.equal(new Headers(init.headers).get('api-subscription-key'), key);
      assert.equal((init.body as FormData).get('mode'), 'verbatim');
      return Response.json({ transcript: 'ढाई हज़ार' });
    });

    const cookie = session();
    assert.match(cookie, /^khata-speech=/);
    assert.match(get().headers.get('set-cookie') ?? '', /HttpOnly; SameSite=Strict/);
    assert.equal(get(cookie).headers.get('set-cookie'), null, 'refresh keeps the same session');
    assert.equal((await POST(request(cookie.slice(0, -1), wav(1)))).status, 403);
    assert.equal((await POST(request(cookie, wav(1), '192.0.2.8', 'cross-site'))).status, 403);
    assert.equal((await POST(request(cookie, wav(1, 16000 * 15 + 1)))).status, 400);
    assert.equal(mock.mock.callCount(), 0);

    const first = await POST(request(cookie, wav(2)));
    assert.equal(first.status, 200);
    assert.equal((await first.json()).results[0].amount, 2500);
    assert.equal((await POST(request(session(), wav(2), '192.0.2.9'))).status, 409);
    assert.equal(mock.mock.callCount(), 1);

    process.env.SARVAM_SESSION_PER_MINUTE = '1';
    assert.equal((await POST(request(cookie, wav(3), '192.0.2.9'))).status, 429);
    process.env.SARVAM_IP_PER_MINUTE = '1';
    assert.equal((await POST(request(session(), wav(4)))).status, 429, 'new cookies do not reset the IP limit');

    process.env.SARVAM_SESSION_PER_MINUTE = '12';
    process.env.SARVAM_IP_PER_MINUTE = '30';
    let release!: (response: Response) => void;
    let entered!: () => void;
    const started = new Promise<void>((resolve) => { entered = resolve; });
    mock.mock.mockImplementationOnce(async () => {
      entered();
      return new Promise<Response>((resolve) => { release = resolve; });
    }, mock.mock.callCount());
    const pending = POST(request(session(), wav(5)));
    await started;
    try {
      assert.equal((await POST(request(session(), wav(6)))).status, 429);
    } finally {
      release(Response.json({}, { status: 402 }));
    }
    assert.equal((await pending).status, 503);

    process.env.SARVAM_DAILY_REQUESTS = '0';
    assert.equal((await POST(request(cookie, wav(7)))).status, 429);
    assert.deepEqual(await get(cookie).json(), { available: false });
  } finally {
    for (const name of ['SARVAM_API_KEY', 'SARVAM_DIAGNOSTIC_TOKEN', 'SARVAM_DAILY_REQUESTS',
      'SARVAM_MAX_CONCURRENT', 'SARVAM_IP_PER_MINUTE', 'SARVAM_SESSION_PER_MINUTE', 'SARVAM_CLIENT_IP_HEADER']) {
      if (restore[name] === undefined) delete process.env[name];
      else process.env[name] = restore[name];
    }
  }
});
