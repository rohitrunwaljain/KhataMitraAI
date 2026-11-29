'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const path = '/api/diagnostics/sarvam';
const clipLimitMs = 12000;
const formats = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

interface Result {
  mode: 'verbatim' | 'transcribe';
  transcript?: string;
  amount?: number | null;
  durationMs?: number;
  error?: string;
}

interface Attempt {
  controller: AbortController;
  stream?: MediaStream;
  recorder?: MediaRecorder;
  timer?: number;
}

function releaseMic(attempt: Attempt) {
  window.clearTimeout(attempt.timer);
  attempt.stream?.getTracks().forEach((track) => track.stop());
  attempt.stream = undefined;
}

export function SarvamSpeechTest({
  blocked, onActiveChange,
}: { blocked: boolean; onActiveChange: (active: boolean) => void }) {
  const [config, setConfig] = useState<{ configured: boolean; requiresToken: boolean }>();
  const [token, setToken] = useState('');
  const [compare, setCompare] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'requesting' | 'recording' | 'transcribing'>('idle');
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState('');
  const current = useRef<Attempt | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(path, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        setConfig(await response.json());
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not check Sarvam configuration.');
      });
    return () => {
      controller.abort();
      const attempt = current.current;
      current.current = null;
      if (!attempt) return;
      attempt.controller.abort();
      releaseMic(attempt);
      onActiveChange(false);
    };
  }, [onActiveChange]);

  function finish(attempt: Attempt, message = '') {
    if (current.current !== attempt) return;
    current.current = null;
    releaseMic(attempt);
    setError(message);
    setPhase('idle');
    onActiveChange(false);
  }

  async function send(attempt: Attempt, clip: Blob) {
    if (current.current !== attempt) return;
    releaseMic(attempt);
    if (clip.size === 0) {
      finish(attempt, 'No audio was recorded. Try again.');
      return;
    }
    setPhase('transcribing');
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: {
          'Content-Type': clip.type,
          'X-Sarvam-Diagnostic-Token': token.trim(),
          'X-Sarvam-Compare': compare ? '1' : '0',
        },
        body: clip,
        signal: attempt.controller.signal,
      });
      const data = await response.json() as { results?: Result[]; error?: string };
      if (!response.ok || !data.results) {
        finish(attempt, data.error ?? 'Transcription failed. Try again.');
        return;
      }
      if (current.current === attempt) setResults(data.results);
      finish(attempt);
    } catch {
      finish(attempt, 'Could not reach the diagnostic server.');
    }
  }

  async function record() {
    if (blocked || !config?.configured || current.current) return;
    setError('');
    setResults([]);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording requires a supported browser on HTTPS or localhost.');
      return;
    }
    const mimeType = formats.find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      setError('This browser does not offer a supported audio recording format.');
      return;
    }

    const attempt: Attempt = { controller: new AbortController() };
    current.current = attempt;
    setPhase('requesting');
    onActiveChange(true);
    try {
      attempt.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (current.current !== attempt) {
        releaseMic(attempt);
        return;
      }
      const recorder = new MediaRecorder(attempt.stream, { mimeType });
      attempt.recorder = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onerror = () => finish(attempt, 'Microphone recording failed.');
      recorder.onstop = () => void send(attempt, new Blob(chunks, { type: recorder.mimeType || mimeType }));
      recorder.start();
      setPhase('recording');
      attempt.timer = window.setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, clipLimitMs);
    } catch {
      finish(attempt, 'Could not record. Check browser microphone permissions and try again.');
    }
  }

  return (
    <Card className="p-5 mb-4">
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-navy">Sarvam Speech Recognition Test</summary>
        <div className="mt-3 space-y-3 text-sm">
          <p>Saaras v4 · Hindi · Verbatim</p>
          {config && !config.configured && (
            <p>Sarvam is not configured. Set the server’s API key and, on a hosted build, a diagnostic access token.</p>
          )}
          {config?.configured && (
            <>
              <p>With Record, this test sends up to 12 seconds of audio to Sarvam AI.</p>
              <p>Try “dhai hazaar”, “do hazaar paanch sau”, “teen hazaar paanch sau”, or “saadhe paanch hazaar”.</p>
              {config.requiresToken && (
                <label className="flex flex-col gap-1">
                  Diagnostic access token
                  <input type="password" autoComplete="off" className="rounded border p-2"
                    value={token} onChange={(event) => setToken(event.target.value)} disabled={phase !== 'idle'} />
                </label>
              )}
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={compare} onChange={(event) => setCompare(event.target.checked)}
                  disabled={phase !== 'idle'} />
                Compare with standard transcription using a second request
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" onClick={record}
                  disabled={blocked || phase !== 'idle' || (config.requiresToken && !token.trim())}>Record</Button>
                <Button type="button" variant="outline" disabled={phase !== 'recording'}
                  onClick={() => {
                    const recorder = current.current?.recorder;
                    if (recorder?.state === 'recording') recorder.stop();
                  }}>Stop and transcribe</Button>
                <span role="status">{{
                  idle: '', requesting: 'Waiting for microphone…', recording: 'Recording…', transcribing: 'Transcribing…',
                }[phase]}</span>
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          {results.map((result) => (
            <div key={result.mode} className="space-y-1 rounded border p-3">
              <h3 className="font-medium">{result.mode === 'verbatim' ? 'Verbatim' : 'Standard transcription'}</h3>
              {result.error ? <p>{result.error}</p> : (
                <>
                  <p className="whitespace-pre-wrap break-words">Raw transcript: {result.transcript || 'No speech returned'}</p>
                  <p>Parsed amount: {result.amount == null ? 'None or ambiguous' : rupees.format(result.amount)}</p>
                  <p>Transcription duration: {result.durationMs} ms (server round trip)</p>
                </>
              )}
            </div>
          ))}
        </div>
      </details>
    </Card>
  );
}
