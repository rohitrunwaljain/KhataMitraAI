import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ConversationMachine, type PendingTransaction } from '../lib/voice/conversation';
import { VoiceRecognizer } from '../lib/voice/speechRecognition';
import { parseCommand } from '../lib/parser/parseCommand';
import { extractAmount } from '../lib/parser/numbers';
import { calculatePartyBalance, calculateTotalUdhaar, getPartyNames } from '../lib/calculations';
import type { Transaction } from '../lib/types';

function conversation(save?: (entry: PendingTransaction) => Promise<string>, knownNames: string[] = []) {
  const saved: PendingTransaction[] = [];
  let spoken = '';
  let nameOptions: readonly string[] = [];
  let resumeCount = 0;
  let finishSpeech: () => void = () => assert.fail('No active speech');
  const machine = new ConversationMachine({
    getKnownNames: () => knownNames,
    onSpeak(text, done) { spoken = text; finishSpeech = done; },
    async onSave(entry) {
      const id = save ? await save(entry) : 'entry-1';
      saved.push(entry);
      return id;
    },
    async onQuery() { return { text: 'summary', speech: 'summary' }; },
    onResumeListening() { resumeCount++; },
  });
  machine.subscribe((event) => { nameOptions = event.nameOptions ?? nameOptions; });
  return {
    machine, saved, nameOptions: () => nameOptions, spoken: () => spoken, resumes: () => resumeCount,
    finish: () => finishSpeech(),
  };
}

test('Udhaar collects the full name, rejects AI speech and saves only once after confirmation', async () => {
  const { machine, saved, spoken, resumes, finish } = conversation();
  machine.handleTranscript('Aaj paanch hazaar udhaar diye');
  assert.equal(machine.getPending()?.amount, 5000);
  machine.manualConfirm();
  assert.equal(resumes(), 0);
  finish();
  assert.equal(resumes(), 1);
  assert.equal(machine.getState(), 'awaiting_name');
  machine.manualConfirm();
  machine.handleTranscript('Ramesh Kumar ke naam par');
  assert.equal(machine.getPending()?.partyName, 'Ramesh Kumar');
  assert.equal(machine.handleTranscript('haan'), false);
  assert.equal(saved.length, 0);
  finish();
  assert.equal(machine.handleTranscript(spoken()), false);
  machine.handleTranscript('Save karo');
  assert.equal(machine.getState(), 'saving');
  machine.manualConfirm();
  assert.equal(machine.handleTranscript('haan'), false);
  await Promise.resolve();
  assert.equal(saved.length, 1);
  finish();
  assert.equal(machine.getState(), 'success');
  machine.manualConfirm();
  assert.equal(saved.length, 1);
});

test('amount correction replaces the draft and requires another confirmation', async () => {
  const { machine, saved, finish } = conversation();
  machine.handleTranscript('Aaj 5000 rupaye ki bikri hui');
  finish();
  machine.handleTranscript('Nahi, 5500 rupaye');
  finish();
  assert.equal(saved.length, 0);
  assert.equal(machine.getPending()?.amount, 5500);
  machine.handleTranscript('हाँ सेव कर दो।');
  await Promise.resolve();
  assert.deepEqual(saved.map((entry) => entry.amount), [5500]);
});

test('cancel and unapproved alternative transcripts never write to storage', () => {
  const { machine, saved, finish } = conversation();
  machine.handleTranscript('Ramesh ko 800 rupaye udhaar diya');
  finish();
  machine.handleTranscript('background', ['background', 'haan save karo']);
  finish();
  machine.handleTranscript('कैंसल');
  finish();
  assert.equal(machine.getPending(), null);
  assert.equal(saved.length, 0);
});

test('missing amount and name both block Save; failed database save retains the draft', async () => {
  const { machine, saved, finish } = conversation(async () => { throw new Error('disk full'); });
  machine.handleTranscript('udhaar diya');
  finish();
  machine.manualConfirm();
  assert.equal(machine.getPending()?.amount, 0);
  machine.manualCorrectAmount(800);
  finish();
  assert.equal(machine.getState(), 'awaiting_name');
  machine.manualConfirm();
  machine.handleTextInput('रमेश के नाम पर');
  finish();
  machine.manualConfirm();
  await Promise.resolve();
  await Promise.resolve();
  finish();
  assert.equal(machine.getPending()?.partyName, 'रमेश');
  assert.equal(machine.getState(), 'confirming');
  assert.equal(saved.length, 0);
});

