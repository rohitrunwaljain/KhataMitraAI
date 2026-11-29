'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { extractAmountDetailed, normalizeAmountText } from '@/lib/parser/numbers';
import {
  isSpeechRecognitionSupported, VoiceRecognizer, type RecognitionAlternative,
} from '@/lib/voice/speechRecognition';

interface Props {
  locale: string;
  onActiveChange: (active: boolean) => void;
  blocked: boolean;
}

interface Trial {
  expected: number;
  duration: number;
  hypotheses: RecognitionAlternative[];
  error?: string;
  locale: string;
}

export function IndianAmountTest({ locale, onActiveChange, blocked }: Props) {
  const [expected, setExpected] = useState('');
  const [supported, setSupported] = useState(false);
  const [status, setStatus] = useState<'idle' | 'starting' | 'listening'>('idle');
  const [trial, setTrial] = useState<Trial>();
  const active = useRef<{ recognizer: VoiceRecognizer; timer: ReturnType<typeof setTimeout> } | null>(null);

  useEffect(() => {
    setSupported(isSpeechRecognitionSupported());
    return () => {
      if (active.current) {
        clearTimeout(active.current.timer);
        active.current.recognizer.abort();
        active.current = null;
      }
    };
  }, []);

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
  const running = status !== 'idle';

  function start() {
    if (active.current || !validExpected || blocked) return;
    const recognizer = new VoiceRecognizer(locale);
    const started = performance.now();
    const finish = (hypotheses: RecognitionAlternative[], error?: string) => {
      if (active.current?.recognizer !== recognizer) return;
      stop();
      setTrial({ expected: expectedAmount, duration: performance.now() - started, hypotheses, error, locale });
    };
    active.current = { recognizer, timer: setTimeout(() => finish([], 'Timed out waiting for a final transcript'), 30000) };
    setStatus('starting');
    onActiveChange(true);
    recognizer.start({
      onStart: () => setStatus('listening'),
      onDiagnosticResult: (hypotheses) => finish(hypotheses),
      onEnd: () => finish([], 'Browser ended without a final transcript'),
      onError: (error) => finish([], error),
    });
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
            <p>Expected ₹{trial.expected} · {trial.locale} · Browser default · {(trial.duration / 1000).toFixed(2)} s</p>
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
