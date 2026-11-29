import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { GET, POST } from '../app/api/diagnostics/sarvam/route';

test('Sarvam diagnostic gates requests and compares the same clip with server-only credentials', async (context) => {
  const key = randomBytes(24).toString('hex');
  const token = randomBytes(24).toString('hex');
  const savedKey = process.env.SARVAM_API_KEY;
  const savedToken = process.env.SARVAM_DIAGNOSTIC_TOKEN;
  try {
    delete process.env.SARVAM_API_KEY;
    delete process.env.SARVAM_DIAGNOSTIC_TOKEN;
    const url = 'https://preview.example.test/api/diagnostics/sarvam';
    assert.deepEqual(await GET(new Request(url)).json(), { configured: false, authorized: false, requiresToken: true });
    const body = Uint8Array.of(1, 2, 3);
    const request = (headers?: Record<string, string>) => new Request(url, {
      method: 'POST', body, headers: { 'content-type': 'audio/webm;codecs=opus', ...headers },
    });
    assert.equal((await POST(request())).status, 503);

    process.env.SARVAM_API_KEY = key;
    assert.equal((await POST(request())).status, 503);
    process.env.SARVAM_DIAGNOSTIC_TOKEN = token;
    const mockedFetch = context.mock.method(globalThis, 'fetch', async (endpoint: string, init: RequestInit) => {
      assert.equal(endpoint, 'https://api.sarvam.ai/speech-to-text');
      assert.equal(new Headers(init.headers).get('api-subscription-key'), key);
      assert.equal(new Headers(init.headers).has('x-sarvam-diagnostic-token'), false);
      const form = init.body as FormData;
      assert.equal(form.get('model'), 'saaras:v4');
      assert.equal(form.get('language_code'), 'hi-IN');
      assert.deepEqual(new Uint8Array(await (form.get('file') as File).arrayBuffer()), body);
      return Response.json({ transcript: form.get('mode') === 'verbatim' ? 'दो हजार पाँच सौ' : '200500' });
    });
    assert.deepEqual(await GET(new Request(url)).json(), { configured: true, authorized: false, requiresToken: true });
    assert.equal((await POST(request())).status, 403);
    assert.equal((await POST(request({ 'x-sarvam-diagnostic-token': token, 'sec-fetch-site': 'cross-site' }))).status, 403);
    assert.equal((await POST(request({ 'x-sarvam-diagnostic-token': token, 'content-type': 'text/plain' }))).status, 415);
    assert.equal(mockedFetch.mock.callCount(), 0);

    const response = await POST(request({
      'x-sarvam-diagnostic-token': token, 'x-sarvam-compare': '1', 'sec-fetch-site': 'same-origin',
    }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    assert.ok(!raw.includes(key) && !raw.includes(token));
    const { results } = JSON.parse(raw);
    assert.deepEqual(results.map(({ mode, amount }: { mode: string; amount: number }) => [mode, amount]),
      [['verbatim', 2500], ['transcribe', 200500]]);
    assert.equal(mockedFetch.mock.callCount(), 2);
    assert.equal((await GET(new Request(url, {
      headers: { 'x-sarvam-diagnostic-token': token },
    })).json()).authorized, true);
    const conversation = await POST(request({
      'x-sarvam-diagnostic-token': token, 'x-sarvam-purpose': 'conversation',
      'x-sarvam-locale': 'hi-IN', 'x-sarvam-compare': '1',
    }));
    assert.equal((await conversation.json()).results.length, 1);
    assert.equal(mockedFetch.mock.callCount(), 3);
  } finally {
    if (savedKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = savedKey;
    if (savedToken === undefined) delete process.env.SARVAM_DIAGNOSTIC_TOKEN;
    else process.env.SARVAM_DIAGNOSTIC_TOKEN = savedToken;
  }
});