test('common spoken amount variants are equivalent', () => {
  const variants = {
    'Two thousand five hundred rupees': 2500, 'Dhai hazaar rupaye': 2500,
    'Do hazaar paanch sau rupaye': 2500, 'Pachis sau rupaye': 2500,
    'ढाई हजार रुपये': 2500, 'पच्चीस सौ रुपये': 2500, 'Dedh hazaar': 1500,
    'Pandrah sau': 1500, 'Saadhe paanch hazaar': 5500, 'Pachpan sau': 5500,
    'Sawa teen hazaar': 3250, 'Sawa chaar hazaar': 4250,
    'Paune das hazaar': 9750, 'Hazaar': 1000, 'Ek lakh': 100000,
  };
  for (const [phrase, amount] of Object.entries(variants)) assert.equal(extractAmount(phrase), amount, phrase);
});

test('Udhaar received back stays distinct from a receipt and balances the original party', () => {
  const given = parseCommand('Ramesh ko 800 rupaye udhaar diya').transaction!;
  const repaid = parseCommand('Ramesh se 300 rupaye udhaar wapas mile').transaction!;
  assert.equal(given.type, 'udhaar_given');
  assert.equal(repaid.type, 'udhaar_repaid');
  const ledger: Transaction[] = [given, repaid].map((entry, index) => ({
    ...entry, id: String(index), date: new Date().toISOString(), createdAt: index,
  }));
  assert.equal(calculatePartyBalance(ledger, 'Ramesh'), 500);
  assert.equal(parseCommand('Ramesh paid back 300').transaction?.type, 'udhaar_repaid');
  ledger.push({ ...ledger[1], amount: 999, id: '3', partyName: 'Suresh' });
  ledger.push({ ...ledger[1], amount: 100, id: '4', partyName: '  ramesh  ' });
  assert.equal(calculateTotalUdhaar(ledger), 400);
  assert.deepEqual(getPartyNames(ledger), ['Ramesh', 'Suresh']);
  assert.equal(parseCommand('Ramesh ka kitna udhaar baaki hai').query?.partyName, 'Ramesh');
});

test('recognizer isolates stale events and permission errors from the next browser session', () => {
  class MockRecognition {
    static instances: MockRecognition[] = [];
    onstart?: () => void;
    onend?: () => void;
    onerror?: (event: { error: string }) => void;
    aborts = 0;
    constructor() { MockRecognition.instances.push(this); }
    start() {}
    abort() { this.aborts++; this.onend?.(); }
  }
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { SpeechRecognition: MockRecognition },
  });
  try {
    const events: string[] = [];
    const recognizer = new VoiceRecognizer();
    const handlers = {
      onStart: () => events.push('start'),
      onEnd: () => events.push('end'),
      onError: (error: string) => events.push(error),
    };
    recognizer.start(handlers);
    const first = MockRecognition.instances[0];
    assert.deepEqual(events, []);
    first.onerror?.({ error: 'not-allowed' });
    recognizer.start(handlers);
    const second = MockRecognition.instances[1];
    first.onstart?.();
    first.onend?.();
    second.onstart?.();
    second.onerror?.({ error: 'no-speech' });
    second.onend?.();
    assert.deepEqual(events, ['not-allowed', 'start', 'no-speech']);
    assert.equal(first.aborts, 1);
    assert.equal(second.aborts, 1);
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
});

test('name replies accept standalone, full, and mixed-script Indian names', () => {
  for (const [reply, expected] of [
    ['Ramesh', 'Ramesh'], ['Ramesh ke naam par', 'Ramesh'],
    ['Ramesh Kumar', 'Ramesh Kumar'], ['रमेश कुमार के नाम पर।', 'रमेश कुमार'],
    ['Ramesh के naam पे', 'Ramesh'], ['रमेश', 'रमेश'], ['राहुल।', 'राहुल'],
    ['“रमेश कुमार, के नाम पर।”', 'रमेश कुमार'], ['साईं कुमार', 'साईं कुमार'],
    ['सुरेश खर्चे', 'सुरेश खर्चे'], ['दानिश उधारी', 'दानिश उधारी'],
    ['Meera Kar', 'Meera Kar'], ['Aditi', 'Aditi'], ['फ़ैज़ अली', 'फ़ैज़ अली'.normalize('NFC')],
    ['श्री‍राम के नाम पर', 'श्रीराम'],
  ]) {
    const { machine, finish } = conversation();
    machine.handleTranscript('Aaj paanch hazaar udhaar diye');
    finish();
    machine.handleTranscript(reply, [reply, reply.toLowerCase()]);
    assert.equal(machine.getPending()?.partyName, expected);
  }
});

