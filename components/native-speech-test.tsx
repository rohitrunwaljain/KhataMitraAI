'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { getSpeechRecognitionConstructor } from '@/lib/voice/speechRecognition';

type NativeRecognition = InstanceType<NonNullable<ReturnType<typeof getSpeechRecognitionConstructor>>>;

interface Props {
  blocked: boolean;
  onActiveChange: (active: boolean) => void;
}

export function NativeSpeechTest({ blocked, onActiveChange }: Props) {
  const [locale, setLocale] = useState('hi-IN');
  const [status, setStatus] = useState('Ready');
  const [active, setActive] = useState(false);
  const [interim, setInterim] = useState('');
  const [final, setFinal] = useState('');
  const [error, setError] = useState('');
  const [duration, setDuration] = useState<number | null>(null);
  const [timings, setTimings] = useState<Record<string, number>>({});
  const [sample, setSample] = useState('');
  const [stimulus, setStimulus] = useState('');
  const [device, setDevice] = useState('');
  const [benchmarkResult, setBenchmarkResult] = useState<{
    transcript: string | null; firstInterimMs?: number; finalMs?: number; postSpeechFinalMs?: number;
    locale: string; error?: string; alternatives?: { transcript: string; confidence?: number }[][];
  } | null>(null);
  const session = useRef<NativeRecognition | null>(null);

  useEffect(() => () => {
    const recognition = session.current;
    session.current = null;
    recognition?.abort();
  }, []);

  function start() {
    if (session.current || blocked) return;
    const Recognition = getSpeechRecognitionConstructor();
    setInterim('');
    setFinal('');
    setError('');
    setDuration(null);
    setTimings({});
    setBenchmarkResult(null);
    if (!Recognition) {
      setError('Speech recognition is unavailable in this browser.');
      return;
    }

    const startedAt = performance.now();
    try {
      const recognition = new Recognition();
      session.current = recognition;
      recognition.lang = locale;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 5;
      setActive(true);
      onActiveChange(true);
      setStatus('Starting…');
      const current = () => session.current === recognition;
      let speechStartAt: number | undefined;
      let speechEndAt: number | undefined;
      let interimReceived = false;
      let finalReceived = false;
      let firstInterimAt: number | undefined;
      let lastFinalAt: number | undefined;
      let lastFinal = '';
      let alternatives: NonNullable<typeof benchmarkResult>['alternatives'];
      let browserError: string | undefined;
      const elapsed = (end?: number, start?: number) =>
        start !== undefined && end !== undefined && end >= start ? Math.round(end - start) : undefined;
      const time = (label: string, from?: number) => {
        if (from === undefined) return;
        const ms = Math.round(performance.now() - from);
        setTimings((previous) => ({ ...previous, [label]: ms }));
      };
      recognition.onstart = () => {
        if (!current()) return;
        time('Start → ready', startedAt);
        setStatus('Listening…');
      };
      recognition.onspeechstart = () => { if (current()) speechStartAt = performance.now(); };
      recognition.onspeechend = () => { if (current()) speechEndAt = performance.now(); };
      recognition.onresult = ({ results }) => {
        if (!current()) return;
        const segments = Array.from(results);
        const interimText = segments.filter((result) => !result.isFinal).map((result) => result[0]?.transcript ?? '').join(' ');
        const finalText = segments.filter((result) => result.isFinal).map((result) => result[0]?.transcript ?? '').join(' ');
        if (interimText && !interimReceived) {
          interimReceived = true;
          firstInterimAt = performance.now();
          time('Speech start → first interim', speechStartAt);
        }
        if (finalText && !finalReceived) {
          finalReceived = true;
          time('Speech end → final result', speechEndAt);
        }
        if (finalText.trim() && lastFinal !== finalText) {
          lastFinal = finalText;
          lastFinalAt = performance.now();
          alternatives = segments.filter((result) => result.isFinal).map((result) =>
            Array.from(result, ({ transcript, confidence }) => ({
              transcript, confidence: Number.isFinite(confidence) ? confidence : undefined,
            })));
        }
        setInterim(interimText);
        setFinal(finalText);
      };
      recognition.onerror = (event) => {
        if (!current()) return;
        browserError = event.error;
        setError([event.error, event.message].filter(Boolean).join(' — '));
      };
      recognition.onend = () => {
        if (!current()) return;
        session.current = null;
        setDuration(performance.now() - startedAt);
        setBenchmarkResult({
          locale, transcript: lastFinal || null, error: browserError, alternatives,
          firstInterimMs: elapsed(firstInterimAt, speechStartAt),
          finalMs: elapsed(lastFinalAt, speechStartAt),
          postSpeechFinalMs: elapsed(lastFinalAt, speechEndAt),
        });
        setStatus('Ended');
        setActive(false);
        onActiveChange(false);
      };
      recognition.start();
    } catch (error) {
      session.current = null;
      setDuration(performance.now() - startedAt);
      setError(error instanceof Error ? error.message : 'Recognition could not start.');
      setBenchmarkResult({ locale, transcript: null, error: 'start-failed' });
      setStatus('Ended');
      setActive(false);
      onActiveChange(false);
    }
  }

  function stop() {
    if (!session.current) return;
    try {
      session.current.stop();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Recognition could not stop.');
    }
  }

  return (
    <Card className="p-5 mb-4">
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-navy">Native Speech Recognition Test</summary>
        <div className="mt-3 space-y-2 text-sm">
          <label className="flex flex-wrap items-center gap-2">
            Language
            <select className="rounded-md border bg-background p-2" value={locale} disabled={active}
              onChange={(event) => setLocale(event.target.value)}>
              <option value="hi-IN">Hindi (hi-IN)</option>
              <option value="mr-IN">Marathi (mr-IN)</option>
              <option value="en-IN">Indian English (en-IN)</option>
            </select>
          </label>
          <div className="flex items-center gap-2">
            <Button type="button" onClick={start} disabled={active || blocked}>Start</Button>
            <Button type="button" variant="outline" onClick={stop} disabled={!active}>Stop</Button>
            <span role="status">{status}</span>
          </div>
          <p className="whitespace-pre-wrap break-words"><strong>Live interim</strong> {interim || '—'}</p>
          <p className="whitespace-pre-wrap break-words"><strong>Final transcript</strong> {final || '—'}</p>
          <p><strong>Duration</strong> {duration == null ? '—' : `${(duration / 1000).toFixed(2)} s`}</p>
          {Object.entries(timings).map(([label, ms]) => (
            <p key={label}><strong>{label}</strong> {ms} ms</p>
          ))}
          <p><strong>Browser error</strong> {error || '—'}</p>
          {benchmarkResult && (
            <details>
              <summary className="cursor-pointer">Export benchmark result</summary>
              <div className="mt-2 flex flex-col gap-2">
                <label>Stimulus ID <input className="border px-1" value={stimulus} onChange={(event) => setStimulus(event.target.value)} /></label>
                <label>Sample ID <input className="border px-1" value={sample} onChange={(event) => setSample(event.target.value)} /></label>
                <label>Device and browser <input className="border px-1" value={device} onChange={(event) => setDevice(event.target.value)} /></label>
                {stimulus.trim() && sample.trim() && device.trim() && (
                  <textarea className="w-full border p-2 font-mono text-xs" rows={4} readOnly aria-label="Benchmark JSON line"
                    value={JSON.stringify({ engine: `web-speech/${benchmarkResult.locale}`, device: device.trim(),
                      stimulus: stimulus.trim(), sample: sample.trim(), ...benchmarkResult })}
                  />
                )}
              </div>
            </details>
          )}
        </div>
      </details>
    </Card>
  );
}
