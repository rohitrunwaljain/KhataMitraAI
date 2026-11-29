import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { NativeSpeechTest } from '../components/native-speech-test';

test('Profile native diagnostic reports browser results and stops through the native API', () => {
  const segment = (isFinal: boolean, transcript: string) => Object.assign([{ transcript }], { isFinal });
  class MockRecognition {
    static latest: MockRecognition;
    lang = '';
    continuous = true;
    interimResults = false;
    processLocally = false;
    stops = 0;
    onstart?: () => void;
    onresult?: (event: { results: ReturnType<typeof segment>[] }) => void;
    onerror?: (event: { error: string; message: string }) => void;
    onend?: () => void;
    constructor() { MockRecognition.latest = this; }
    start() {}
    stop() { this.stops++; }
    abort() {}
  }

  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { webkitSpeechRecognition: MockRecognition },
  });
  const activity: boolean[] = [];
  let renderer!: ReactTestRenderer;
  try {
    act(() => {
      renderer = create(createElement(NativeSpeechTest, {
        blocked: false, onActiveChange: (active) => activity.push(active),
      }));
    });
    act(() => renderer.root.findByType('select').props.onChange({ target: { value: 'mr-IN' } }));
    act(() => renderer.root.findAllByType('button')[0].props.onClick());
    const recognition = MockRecognition.latest;
    assert.equal(recognition.lang, 'mr-IN');
    assert.equal(recognition.continuous, false);
    assert.equal(recognition.interimResults, true);
    assert.equal(recognition.processLocally, false);
    act(() => {
      recognition.onstart?.();
      recognition.onresult?.({ results: [segment(false, 'पाच')] });
    });
    assert.match(JSON.stringify(renderer.toJSON()), /पाच/);
    act(() => renderer.root.findAllByType('button')[1].props.onClick());
    assert.equal(recognition.stops, 1);
    assert.deepEqual(activity, [true]);
    act(() => {
      recognition.onresult?.({ results: [segment(true, 'पाच हजार')] });
      recognition.onerror?.({ error: 'network', message: 'example error' });
      recognition.onend?.();
    });
    const output = JSON.stringify(renderer.toJSON());
    assert.match(output, /पाच हजार/);
    assert.match(output, /network/);
    assert.match(output, /Ended/);
    assert.deepEqual(activity, [true, false]);
  } finally {
    if (renderer) act(() => renderer.unmount());
    if (descriptor) Object.defineProperty(globalThis, 'window', descriptor);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