test('conflicting names remain suggestions and the second miss offers manual entry', () => {
  const { machine, finish, resumes, nameOptions, saved } = conversation(undefined, ['Ramesh']);
  machine.handleTranscript('Aaj paanch hazaar udhaar diye');
  finish();
  machine.handleTranscript('Hello', ['Hello', 'Suresh', 'Ramesh']);
  finish();
  assert.deepEqual(nameOptions(), ['Ramesh', 'Suresh']);
  assert.equal(machine.getPending()?.partyName, undefined);
  assert.equal(resumes(), 2);
  machine.handleTranscript('Suresh', ['Suresh', 'Ramesh']);
  finish();
  assert.equal(resumes(), 2);
  assert.equal(machine.getState(), 'awaiting_name');
  assert.equal(machine.getPending()?.amount, 5000);
  machine.manualConfirm();
  assert.equal(saved.length, 0);
  assert.equal(machine.manualCorrectName('Ramesh'), true);
  finish();
  assert.deepEqual(nameOptions(), []);
  assert.equal(machine.getPending()?.partyName, 'Ramesh');
});

test('two name timeouts preserve the draft and stop automatic retries', () => {
  const { machine, finish, resumes } = conversation();
  machine.handleTranscript('Aaj paanch hazaar udhaar diye');
  finish();
  assert.equal(machine.nameCaptureFailed(), true);
  finish();
  assert.equal(machine.nameCaptureFailed(), true);
  finish();
  assert.equal(resumes(), 2);
  assert.equal(machine.getPending()?.amount, 5000);
  machine.handleTextInput('रमेश कुमार');
  assert.equal(machine.getPending()?.partyName, 'रमेश कुमार');
});

test('name capture archives rejected and accepted turns with transitions', () => {
  const { machine, finish } = conversation();
  machine.beginListeningTurn(1, 'hi-IN');
  machine.handleTranscript('Aaj paanch hazaar udhaar diye');
  finish();
  machine.beginListeningTurn(2, 'hi-IN');
  machine.handleTranscript('5000');
  finish();
  machine.beginListeningTurn(3, 'hi-IN');
  machine.handleTranscript('रमेश कुमार');
  finish();
  machine.beginListeningTurn(4, 'hi-IN');
  const [accepted, rejected] = machine.getLastDebug()?.history ?? [];
  assert.equal(accepted.rawTranscript, 'रमेश कुमार');
  assert.equal(accepted.startedState, 'awaiting_name');
  assert.equal(accepted.state, 'confirming');
  assert.match(accepted.outcome ?? '', /confirmation required/);
  assert.ok(accepted.events?.some((event) => event.includes('state speaking → confirming')));
  assert.equal(rejected.rawTranscript, '5000');
  assert.equal(rejected.state, 'awaiting_name');
  assert.match(rejected.outcome ?? '', /invalid name format/);
});

test('compound Hindi amounts parse in NFC, Devanagari digits, and Roman Hindi', () => {
  const examples: Array<[string, number]> = [
    ['साढ़े पाँच हजार', 5500], ['साढ़े पांच हज़ार', 5500],
    ['साढ़े ५ हज़ार', 5500], ['साढ़े 5 हजार', 5500], ['साढ़े-पाँच हजार', 5500],
    ['saadhe 5 hazaar', 5500], ['sadhe paanch thousand', 5500], ['5.5 hazaar', 5500],
    ['ढाई हजार', 2500], ['डेढ़ हजार', 1500], ['पच्चीस सौ', 2500], ['पचपन सौ', 5500],
    ['सवा तीन हजार', 3250], ['पौने दस हजार', 9750], ['पांच हजार पांच सौ', 5500],
    ['₹1,25,000', 125000], ['₹1,250,000', 1250000],
  ];
  for (const [words, value] of examples) {
    const transcript = `${words} रुपये की बिक्री`;
    assert.equal(parseCommand(transcript.normalize('NFC')).transaction?.amount, value, transcript);
    assert.equal(parseCommand(transcript.normalize('NFD')).transaction?.amount, value, transcript);
  }
});

