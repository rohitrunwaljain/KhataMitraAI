'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { extractAmountDetailed, normalizeAmountText } from '@/lib/parser/numbers';
import { INDIAN_AMOUNT_HINTS } from '@/lib/voice/amountHints';
import {
  getLocalLanguageStatus, installLocalLanguage, isSpeechRecognitionSupported,
  supportsRecognitionPhrases, VoiceRecognizer, type RecognitionAlternative,
} from '@/lib/voice/speechRecognition';

interface Props {
  locale: string;
  hintsEnabled: boolean;
  onHintsChange: (enabled: boolean) => void;
  onActiveChange: (active: boolean) => void;
  blocked: boolean;
}

interface Trial {
  expected: number;
  duration: number;
  hypotheses: RecognitionAlternative[];
  error?: string;
  locale: string;
  hints: boolean;
}

export function IndianAmountTest({ locale, hintsEnabled, onHintsChange, onActiveChange, blocked }: Props) {
  const [expected, setExpected] = useState('');
  const [supported, setSupported] = useState(false);
  const [phrasesSupported, setPhrasesSupported] = useState(false);
  const [packs, setPacks] = useState<Record<string, Awaited<ReturnType<typeof getLocalLanguageStatus>>>>({});
  const pack = packs[locale];
  const [packError, setPackError] = useState(false);
  const [status, setStatus] = useState<'idle' | 'starting' | 'listening'>('idle');
  const [trial, setTrial] = useState<Trial>();
  const active = useRef<{ recognizer: VoiceRecognizer; timer: ReturnType<typeof setTimeout> } | null>(null);

  useEffect(() => {
    setSupported(isSpeechRecognitionSupported());
    setPhrasesSupported(supportsRecognitionPhrases());
    return () => {
      if (active.current) {
        clearTimeout(active.current.timer);
        active.current.recognizer.abort();
        active.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let current = true;
    if (phrasesSupported) void getLocalLanguageStatus(locale).then((result) => {
      if (current) setPacks((previous) => ({ ...previous, [locale]: result }));
    });
    return () => { current = false; };
  }, [locale, phrasesSupported]);

  async function downloadPack() {
    setPacks((previous) => ({ ...previous, [locale]: 'downloading' }));
    const installed = await installLocalLanguage(locale);
    setPackError(!installed);
    const status = await getLocalLanguageStatus(locale);
    setPacks((previous) => ({ ...previous, [locale]: status }));
  }

  function stop() {
    const run = active.current;
    if (!run) return;
    active.current = null;
    clearTimeout(run.timer);
    run.recognizer.abort();
    setStatus('idle');
    onActiveChange(false);
  }

  const expectedAmount = Number(expected);
  const validExpected = Number.isFinite(expectedAmount) && expectedAmount > 0;
  const hintsReady = hintsEnabled && phrasesSupported && pack === 'available';
  const running = status !== 'idle';

  function start() {
    if (active.current || !validExpected || blocked) return;
    const recognizer = new VoiceRecognizer(locale);
    const started = performance.now();
    let usedHints = hintsReady;
    const finish = (hypotheses: RecognitionAlternative[], error?: string) => {
      if (active.current?.recognizer !== recognizer) return;
      stop();
      setTrial({ expected: expectedAmount, duration: performance.now() - started, hypotheses, error, locale, hints: usedHints });
    };
    active.current = { recognizer, timer: setTimeout(() => finish([], 'Timed out waiting for a final transcript'), 30000) };
    setStatus('starting');
    onActiveChange(true);
    recognizer.start({
      onStart: () => setStatus('listening'),
      onActivity: (event) => { if (event.startsWith('amount-hints-fallback:')) usedHints = false; },
      onDiagnosticResult: (hypotheses) => finish(hypotheses),
      onEnd: () => finish([], 'Browser ended without a final transcript'),
      onError: (error) => finish([], error),
    }, hintsReady ? { local: true, phrases: INDIAN_AMOUNT_HINTS, fallbackToDefault: true } : undefined);
  }

  const results = trial?.hypotheses.map(({ transcript }) => ({
    transcript,
    normalized: normalizeAmountText(transcript),
    detail: extractAmountDetailed(transcript),
  }));
  const candidates = new Set(results?.flatMap(({ detail }) => detail && !detail.ambiguous ? [detail.value] : []));
  const [agreedAmount] = candidates;
  const ambiguous = results?.some(({ detail }) =>
    detail?.ambiguous && !detail.alternatives?.includes(String(agreedAmount)));
  const verdict = trial?.error ?? (candidates.size > 1 ? 'Failure — alternatives disagree'
    : ambiguous ? 'Failure — incomplete or ambiguous amount'
    : candidates.has(trial?.expected ?? 0) ? (results?.[0]?.detail?.value === trial?.expected
      ? 'Success — top result matched' : 'Success — an alternative matched')
    : candidates.size ? 'Failure — recognized a different amount' : 'Failure — no parseable amount');

  return (
    <Card className="p-5 mb-4">
      <details onToggle={(event) => { if (!event.currentTarget.open) stop(); }}>
        <summary className="cursor-pointer text-sm font-semibold text-navy">Indian Amount Recognition Test</summary>
        <p className="mt-2 text-xs text-muted-foreground">Language {locale}. Test results do not change your ledger.</p>
        <div className="mt-3 space-y-2">
          <Label htmlFor="amount-test-expected">Expected amount (₹)</Label>
          <Input id="amount-test-expected" type="number" min="0.01" step="any" value={expected}
            disabled={running} onChange={(event) => setExpected(event.target.value)} placeholder="5500" />
          <p className="text-xs text-muted-foreground">Phrase hints {phrasesSupported ? 'supported by this browser' : 'unavailable'}.</p>
          {phrasesSupported && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={hintsEnabled} disabled={running}
                  onChange={(event) => onHintsChange(event.target.checked)} />
                Use on-device amount hints in tests and transactions when available
              </label>
              {hintsEnabled && <p className="text-xs text-muted-foreground">Language pack {pack ?? 'checking'}. Browser default is used until the pack is ready.</p>}
              {hintsEnabled && pack === 'downloadable' && (
                <Button size="sm" variant="outline" onClick={downloadPack}>Download language pack</Button>
              )}
              {packError && <p role="alert" className="text-sm">Language pack download failed.</p>}
            </>
          )}
          <Button onClick={running ? stop : start}
            disabled={!running && (!validExpected || !supported || blocked)}>
            {running ? 'Cancel test' : 'Start amount test'}
          </Button>
          <span className="ml-2 text-sm" role="status">{status === 'starting' ? 'Starting microphone…' : status === 'listening' ? 'Listening…' : ''}</span>
          {!supported && <p className="text-xs text-muted-foreground">Speech recognition is unavailable in this browser.</p>}
        </div>
        {trial && (
          <div className="mt-4 space-y-2 break-words text-sm" aria-label="Amount test results">
            <p className="font-semibold">{verdict}</p>
            <p>Expected ₹{trial.expected} · {trial.locale} · {trial.hints ? 'On-device hints' : 'Browser default'} · {(trial.duration / 1000).toFixed(2)} s</p>
            {results?.map(({ transcript, normalized, detail }, index) => (
              <div key={index} className="rounded border p-2">
                <p className="whitespace-pre-wrap"><strong>{index === 0 ? 'Raw transcript' : `Alternative ${index + 1}`}</strong> {transcript}</p>
                <p><strong>Normalized</strong> {normalized}</p>
                <p><strong>Parsed amount</strong> {detail?.ambiguous ? 'Incomplete or ambiguous' : detail ? `₹${detail.value}` : 'None'}</p>
              </div>
            ))}
          </div>
        )}
      </details>
    </Card>
  );
}
