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

test('recognition waits for unfinished segments and falls back when on-device hints are rejected', () => {
  type Hypothesis = { transcript: string; confidence?: number };
  const segment = (isFinal: boolean, ...texts: string[]) =>
    Object.assign(texts.map((transcript) => ({ transcript })), { isFinal });
  class MockRecognition {
    static latest: MockRecognition;
    processLocally = false;
    phrases = [];
    onerror?: (event: { error: string }) => void;
    onresult?: (event: { resultIndex: number; results: Array<Hypothesis[] & { isFinal: boolean }> }) => void;
    constructor() { MockRecognition.latest = this; }
    start() {}
    abort() {}
  }

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { SpeechRecognition: MockRecognition, SpeechRecognitionPhrase: class {} },
  });
  try {
    const recognizer = new VoiceRecognizer();
    const activities: string[] = [];
    const finals: string[][] = [];
    recognizer.start({
      onActivity: (event) => activities.push(event),
      onDiagnosticResult: (results) => finals.push(results.map(({ transcript }) => transcript)),
    }, { local: true, phrases: ['साढ़े'], fallbackToDefault: true });

    const hinted = MockRecognition.latest;
    assert.equal(hinted.processLocally, true);
    hinted.onerror?.({ error: 'phrases-not-supported' });
    const standard = MockRecognition.latest;
    assert.notEqual(standard, hinted);
    assert.equal(standard.processLocally, false);
    assert.match(activities[0], /amount-hints-fallback/);
    standard.onresult?.({
      resultIndex: 0, results: [segment(true, 'साढ़े 5'), segment(false, 'हजार')],
    });
    assert.deepEqual(finals, []);
    standard.onresult?.({
      resultIndex: 1, results: [segment(true, 'साढ़े 5', 'साडे पांच'), segment(true, 'हजार', 'हज़ार')],
    });
    assert.deepEqual(finals, [['साढ़े 5 हजार', 'साडे पांच हजार', 'साढ़े 5 हज़ार']]);
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
});