test('an incomplete compound cannot become a partial sale or cancellation', () => {
  for (const phrase of ['साढ़े 5', 'साढ़े पता नहीं 5 हज़ार', 'paanch unknown hazaar', '5 500']) {
    const result = parseCommand(`${phrase} rupaye ki bikri`);
    assert.equal(result.transaction?.amount, 0, phrase);
    assert.equal(result.transaction?.amountAmbiguous, true, phrase);
    assert.equal(extractAmount(phrase), null, phrase);
  }
  assert.equal(parseCommand('Nahi saadhe 5').correctionAmbiguous, true);
});

test('disagreeing alternatives and incomplete corrections require a new amount before saving', async () => {
  const { machine, finish, saved } = conversation();
  machine.beginListeningTurn(1, 'hi-IN');
  const primary = '5 रुपये की बिक्री';
  machine.handleTranscript(primary, [primary, 'साढ़े 5 हजार रुपये की बिक्री']);
  finish();
  assert.equal(machine.getPending()?.amount, 0);
  assert.match(machine.getLastDebug()?.outcome ?? '', /Alternatives disagree/);
  assert.deepEqual(machine.getLastDebug()?.alternativeAmounts, ['₹5', '₹5500']);
  machine.manualConfirm();
  assert.equal(saved.length, 0);

  machine.handleTranscript('साढ़े पाँच हजार');
  finish();
  assert.equal(machine.getPending()?.amount, 5500);
  machine.handleTranscript('Nahi saadhe 5');
  finish();
  assert.equal(machine.getPending()?.amount, 0);
  machine.manualConfirm();
  assert.equal(saved.length, 0);

  machine.handleTranscript('पचपन सौ');
  finish();
  machine.manualConfirm();
  await Promise.resolve();
  assert.deepEqual(saved.map((entry) => entry.amount), [5500]);
});

test('voice amount recovery prompts, accepts a long standalone amount and keeps the draft metadata', async () => {
  const { machine, finish, resumes, spoken, saved } = conversation();
  machine.handleTranscript('Ramesh ko upi udhaar diya');
  assert.equal(machine.isAwaitingAmount(), true);
  assert.match(spoken(), /पूरा अमाउंट फिर से बोलिए/);
  finish();
  assert.equal(resumes(), 1);
  const pending = machine.getPending();
  machine.handleTranscript('one lakh twenty five thousand five hundred');
  finish();
  assert.deepEqual(machine.getPending(), { ...pending, amount: 125500 });
  assert.equal(saved.length, 0);
  machine.handleTranscript('haan');
  finish();
  machine.manualConfirm();
  await Promise.resolve();
  assert.deepEqual(saved.map(({ amount }) => amount), [125500]);
});

test('missing primary amount can use an agreeing complete alternative', () => {
  const { machine, finish, saved } = conversation();
  machine.handleTranscript('rupaye ki bikri', [
    'rupaye ki bikri', 'साढ़े पांच हज़ार रुपये की बिक्री', 'saadhe 5 hazaar rupaye ki bikri',
  ]);
  finish();
  assert.equal(machine.getPending()?.amount, 5500);
  assert.equal(saved.length, 0);
});

test('fractional expressions scale generically across Indian units', () => {
  const amounts = [
    ['साढ़े पांच सौ', 550], ['ढाई सौ', 250], ['डेढ़ सौ', 150],
    ['पौने पांच हजार', 4750], ['साढ़े पांच लाख', 550000],
    ['साढ़े पांच करोड़', 55000000], ['साडे पांच हजार', 5500],
    ['दीड सौ', 150], ['अडीच हजार', 2500],
  ] as const;
  for (const [text, amount] of amounts) assert.equal(extractAmount(text), amount, text);
});

test('amount recovery uses an agreeing standalone alternative when the top transcript has no amount', () => {
  const { machine, finish } = conversation();
  machine.handleTranscript('bikri hui');
  finish();
  machine.handleTranscript('background', ['background', 'साढ़े पाँच हजार', 'saadhe 5 hazaar']);
  finish();
  assert.equal(machine.getPending()?.amount, 5500);
});

test('an idle recognition timeout speaks a retry instruction without starting a draft', () => {
  const { machine, spoken, finish, resumes, saved } = conversation();
  machine.recognitionTimedOut();
  assert.match(spoken(), /माइक टैप करके फिर बोलिए/);
  finish();
  assert.equal(machine.getState(), 'idle');
  assert.equal(machine.getPending(), null);
  assert.equal(resumes(), 0);
  assert.equal(saved.length, 0);
});

