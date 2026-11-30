import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useVoice } from '../hooks/use-voice';
import { DEFAULT_SETTINGS } from '../lib/types';

test('Auto starts browser recognition on the first tap while Sarvam status is still pending', async () => {
  let resolveStatus!: (response: Response) => void;
  let starts = 0;
  class Recognition {
    onstart?: () => void;
    onend?: () => void;
    onerror?: (event: { error: string }) => void;
    onresult?: (event: unknown) => void;
    onaudioend?: () => void;
    onspeechend?: () => void;
    onaudiostart?: () => void;
    onspeechstart?: () => void;
    onnomatch?: () => void;
    start() { starts++; this.onstart?.(); }
    abort() {}
  }
  class Utterance {
    onstart?: () => void;
    onend?: () => void;
    onerror?: (event: { error: string }) => void;
    constructor(readonly text: string) {}
  }
  class Audio {}
  const globals = {
    window: { SpeechRecognition: Recognition, speechSynthesis: { getVoices: () => [], speak() {}, cancel() {} } },
    SpeechSynthesisUtterance: Utterance,
    AudioContext: Audio,
    navigator: { userAgent: 'Chrome Desktop', mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } },
    fetch: async () => new Promise<Response>((resolve) => { resolveStatus = resolve; }),
  };
  const descriptors = Object.getOwnPropertyDescriptors(globalThis);
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { configurable: true, value });

  let voice!: ReturnType<typeof useVoice>;
  function Harness() {
    voice = useVoice(DEFAULT_SETTINGS, async () => 'saved', async () => ({ text: '', speech: '' }));
    return null;
  }
  let renderer: ReactTestRenderer | undefined;
  try {
    act(() => { renderer = create(createElement(Harness)); });
    await act(async () => { voice.actions.toggleMic(); });
    assert.equal(starts, 1);
    assert.equal(voice.state.activeEngine, 'browser');
    assert.equal(voice.state.micActive, true);
    assert.match(voice.state.recognitionNotice ?? '', /Browser recognition is active/);

    await act(async () => { resolveStatus(Response.json({ available: true })); });
    assert.equal(voice.state.activeEngine, 'browser', 'engine stays stable for the active conversation');
    assert.equal(voice.state.micActive, true);
  } finally {
    if (renderer) act(() => renderer?.unmount());
    for (const name of Object.keys(globals)) {
      const descriptor = descriptors[name];
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});
