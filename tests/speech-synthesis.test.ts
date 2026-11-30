import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VoiceSpeaker } from '../lib/voice/speechSynthesis';

test('natural TTS completion resumes callers without cancelling completed playback', (context) => {
  const timerOptions = { apis: ['setTimeout'] } as unknown as Parameters<typeof context.mock.timers.enable>[0];
  context.mock.timers.enable(timerOptions);
  let utterance: Utterance | undefined;
  let cancellations = 0;
  let ended = 0;
  class Utterance {
    onstart?: () => void;
    onend?: () => void;
    onerror?: (event: { error: string }) => void;
    rate = 1;
    pitch = 1;
    volume = 1;
    lang = '';
    voice?: SpeechSynthesisVoice;
    constructor(readonly text: string) {}
  }
  const descriptors = Object.getOwnPropertyDescriptors(globalThis);
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { speechSynthesis: { getVoices: () => [], speak: (value: Utterance) => { utterance = value; value.onstart?.(); }, cancel: () => { cancellations++; } } },
  });
  Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: Utterance });
  try {
    const speaker = new VoiceSpeaker();
    speaker.speak('Save kar doon?', { onEnd: () => { ended++; } });
    context.mock.timers.tick(50);
    assert.ok(utterance);
    assert.equal(speaker.isSpeaking(), true);
    const cancellationsBeforeEnd = cancellations;
    utterance.onend?.();
    assert.equal(ended, 1);
    assert.equal(speaker.isSpeaking(), false);
    assert.equal(cancellations, cancellationsBeforeEnd, 'onend already means playback has completed');
  } finally {
    for (const name of ['window', 'SpeechSynthesisUtterance']) {
      const descriptor = descriptors[name];
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});