test('Marathi credit captures a name and requires explicit confirmation before saving', async () => {
  const saved: PendingTransaction[] = [];
  let spoken = '';
  let finish = () => {};
  const machine = new ConversationMachine({
    getLanguage: () => 'mr',
    onSpeak(text, done) { spoken = text; finish = done; },
    async onSave(entry) { saved.push(entry); return 'marathi-credit'; },
    async onQuery() { return { text: '', speech: '' }; },
  });

  machine.handleTranscript('आज अडीच हजार रुपये उधारी दिली');
  assert.match(spoken, /ग्राहकाचे नाव/);
  finish();
  machine.handleTranscript('रमेश कुमारच्या नावावर');
  assert.match(spoken, /2500 रुपये.*रमेश कुमार.*नोंद करू का/u);
  assert.equal(saved.length, 0);
  finish();
  machine.handleTranscript('हो, नोंद करा');
  await Promise.resolve();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].amount, 2500);
  assert.equal(saved[0].partyName, 'रमेश कुमार');
  assert.match(spoken, /नोंद झाली/);
});

test('contextual Udhaar clarifies direction and keeps the amount through name and confirmation', async () => {
  const { machine, saved, spoken, finish } = conversation();
  machine.handleTranscript('ढाई हजार रुपए की उधर', ['ढाई हजार रुपये उधार वापस मिले']);
  assert.match(spoken(), /पैसे बाहर गए या वापस आए/);
  finish();
  assert.equal(machine.getState(), 'awaiting_type');
  machine.manualConfirm();
  assert.equal(saved.length, 0);
  machine.handleTranscript('वापस मिला');
  assert.equal(machine.getPending()?.type, 'udhaar_repaid');
  assert.equal(machine.getPending()?.amount, 2500);
  finish();
  machine.handleTranscript('रमेश कुमार');
  finish();
  assert.equal(saved.length, 0);
  machine.handleTranscript('हाँ');
  await Promise.resolve();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].amount, 2500);
  assert.equal(saved[0].partyName, 'रमेश कुमार');
});

test('unclassified amount survives a type-only follow-up and still requires confirmation', () => {
  const { machine, saved, finish } = conversation();
  machine.handleTranscript('आज पाँच सौ रुपये का हिसाब लिखो');
  finish();
  assert.equal(machine.getState(), 'awaiting_type');
  machine.handleTextInput('बिकरी');
  finish();
  assert.equal(machine.getPending()?.type, 'sale');
  assert.equal(machine.getPending()?.amount, 500);
  assert.equal(saved.length, 0);
});

test('scale conflict is spoken and the original transcript is kept through clarification and confirmation', async () => {
  const { machine, finish, saved, spoken } = conversation();
  const primary = 'Ramesh ko do lakh paanch sau udhaar diye';
  const alternatives = [primary, 'Ramesh ko do hazaar paanch sau udhaar diye'];
  machine.beginListeningTurn(1, 'hi-IN');
  machine.handleTranscript(primary, alternatives, ' Ramesh ko do lakh paanch sau udhaar diye ');
  assert.match(spoken(), /दो हज़ार पाँच सौ रुपये या दो लाख पाँच सौ रुपये/);
  finish();
  machine.beginListeningTurn(2, 'hi-IN');
  machine.handleTranscript('haan');
  assert.equal(saved.length, 0);
  if (machine.getState() === 'speaking') finish();
  machine.beginListeningTurn(3, 'hi-IN');
  machine.handleTranscript('Nahi, do hazaar paanch sau.');
  finish();
  assert.equal(machine.getPending()?.amount, 2500);
  machine.beginListeningTurn(4, 'hi-IN');
  const original = machine.getLastDebug()?.history?.find((turn) => turn.recognitionTurn === 1);
  assert.equal(original?.rawTranscript, ' Ramesh ko do lakh paanch sau udhaar diye ');
  assert.deepEqual(original?.alternatives, alternatives);
  assert.deepEqual(original?.numberWords, ['do', 'paanch']);
  assert.deepEqual(original?.numberScales, ['lakh', 'sau']);
  assert.equal(original?.transactionType, 'udhaar_given');
  assert.match(original?.amountChanges?.[0] ?? '', /conflicting/);
  assert.match(machine.getLastDebug()?.history?.[0].amountChanges?.[0] ?? '', /₹2500/);
  machine.handleTranscript('haan');
  await Promise.resolve();
  assert.equal(saved[0]?.amount, 2500);
  assert.equal(saved[0]?.partyName, 'Ramesh');
  for (let turn = 5; turn <= 15; turn++) machine.beginListeningTurn(turn, 'hi-IN');
  assert.deepEqual(machine.getLastDebug()?.history?.map((turn) => turn.recognitionTurn),
    [14, 13, 12, 11, 10, 9, 8, 7, 6, 5]);
});

