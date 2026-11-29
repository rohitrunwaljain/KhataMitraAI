import { readFileSync } from 'node:fs';
import { convertDevanagariDigits, extractAmount } from '../../lib/parser/numbers';

interface Stimulus {
  id: string;
  text: string;
  language: string;
  amount?: number;
  name?: string[];
}

interface RecordingResult {
  engine: string;
  device: string;
  stimulus: string;
  sample: string;
  transcript: string | null;
  // Optional blinded annotation for ASR transcripts outside the app parser's vocabulary.
  amount?: number | null;
  firstInterimMs?: number;
  finalMs?: number;
  postSpeechFinalMs?: number;
}

const tokens = (text: string) => text.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

function wordEdits(reference: string[], hypothesis: string[]): number {
  let prev = hypothesis.map((_, i) => i + 1);
  prev.unshift(0);
  for (const [i, word] of reference.entries()) {
    const row = [i + 1];
    for (const [j, heard] of hypothesis.entries()) {
      row.push(Math.min(prev[j] + Number(word !== heard), prev[j + 1] + 1, row[j] + 1));
    }
    prev = row;
  }
  return prev[hypothesis.length];
}

function quantiles(values: (number | undefined)[]) {
  const sorted = values.filter((n): n is number => n !== undefined).sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.ceil(sorted.length * q) - 1] ?? null;
  return { measured: sorted.length, p50: at(0.5), p95: at(0.95) };
}

function cardinalDigits(n: number) {
  return String(Math.floor(n)).length;
}

const [resultsFile, manifestFile] = process.argv.slice(2);
if (!resultsFile) {
  console.error('Usage: npm run benchmark:speech -- /path/to/results.jsonl [/path/to/corpus.json]');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestFile ?? 'benchmarks/speech/corpus.json', 'utf8')) as Stimulus[];
const stimuli = new Map(manifest.map((stimulus) => [stimulus.id, stimulus]));
if (stimuli.size !== manifest.length) throw new Error('Duplicate stimulus ID in manifest');
const results = readFileSync(resultsFile, 'utf8').split(/\r?\n/)
  .filter((line) => line.trim()).map((line) => JSON.parse(line) as RecordingResult);
if (!results.length) throw new Error('Record at least one recognition attempt before scoring');
const seen = new Set<string>();
const groups = new Map<string, RecordingResult[]>();
for (const result of results) {
  if (!result.engine || !result.device || !result.sample || !stimuli.has(result.stimulus)
      || !(result.transcript === null || typeof result.transcript === 'string')) {
    throw new Error('Each result needs an engine, device, known stimulus, sample, and transcript or null');
  }
  if ([result.firstInterimMs, result.finalMs, result.postSpeechFinalMs].some(
    (ms) => ms !== undefined && (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0),
  )) throw new Error('Latencies must be non-negative numbers when supplied');
  if (result.amount !== undefined && result.amount !== null &&
      (!Number.isFinite(result.amount) || result.amount <= 0)) throw new Error('Invalid amount annotation');
  if (!result.transcript?.trim() && result.amount != null) throw new Error('An empty transcript cannot have an amount');
  const group = JSON.stringify([result.engine, result.device, stimuli.get(result.stimulus)!.language]);
  const key = JSON.stringify([group, result.stimulus, result.sample]);
  if (seen.has(key)) throw new Error(`Duplicate recognition attempt: ${key}`);
  seen.add(key);
  const attempts = groups.get(group) ?? [];
  attempts.push(result);
  groups.set(group, attempts);
}

const report = Array.from(groups, ([group, attempts]) => {
  const [engine, device, language] = JSON.parse(group) as string[];
  let words = 0;
  let edits = 0;
  let failures = 0;
  let correctAmounts = 0;
  let annotatedAmounts = 0;
  let correctLedgerAmounts = 0;
  let scaleErrors = 0;
  let amountTrials = 0;
  let correctNames = 0;
  let nameTrials = 0;
  const details = attempts.map((row) => {
    const stimulus = stimuli.get(row.stimulus)!;
    const raw = row.transcript?.trim() ?? '';
    const reference = tokens(stimulus.text);
    const hypothesis = tokens(raw);
    words += reference.length;
    edits += wordEdits(reference, hypothesis);
    if (!raw) failures++;
    const ledgerAmount = extractAmount(convertDevanagariDigits(raw));
    const amount = row.amount === undefined ? ledgerAmount : row.amount;
    let scaleError = false;
    if (stimulus.amount !== undefined) {
      amountTrials++;
      if (row.amount !== undefined) annotatedAmounts++;
      if (amount === stimulus.amount) correctAmounts++;
      if (ledgerAmount === stimulus.amount) correctLedgerAmounts++;
      scaleError = amount !== null && cardinalDigits(amount) !== cardinalDigits(stimulus.amount);
      if (scaleError) scaleErrors++;
    }
    if (stimulus.name) {
      nameTrials++;
      const phrase = ` ${hypothesis.join(' ')} `;
      if (stimulus.name.some((name) => phrase.includes(` ${tokens(name).join(' ')} `))) correctNames++;
    }
    return { stimulus: row.stimulus, sample: row.sample, expectedAmount: stimulus.amount, amount, ledgerAmount, scaleError };
  });
  return {
    engine, device, language,
    attempts: attempts.length,
    failures,
    failureRate: failures / attempts.length,
    wordErrorRate: words ? edits / words : null,
    amounts: { correct: correctAmounts, ledgerCorrect: correctLedgerAmounts, trials: amountTrials, annotated: annotatedAmounts, scaleErrors },
    names: { correct: correctNames, trials: nameTrials },
    firstInterimMs: quantiles(attempts.map((row) => row.firstInterimMs)),
    finalMs: quantiles(attempts.map((row) => row.finalMs)),
    postSpeechFinalMs: quantiles(attempts.map((row) => row.postSpeechFinalMs)),
    details,
  };
});
console.log(JSON.stringify(report, null, 2));
