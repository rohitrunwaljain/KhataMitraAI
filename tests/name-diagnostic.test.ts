import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesExpectedName } from '../lib/voice/nameDiagnostic';
import { getLocalLanguageStatus, supportsRecognitionPhrases, VoiceRecognizer } from '../lib/voice/speechRecognition';

test('diagnostic scoring compares names without replacing the transcript', () => {
  const expected = ['Ramesh Kumar', 'रमेश कुमार'];
  assert.equal(matchesExpectedName(' RAMESH  Kumar. ', expected, 'standalone'), true);
  assert.equal(matchesExpectedName('रमेश कुमार के नाम पर।', expected, 'phrase'), true);
  assert.equal(matchesExpectedName('Ramesh Kumar', expected, 'phrase'), true);
  assert.equal(matchesExpectedName('Ramesh Kumar ke naam par', expected, 'standalone'), false);
  assert.equal(matchesExpectedName('Suresh Kumar ke naam par', expected, 'phrase'), false);
  assert.equal(matchesExpectedName('Ramesh Kumar or Suresh Kumar', expected, 'phrase'), false);
  assert.equal(matchesExpectedName('रमेश कुमार', ['Ramesh Kumar'], 'standalone'), false);
});

test('diagnostic recognition reports untouched alternatives and only applies hints on device', async () => {
  class MockPhrase {
    constructor(readonly phrase: string, readonly boost: number) {}
  }
  class MockRecognition {
    static latest: MockRecognition;
    static async available(options: { langs: string[]; processLocally: boolean }) {
      assert.deepEqual(options, { langs: ['en-IN'], processLocally: true });
      return 'available';
    }
    lang = '';
    processLocally = false;
    phrases: MockPhrase[] = [];
    onresult?: (event: { resultIndex: number; results: Array<Array<{ transcript: string; confidence?: number }> & { isFinal: boolean }> }) => void;
    constructor() { MockRecognition.latest = this; }
    start() {}
    abort() {}
  }

  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { SpeechRecognition: MockRecognition, SpeechRecognitionPhrase: MockPhrase },
  });
  try {
    assert.equal(supportsRecognitionPhrases(), true);
    assert.equal(await getLocalLanguageStatus('en-IN'), 'available');
    const recognizer = new VoiceRecognizer('en-IN');
    recognizer.start({
      onDiagnosticResult: (alternatives) => {
        assert.deepEqual(alternatives, [
          { transcript: '  Suresh  ', confidence: 0.23 },
          { transcript: 'Ramesh', confidence: undefined },
        ]);
        received++;
      },
    }, { local: true, phrases: ['Ramesh'] });
    let received = 0;
    const session = MockRecognition.latest;
    assert.equal(session.lang, 'en-IN');
    assert.equal(session.processLocally, true);
    assert.deepEqual(session.phrases.map(({ phrase }) => phrase), ['Ramesh']);
    const final = { resultIndex: 0, results: [Object.assign([
      { transcript: '  Suresh  ', confidence: 0.23 }, { transcript: 'Ramesh' },
    ], { isFinal: true })] };
    session.onresult?.(final);
    assert.equal(received, 1);
    session.onresult?.(final);
    assert.equal(received, 1);
    let reason: string | undefined;
    recognizer.start({ onError: (code) => { reason = code; } }, { phrases: ['Ramesh'] });
    assert.equal(reason, 'phrases-not-supported');
    recognizer.start({});
    assert.equal(MockRecognition.latest.processLocally, false);
    assert.deepEqual(MockRecognition.latest.phrases, []);
    recognizer.abort();
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
});

test('browser-default recognition uses the changed result index and keeps its alternatives', () => {
  const segment = (isFinal: boolean, ...texts: string[]) =>
    Object.assign(texts.map((transcript) => ({ transcript })), { isFinal });
  class MockRecognition {
    static latest: MockRecognition;
    processLocally = false;
    phrases = [];
    onresult?: (event: { resultIndex: number; results: ReturnType<typeof segment>[] }) => void;
    constructor() { MockRecognition.latest = this; }
    start() {}
    abort() {}
  }

  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { SpeechRecognition: MockRecognition },
  });
  try {
    const recognizer = new VoiceRecognizer();
    const finals: string[][] = [];
    recognizer.start({
      onFinal: (_, alternatives) => finals.push(alternatives ?? []),
    });
    const session = MockRecognition.latest;
    assert.equal(session.processLocally, false);
    assert.deepEqual(session.phrases, []);
    session.onresult?.({
      resultIndex: 1, results: [segment(false, 'unused'), segment(true, 'पांच हजार', '5000')],
    });
    assert.deepEqual(finals, [['पांच हजार', '5000']]);
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
});
