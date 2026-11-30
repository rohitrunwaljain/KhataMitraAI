import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useVoice } from '../hooks/use-voice';
import { DEFAULT_SETTINGS } from '../lib/types';
import type { PendingTransaction } from '../lib/voice/conversation';
import { createVoiceEndpoint } from '../lib/voice/sarvamRecognition';
import { parseCommand } from '../lib/parser/parseCommand';

test('Sarvam verbatim Udhaar command preserves direction and full customer name', () => {
  for (const transcript of [
    'Ramesh Kumar ke naam par dhai hazaar rupaye udhaar diye',
    'रमेश कुमार के नाम पर ढाई हज़ार रुपए उधार दिए।',
  ]) {
    const result = parseCommand(transcript);
    assert.equal(result.transaction?.type, 'udhaar_given');
    assert.equal(result.transaction?.amount, 2500);
    assert.match(result.transaction?.partyName ?? '', /^(?:Ramesh Kumar|रमेश कुमार)$/u);
  }
});

test('voice endpoint requires sustained speech, tolerates pauses and times out on silence', () => {
  const endpoint = createVoiceEndpoint();
  assert.equal(endpoint(0.04, 40), 'waiting');
  assert.equal(endpoint(0, 80), 'waiting');
  assert.equal(endpoint(0.04, 120), 'waiting');
  assert.equal(endpoint(0.04, 160), 'speech-start');
  assert.equal(endpoint(0, 500), 'speech');
  assert.equal(endpoint(0.04, 680), 'speech');
  assert.equal(endpoint(0, 1320), 'speech');
  assert.equal(endpoint(0, 1330), 'end');
  assert.equal(createVoiceEndpoint()(0, 12000), 'no-speech');
});