test('natural correction commands keep the existing customer and prevent saving an invalidated amount', () => {
  const { machine, finish, saved } = conversation();
  machine.handleTranscript('Ramesh ko 31500 udhaar diya');
  finish();
  assert.equal(machine.getState(), 'verifying_amount');
  machine.handleTranscript('Amount galat hai.');
  finish();
  assert.equal(machine.getPending()?.amount, 0);
  machine.manualConfirm();
  assert.equal(saved.length, 0);
  machine.handleTranscript('Amount dhai hazaar hai.');
  finish();
  assert.equal(machine.getPending()?.amount, 2500);
  machine.handleTranscript('Phir se amount likho.');
  finish();
  assert.equal(machine.getPending()?.amount, 0);
  machine.handleTranscript('Nahi, teen hazaar paanch sau.');
  finish();
  assert.equal(machine.getPending()?.amount, 3500);
  assert.equal(machine.getPending()?.partyName, 'Ramesh');
  assert.equal(machine.getPending()?.type, 'udhaar_given');
  assert.equal(saved.length, 0);
});

test('complete interim amount conflicting with a single final blocks the purchase until corrected', async () => {
  const { machine, finish, spoken, saved } = conversation();
  machine.beginListeningTurn(1, 'hi-IN');
  machine.recordInterimAmount('दो हज़ार पाँच सौ');
  machine.handleTranscript('200500 की खरीद', ['200500 की खरीद'], '200500 की खरीद', [0.82]);
  assert.match(spoken(), /दो हज़ार पाँच सौ रुपये या दो लाख पाँच सौ रुपये/);
  finish();
  assert.equal(machine.getState(), 'awaiting_amount');
  assert.equal(machine.getPending()?.amount, 0);
  assert.equal(machine.getLastDebug()?.recognitionConfidence?.[0], 0.82);
  assert.match(machine.getLastDebug()?.amountChanges?.[0] ?? '', /Interim and final/);
  machine.manualConfirm();
  assert.equal(saved.length, 0);
  machine.beginListeningTurn(2, 'hi-IN');
  machine.handleTranscript('Do lakh nahi, do hazaar paanch sau.');
  finish();
  assert.equal(machine.getPending()?.type, 'purchase');
  assert.equal(machine.getPending()?.amount, 2500);
  machine.handleTranscript('haan');
  machine.handleTranscript('haan');
  await Promise.resolve();
  assert.deepEqual(saved.map(({ amount }) => amount), [2500]);
});

test('genuine lakh transaction requires a distinct read-back acknowledgement and save confirmation', async () => {
  const { machine, finish, spoken, saved } = conversation();
  machine.recordInterimAmount('दो लाख'); // An unfinished prefix is not a conflict.
  machine.handleTranscript('200500 की खरीद');
  assert.match(spoken(), /दो लाख पाँच सौ रुपये/);
  finish();
  assert.equal(machine.getState(), 'verifying_amount');
  machine.manualConfirm();
  assert.equal(saved.length, 0);
  machine.handleTranscript('haan');
  finish();
  assert.equal(machine.getState(), 'confirming');
  assert.equal(saved.length, 0);
  machine.handleTranscript('haan');
  await Promise.resolve();
  assert.equal(saved[0]?.amount, 200500);
});

