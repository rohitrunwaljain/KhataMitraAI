import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useVoice } from '../hooks/use-voice';
import { DEFAULT_SETTINGS } from '../lib/types';
import type { PendingTransaction } from '../lib/voice/conversation';

test('one tap requests recognition, retries within the spoken reply window, and preserves the draft', async (context) => {
  // Node 22+ accepts options, while the project's Node 20 types still expect an array.
  const timerOptions = { apis: ['setTimeout', 'Date'] } as unknown as Parameters<typeof context.mock.timers.enable>[0];
  context.mock.timers.enable(timerOptions);
  const recognitions: MockRecognition[] = [];
  const spoken: MockUtterance[] = [];
  const saved: PendingTransaction[] = [];
  let permissionChecks = 0;

  class MockRecognition {
    lang?: string;
    maxAlternatives?: number;
    onspeechstart?: () => void;
    onspeechend?: () => void;
    onstart?: () => void;
    onend?: () => void;
    onerror?: (event: { error: string }) => void;
    onresult?: (event: { resultIndex: number; results: Array<Array<{ transcript: string }> & { isFinal: boolean }> }) => void;
    constructor() { recognitions.push(this); }
    start() {}
    abort() { this.onend?.(); }
    result(isFinal: boolean, ...transcripts: string[]) {
      this.onresult?.({
        resultIndex: 0,
        results: [Object.assign(transcripts.map((transcript) => ({ transcript })), { isFinal })],
      });
    }
  }

  class MockUtterance {
    onstart?: () => void;
    onend?: () => void;
    constructor(readonly text: string) {}
  }

  const globals = {
    window: {
      SpeechRecognition: MockRecognition,
      speechSynthesis: {
        getVoices: () => [],
        speak: (utterance: MockUtterance) => { spoken.push(utterance); utterance.onstart?.(); },
        cancel: () => {},
      },
    },
    SpeechSynthesisUtterance: MockUtterance,
    navigator: {
      permissions: {
        async query() { permissionChecks++; return { state: 'prompt' }; },
      },
    },
  };
  const descriptors = Object.getOwnPropertyDescriptors(globalThis);
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { configurable: true, value });
  }

  let voice!: ReturnType<typeof useVoice>;
  function Harness() {
    voice = useVoice(
      { ...DEFAULT_SETTINGS },
      async (entry) => { saved.push(entry); return 'stored-1'; },
      async () => ({ text: '', speech: '' }),
    );
    return null;
  }

  let renderer: ReactTestRenderer | undefined;
  try {
    act(() => { renderer = create(createElement(Harness)); });
    await act(async () => { voice.actions.toggleMic(); });
    assert.equal(permissionChecks, 1);
    assert.equal(recognitions.length, 1);
    assert.equal(voice.state.activating, true);
    assert.equal(voice.state.micActive, false);

    const first = recognitions[0];
    act(() => first.onstart?.());
    assert.equal(voice.state.micActive, true);
    act(() => first.result(true, 'Aaj paanch hazaar udhaar diye'));
    assert.equal(voice.state.micActive, false);
    assert.equal(voice.state.pendingTransaction?.amount, 5000);
    act(() => context.mock.timers.tick(50));
    assert.equal(spoken.length, 1);
    act(() => context.mock.timers.tick(5000));
    assert.equal(recognitions.length, 1, 'the mic stays closed during synthesis');
    act(() => {
      first.result(true, 'haan');
      spoken[0].onend?.();
      context.mock.timers.tick(250);
    });
    assert.equal(recognitions.length, 2);
    const second = recognitions[1];
    assert.equal(second.lang, 'hi-IN');
    assert.equal(second.maxAlternatives, 5);
    assert.equal(voice.state.debug?.recognitionLanguage, 'hi-IN');
    assert.equal(voice.state.debug?.rawTranscript, '', 'previous transaction text clears on the name turn');
    assert.equal(voice.state.debug?.intent, undefined);
    assert.equal(voice.state.debug?.state, 'awaiting_name');
    act(() => {
      second.onstart?.();
      context.mock.timers.tick(4000);
      second.onspeechstart?.();
      second.result(false, 'रमेश');
      second.onspeechend?.();
      second.onend?.();
      context.mock.timers.tick(50);
    });
    assert.equal(recognitions.length, 2, 'a name turn with speech but no final ends the attempt');
    assert.equal(voice.state.pendingTransaction?.partyName, undefined);
    act(() => {
      spoken[1].onend?.();
      context.mock.timers.tick(250);
    });
    assert.equal(recognitions.length, 3);
    assert.equal(voice.state.debug?.history?.[0]?.interimTranscript, 'रमेश');
    assert.equal(voice.state.debug?.history?.[0]?.outcome, 'Browser ended without a final name');
    act(() => {
      recognitions[2].onstart?.();
      context.mock.timers.tick(10100);
      recognitions[2].onspeechstart?.();
      recognitions[2].result(false, 'Ramesh');
    });
    assert.equal(voice.state.debug?.interimTranscript, 'Ramesh');
    act(() => context.mock.timers.tick(3000));
    assert.equal(voice.state.micActive, true, 'original reply deadline cannot stop active speech');
    assert.equal(voice.state.state, 'awaiting_name');
    act(() => {
      recognitions[2].onspeechend?.();
      context.mock.timers.tick(5000);
    });
    assert.equal(voice.state.micActive, true, 'recognizer waits for delayed final text');
    const nameAlternatives = ['Ramesh ke naam par', 'Ramesh', 'ramesh', 'Ramesh ke naam pe', 'Ramesh.'];
    act(() => {
      recognitions[2].result(true, ...nameAlternatives);
      context.mock.timers.tick(50);
    });
    assert.deepEqual(voice.state.debug?.alternatives, nameAlternatives);
    assert.equal(voice.state.debug?.rawTranscript, nameAlternatives[0]);
    assert.equal(voice.state.debug?.interimTranscript, 'Ramesh');
    assert.equal(voice.state.pendingTransaction?.partyName, 'Ramesh');
    act(() => {
      spoken[2].onend?.();
      context.mock.timers.tick(250);
      recognitions[3].onstart?.();
      context.mock.timers.tick(12000);
    });
    assert.equal(voice.state.timedOut, true);
    assert.equal(voice.state.micActive, false);
    assert.equal(voice.state.pendingTransaction?.amount, 5000);
    assert.equal(saved.length, 0);
    act(() => voice.actions.toggleMic());
    act(() => recognitions[4].onerror?.({ error: 'not-allowed' }));
    assert.equal(voice.state.error, 'mic-denied');
    assert.equal(voice.state.pendingTransaction?.partyName, 'Ramesh');
    await act(async () => { voice.actions.manualConfirm(); });
    assert.equal(saved.length, 1);
    assert.equal(saved[0].amount, 5000);
  } finally {
    if (renderer) act(() => renderer?.unmount());
    for (const name of Object.keys(globals)) {
      const descriptor = descriptors[name];
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});