test('Sarvam reuses one mic stream, disables it during TTS, and falls back after provider failure', async (context) => {
  const timerOptions = { apis: ['setTimeout', 'setInterval', 'Date'] } as unknown as Parameters<typeof context.mock.timers.enable>[0];
  context.mock.timers.enable(timerOptions);
  let level = 0;
  let micOpen = 0;
  let browserStarts = 0;
  let posts = 0;
  let getUserMediaCalls = 0;
  let microphoneTrack: { enabled: boolean; stop: () => void } | undefined;
  let fail = false;
  let available = true;
  let releaseStatus!: () => void;
  const spoken: Utterance[] = [];
  const microphoneReactivationMs: number[] = [];
  const saved: PendingTransaction[] = [];
  const queries: string[] = [];
  const transcripts = [
    'रमेश कुमार के नाम पर ढाई हज़ार रुपए उधार दिए।',
    'नहीं, तीन हज़ार पाँच सौ।',
    'हाँ।',
    'आज का पूरा हिसाब बताओ।',
  ];

  class Audio {
    sampleRate = 16000;
    destination = {};
    processor = { onaudioprocess: null as null | ((event: { inputBuffer: { getChannelData: () => Float32Array } }) => void),
      connect() {}, disconnect() {} };
    async resume() {}
    async close() {}
    createAnalyser() {
      return {
        fftSize: 1024,
        disconnect() {},
        getFloatTimeDomainData: (samples: Float32Array) => {
          samples.fill(level);
          this.processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => samples } });
        },
      };
    }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createScriptProcessor() { return this.processor; }
  }

  class BrowserRecognition {
    onstart?: () => void;
    start() { browserStarts++; this.onstart?.(); }
    abort() {}
  }

  class Utterance {
    onstart?: () => void;
    onend?: () => void;
    constructor(readonly text: string) {}
  }

  const globals = {
    performance: { now: () => Date.now() },
    window: {
      SpeechRecognition: BrowserRecognition,
      speechSynthesis: {
        getVoices: () => [],
        speak(utterance: Utterance) {
          assert.equal(microphoneTrack?.enabled, false, 'microphone track is muted while Mitra speaks');
          spoken.push(utterance);
          utterance.onstart?.();
        },
        cancel() {},
      },
    },
    SpeechSynthesisUtterance: Utterance,
    AudioContext: Audio,
    navigator: {
      userAgent: 'Android Mobile Chrome/145.0',
      mediaDevices: {
        async getUserMedia() {
          getUserMediaCalls++;
          micOpen++;
          let stopped = false;
          microphoneTrack = {
            enabled: true,
            stop() { if (!stopped) { stopped = true; micOpen--; } },
          };
          return { getTracks: () => [microphoneTrack], getAudioTracks: () => [microphoneTrack] };
        },
      },
    },
    fetch: async (_url: string, init?: RequestInit) => {
      if (init?.method !== 'POST') {
        await new Promise<void>((resolve) => { releaseStatus = resolve; });
        return Response.json({ available });
      }
      assert.equal(microphoneTrack?.enabled, false, 'mic samples are disabled during the paid transcription request');
      assert.equal(_url, '/api/speech/sarvam');
      assert.equal(new Headers(init.headers).get('content-type'), 'audio/wav');
      assert.equal(new Headers(init.headers).get('x-sarvam-diagnostic-token'), null);
      assert.ok((init.body as Blob).size > 44);
      assert.equal(new Headers(init.headers).get('x-sarvam-compare'), null);
      posts++;
      return fail ? Response.json({}, { status: 503 }) : Response.json({
        results: [{ transcript: transcripts.shift(), durationMs: 120 }],
      });
    },
  };
  const descriptors = Object.getOwnPropertyDescriptors(globalThis);
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { configurable: true, value });

  let voice!: ReturnType<typeof useVoice>;
  function Harness() {
    voice = useVoice(DEFAULT_SETTINGS, async (entry) => { saved.push(entry); return 'saved-1'; },
      async (query) => { queries.push(query.type); return { text: 'Summary', speech: 'आज का हिसाब।' }; });
    return null;
  }
  let renderer: ReactTestRenderer | undefined;
  async function utterance() {
    assert.equal(micOpen, 1, JSON.stringify({ engine: voice.state.activeEngine, micActive: voice.state.micActive, activating: voice.state.activating, notice: voice.state.recognitionNotice, state: voice.state.state }));
    level = 0.04;
    await act(async () => { context.mock.timers.tick(160); });
    level = 0;
    await act(async () => { context.mock.timers.tick(680); });
    assert.equal(micOpen, fail ? 0 : 1, 'successful turns reuse the stream; provider failure releases it before browser fallback');
    assert.equal(microphoneTrack?.enabled, false, 'the stream is muted while the transcript is interpreted');
    await act(async () => { context.mock.timers.tick(55); });
  }
  async function resume() {
    const endedAt = performance.now();
    await act(async () => {
      spoken.at(-1)?.onend?.();
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    if (!['success', 'idle'].includes(voice.state.state)) {
      assert.equal(voice.state.micActive, true, 'microphone is ready as soon as TTS onend completes');
      assert.equal(micOpen, 1, 'the next short reply can be captured without another tap');
      microphoneReactivationMs.push(performance.now() - endedAt);
    }
  }
  try {
    await act(async () => { renderer = create(createElement(Harness)); });
    await act(async () => releaseStatus());
    await act(async () => voice.actions.toggleMic());
    assert.equal(micOpen, 1, 'Sarvam is ready before the user starts the session');
    await utterance();
    assert.equal(voice.state.pendingTransaction?.partyName, 'रमेश कुमार');
    assert.equal(voice.state.pendingTransaction?.type, 'udhaar_given');
    assert.equal(voice.state.pendingTransaction?.amount, 2500);
    assert.equal(saved.length, 0);
    assert.ok(voice.state.debug?.timings?.['Speech end → spoken response'] !== undefined);
    await resume();
    await utterance();
    assert.equal(getUserMediaCalls, 1, 'conversation turns reuse the original microphone stream');
    assert.equal(voice.state.pendingTransaction?.amount, 3500);
    assert.equal(saved.length, 0);
    await resume();
    await utterance();
    assert.deepEqual(saved.map(({ amount }) => amount), [3500]);
    assert.equal(posts, 3);
    await resume();
    assert.equal(voice.state.state, 'success');
    assert.equal(micOpen, 0);
    assert.ok(microphoneReactivationMs.length >= 2);
    assert.ok(microphoneReactivationMs.every((latency) => latency < 250),
      `mocked TTS-to-mic handoffs should not contain the old 250 ms wait: ${microphoneReactivationMs.join(', ')}`);

    await act(async () => voice.actions.toggleMic());
    await utterance();
    assert.deepEqual(queries, ['today_summary']);
    assert.match(spoken.at(-1)?.text ?? '', /आज का हिसाब/);
    await resume();

    fail = true;
    await act(async () => {
      voice.actions.toggleMic();
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    // On provider failure the browser uses its own mic session.
    await utterance();
    assert.equal(posts, 5);
    assert.equal(browserStarts, 1);
    assert.match(voice.state.recognitionNotice ?? '', /Browser recognition/);
    assert.equal(saved.length, 1);

    // A fresh key-free session must go directly to browser, with no paid POST.
    act(() => { renderer?.unmount(); });
    available = false;
    await act(async () => { renderer = create(createElement(Harness)); });
    await act(async () => voice.actions.toggleMic());
    await act(async () => releaseStatus());
    assert.equal(voice.state.activeEngine, 'browser');
    assert.equal(voice.state.micActive, true);
    assert.equal(browserStarts, 2);
    assert.equal(posts, 5);
    assert.equal(micOpen, 0);
  } finally {
    if (renderer) act(() => renderer?.unmount());
    for (const name of Object.keys(globals)) {
      const descriptor = descriptors[name];
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});