test('guided digit recovery preserves customer, payment method and transaction category', async () => {
  const { machine, finish, spoken, saved } = conversation();
  machine.handleTranscript('Ramesh ko 31500 upi udhaar diya');
  finish();
  machine.handleTranscript('Nahi.');
  finish();
  assert.equal(machine.getPending()?.amount, 0);
  assert.equal(machine.amountCaptureFailed(), true);
  assert.match(spoken(), /दूसरे तरीके/);
  finish();
  assert.equal(machine.amountCaptureFailed(), true);
  assert.match(spoken(), /अंक एक एक/);
  finish();
  machine.handleTranscript('Do, paanch, zero, shunya.');
  finish();
  assert.equal(machine.getPending()?.amount, 2500);
  assert.equal(machine.getPending()?.type, 'udhaar_given');
  assert.equal(machine.getPending()?.partyName, 'Ramesh');
  assert.equal(machine.getPending()?.paymentMethod, 'upi');
  assert.match(machine.getLastDebug()?.amountChanges?.at(-1) ?? '', /voice digits/);
  assert.equal(saved.length, 0);
  machine.handleTranscript('haan');
  await Promise.resolve();
  assert.equal(saved.length, 1);
});

test('natural amount corrections and spellings remain compatible with ordinary parsing', () => {
  assert.equal(parseCommand('Maine dhai hazaar bola tha.').correctedAmount, 2500);
  assert.equal(parseCommand('Amount change karo.').intent, 'repeat_amount');
  assert.equal(extractAmount('पैंतीस सौ'), 3500);
  assert.equal(extractAmount('पन्द्रह सौ'), 1500);
  assert.equal(extractAmount('सवा चार लाख'), 425000);
  assert.equal(extractAmount('दो करोड़ पाँच लाख'), 20500000);
  assert.equal(extractAmount('Do, paanch, zero, shunya'), null);
});

test('direction clarification accepts natural Roman Hindi and Devanagari without losing the original draft', async () => {
  for (const [type, replies] of [
    ['udhaar_given', ['Naya udhaar hai', 'Naya udhaar', 'Udhaar diya hai', 'Udhaar diye', 'Naya khata', 'नया उधार है।', 'उधार दिये।', 'नया खाता']],
    ['udhaar_repaid', ['Udhaar ki wapsi', 'Paise wapas mile', 'Ramesh ne udhaar chukaya', 'Purana udhaar wapas mila', 'उधार की वापसी।', 'पैसे वापस मिले', 'पुराना उधार वापस मिला।']],
  ] as const) {
    for (const reply of replies) {
      const { machine, saved, finish, resumes, spoken } = conversation();
      machine.handleTranscript('Ramesh ke naam par dhai hazaar rupaye ka udhaar wapas');
      finish();
      assert.equal(machine.getState(), 'awaiting_type');
      assert.ok(machine.handleTranscript(reply), reply);
      assert.equal(machine.getPending()?.type, type, reply);
      assert.equal(machine.getPending()?.amount, 2500);
      assert.equal(machine.getPending()?.partyName, 'Ramesh');
      if (type === 'udhaar_given') assert.match(spoken(), /Ramesh के नाम पर दो हज़ार पाँच सौ रुपये उधार दिए/);
      finish();
      assert.equal(resumes(), 2);
      assert.equal(saved.length, 0);
      machine.handleTranscript('haan');
      await Promise.resolve();
      assert.deepEqual(saved.map((entry) => [entry.type, entry.amount, entry.partyName]), [[type, 2500, 'Ramesh']]);
    }
  }
});

test('direction clarification rejects prompt echo, generic acknowledgements and conflicting alternatives', () => {
  const { machine, saved, spoken, finish } = conversation();
  machine.handleTranscript('रमेश के नाम पर ढाई हजार रुपए का उधार वापस।');
  finish();
  assert.equal(machine.handleTranscript(spoken()), false);
  for (const [reply, alternatives] of [
    ['haan', undefined],
    ['उधार', undefined],
    ['उधार दिया या वापस मिला', undefined],
    ['नया उधार वापस मिला', undefined],
    ['naya khata', ['udhaar ki wapsi']],
  ] as const) {
    machine.handleTranscript(reply, alternatives ? [...alternatives] : undefined);
    finish();
    assert.equal(machine.getState(), 'awaiting_type');
    assert.equal(saved.length, 0);
  }
  machine.handleTranscript('Udhaar diya hai');
  finish();
  assert.equal(machine.getPending()?.amount, 2500);
  assert.equal(machine.getPending()?.partyName, 'रमेश');
  assert.equal(saved.length, 0);
});

