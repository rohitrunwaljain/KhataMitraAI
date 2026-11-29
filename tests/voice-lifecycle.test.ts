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
    onstart?: () => void;
    onend?: () => void;
    onerror?: (event: { error: string }) => void;
    onresult?: (event: { resultIndex: number; results: Array<Array<{ transcript: string }> & { isFinal: boolean }> }) => void;
    constructor() { recognitions.push(this); }
    start() {}
    abort() { this.onend?.(); }
    final(transcript: string) {
      this.onresult?.({
        resultIndex: 0,
        results: [Object.assign([{ transcript }], { isFinal: true })],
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
    act(() => first.final('Aaj paanch hazaar udhaar diye'));
    assert.equal(voice.state.micActive, false);
    assert.equal(voice.state.pendingTransaction?.amount, 5000);
    act(() => context.mock.timers.tick(50));
    assert.equal(spoken.length, 1);
    act(() => context.mock.timers.tick(5000));
    assert.equal(recognitions.length, 1, 'the mic stays closed during synthesis');
    act(() => {
      first.final('haan');
      spoken[0].onend?.();
      context.mock.timers.tick(250);
    });
    assert.equal(recognitions.length, 2);
    const second = recognitions[1];
    act(() => {
      second.onstart?.();
      context.mock.timers.tick(4000);
      second.onerror?.({ error: 'no-speech' });
      context.mock.timers.tick(250);
    });
    assert.equal(recognitions.length, 3);
    act(() => {
      recognitions[2].onstart?.();
      context.mock.timers.tick(5000);
      recognitions[2].final('Ramesh ke naam par');
      context.mock.timers.tick(50);
    });
    assert.equal(voice.state.pendingTransaction?.partyName, 'Ramesh');
    act(() => {
      spoken[1].onend?.();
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