test('Ramesh Udhaar goes straight to confirmation and reports a single committed entry', async () => {
  const { machine, saved, finish, resumes, spoken } = conversation();
  machine.handleTranscript('Ramesh ke naam par dhai hazaar rupaye ka udhaar');
  assert.equal(machine.getPending()?.type, 'udhaar_given');
  assert.equal(machine.getPending()?.amount, 2500);
  assert.equal(machine.getPending()?.partyName, 'Ramesh');
  assert.match(spoken(), /Ramesh के नाम पर दो हज़ार पाँच सौ रुपये उधार दिए/);
  assert.equal(saved.length, 0);
  finish();
  assert.equal(machine.getState(), 'confirming');
  assert.equal(resumes(), 1);
  machine.handleTranscript('Haan, save kar do');
  machine.handleTranscript('Haan, save kar do');
  await Promise.resolve();
  assert.deepEqual(saved.map((entry) => [entry.type, entry.amount, entry.partyName]), [['udhaar_given', 2500, 'Ramesh']]);
  assert.match(spoken(), /हो गया, मित्र.*Ramesh के नाम पर दो हज़ार पाँच सौ रुपये/);
});

test('an explicit borrowing transcript cannot become Udhaar Given through an alternative', () => {
  const { machine, saved } = conversation();
  machine.handleTranscript('Maine Ramesh se 2500 udhaar liya', ['Ramesh ko 2500 udhaar diya']);
  assert.equal(machine.getPending(), null);
  machine.manualConfirm();
  assert.equal(saved.length, 0);
});

test('generic payment clarification keeps amount and party for all seven category replies', async () => {
  for (const [label, type] of [
    ['Sales', 'sale'], ['खरीदी', 'purchase'], ['Expense', 'expense'], ['रिसीट एंट्री', 'receipt'],
    ['Supplier Payment', 'supplier_payment'], ['उधार दिया', 'udhaar_given'], ['उधार वापसी', 'udhaar_repaid'],
  ] as const) {
    const { machine, saved, finish, spoken } = conversation();
    machine.handleTranscript('Ramesh ke naam par 3000 rupaye ka payment');
    assert.match(spoken(), /कौन सा लेन-देन/);
    finish();
    assert.equal(machine.getState(), 'awaiting_type');
    machine.handleTranscript(label);
    assert.equal(machine.getPending()?.type, type, label);
    assert.equal(machine.getPending()?.amount, 3000);
    assert.equal(machine.getPending()?.partyName, 'Ramesh');
    assert.equal(saved.length, 0);
    finish();
    assert.equal(machine.getState(), 'confirming');
    machine.handleTranscript('haan');
    machine.handleTranscript('haan');
    await Promise.resolve();
    assert.deepEqual(saved.map((entry) => [entry.type, entry.amount, entry.partyName]), [[type, 3000, 'Ramesh']]);
  }
});

test('Receipt entry collects an amount and conflicting incoming payment types require clarification', () => {
  const { machine, saved, finish } = conversation();
  machine.handleTranscript('Receipt entry');
  finish();
  assert.equal(machine.getPending()?.type, 'receipt');
  assert.equal(machine.getState(), 'awaiting_amount');
  machine.handleTranscript('teen hazaar');
  finish();
  assert.equal(machine.getState(), 'confirming');
  assert.equal(machine.getPending()?.amount, 3000);
  assert.equal(saved.length, 0);
  machine.reset();

  machine.handleTranscript('3000 rupaye advance mila', ['3000 rupaye udhaar wapas mila']);
  finish();
  assert.equal(machine.getState(), 'awaiting_type');
  machine.handleTranscript('Receipt');
  finish();
  assert.equal(machine.getPending()?.type, 'receipt');
  assert.equal(machine.getPending()?.amount, 3000);
  assert.equal(saved.length, 0);
});

test('customer name choice fragments require a fresh name before saving Udhaar', () => {
  for (const [fragment, name] of [['हुई या फिर ग्राहक', 'ग्राहक'], ['hui ya fir Ramesh', 'Ramesh']]) {
    let writes = 0;
    const machine = new ConversationMachine({
      onSpeak(_, done) { done(); },
      async onSave() { writes++; return 'unexpected'; },
      async onQuery() { return { text: '', speech: '' }; },
    });
    machine.handleTranscript('Aaj paanch sau udhaar diye');
    assert.equal(machine.getState(), 'awaiting_name');
    machine.handleTranscript(fragment);
    assert.equal(machine.getState(), 'awaiting_name');
    assert.equal(machine.getPending()?.partyName, undefined);
    assert.equal(writes, 0);
    machine.handleTranscript(name);
    assert.equal(machine.getPending()?.partyName, name);
    assert.equal(machine.getState(), 'confirming');
    assert.equal(writes, 0);
  }
});
