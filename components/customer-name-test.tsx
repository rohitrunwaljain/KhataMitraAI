'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { matchesExpectedName, type NamePrompt } from '@/lib/voice/nameDiagnostic';
import {
  getLocalLanguageStatus, installLocalLanguage, isSpeechRecognitionSupported,
  supportsRecognitionPhrases, VoiceRecognizer, type RecognitionAlternative,
} from '@/lib/voice/speechRecognition';

type Locale = 'hi-IN' | 'en-IN';

interface NameTrial {
  id: number;
  locale: Locale;
  prompt: NamePrompt;
  expected: string[];
  local: boolean;
  hints: string[];
  alternatives: RecognitionAlternative[];
  durationMs: number;
  error?: string;
}

interface Props {
  knownNames: readonly string[];
  voicePlaying: boolean;
  onActiveChange: (active: boolean) => void;
}

export function CustomerNameTest({ knownNames, voicePlaying, onActiveChange }: Props) {
  const [locale, setLocale] = useState<Locale>('hi-IN');
  const [prompt, setPrompt] = useState<NamePrompt>('standalone');
  const [expected, setExpected] = useState('');
  const [alternateSpelling, setAlternateSpelling] = useState('');
  const [supported, setSupported] = useState(false);
  const [phraseSupported, setPhraseSupported] = useState(false);
  const [local, setLocal] = useState(false);
  const [hintText, setHintText] = useState('');
  const [packs, setPacks] = useState<Partial<Record<Locale, Awaited<ReturnType<typeof getLocalLanguageStatus>>>>>({});
  const [installError, setInstallError] = useState(false);
  const [status, setStatus] = useState<'idle' | 'starting' | 'listening'>('idle');
  const [trials, setTrials] = useState<NameTrial[]>([]);
  const active = useRef<{ recognizer: VoiceRecognizer; timer: ReturnType<typeof setTimeout> } | null>(null);
  const busy = status !== 'idle';

  useEffect(() => {
    setSupported(isSpeechRecognitionSupported());
    setPhraseSupported(supportsRecognitionPhrases());
    return () => {
      if (!active.current) return;
      clearTimeout(active.current.timer);
      active.current.recognizer.abort();
      active.current = null;
    };
  }, []);

  useEffect(() => {
    if (!local) return;
    let current = true;
    void getLocalLanguageStatus(locale).then((status) => {
      if (current) setPacks((previous) => ({ ...previous, [locale]: status }));
    });
    return () => { current = false; };
  }, [locale, local]);

  const packStatus = packs[locale];

  async function downloadPack() {
    setInstallError(false);
    setPacks((previous) => ({ ...previous, [locale]: 'downloading' }));
    const installed = await installLocalLanguage(locale);
    const status = await getLocalLanguageStatus(locale);
    setPacks((previous) => ({ ...previous, [locale]: status }));
    setInstallError(!installed);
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

  function start() {
    if (active.current || !expected.trim() || voicePlaying || (local && packStatus !== 'available')) return;
    const recognizer = new VoiceRecognizer(locale);
    const startedAt = performance.now();
    const hints = local && phraseSupported
      ? [...new Set(hintText.split(',').map((name) => name.trim()).filter(Boolean))].slice(0, 10)
      : [];
    const config = { locale, prompt, expected: [expected.trim(), alternateSpelling.trim()].filter(Boolean), local, hints };
    const finish = (alternatives: RecognitionAlternative[], error?: string) => {
      if (active.current?.recognizer !== recognizer) return;
      stop();
      setTrials((previous) => [{
        id: startedAt, ...config, alternatives, error, durationMs: performance.now() - startedAt,
      }, ...previous].slice(0, 24));
    };
    active.current = { recognizer, timer: setTimeout(() => finish([], 'Timed out'), 30000) };
    setStatus('starting');
    onActiveChange(true);
    recognizer.start({
      onStart: () => setStatus('listening'),
      onDiagnosticResult: (alternatives) => finish(alternatives),
      onEnd: () => finish([], 'No final transcript'),
      onError: (error) => finish([], error),
    }, { local, phrases: hints });
  }

  const example = prompt === 'phrase' ? 'Ramesh Kumar ke naam par' : 'Ramesh Kumar';
  return (
    <Card className="p-5 mb-4">
      <details onToggle={(event) => { if (!event.currentTarget.open) stop(); }}>
        <summary className="cursor-pointer text-sm font-semibold text-navy">Customer Name Recognition Test</summary>
        <p className="mt-2 text-xs text-muted-foreground">Compare how your browser hears a name. Results stay on this screen.</p>
        {!supported && <p className="mt-2 text-sm">Speech recognition is unavailable in this browser.</p>}
        <fieldset disabled={busy} className="mt-4 space-y-3">
          <div className="space-y-1">
            <Label htmlFor="diagnostic-expected">Expected name</Label>
            <Input id="diagnostic-expected" value={expected} onChange={(event) => setExpected(event.target.value)} placeholder="Ramesh Kumar" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="diagnostic-spelling">Alternate spelling or script (optional)</Label>
            <Input id="diagnostic-spelling" value={alternateSpelling} onChange={(event) => setAlternateSpelling(event.target.value)} placeholder="रमेश कुमार" />
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-sm">
              Language
              <select className="rounded-md border bg-background px-2 py-2" value={locale}
                onChange={(event) => { setLocale(event.target.value as Locale); setInstallError(false); }}>
                <option value="hi-IN">Hindi (hi-IN)</option>
                <option value="en-IN">Indian English (en-IN)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Phrasing
              <select className="rounded-md border bg-background px-2 py-2" value={prompt}
                onChange={(event) => setPrompt(event.target.value as NamePrompt)}>
                <option value="standalone">Standalone name</option>
                <option value="phrase">Complete phrase</option>
              </select>
            </label>
          </div>
          <p className="text-xs text-muted-foreground">Say your expected name{prompt === 'phrase' ? ' followed by “ke naam par”' : ' by itself'}. Example “{example}”.</p>
          <p className="text-xs text-muted-foreground">Phrase biasing API {phraseSupported ? 'detected' : 'unavailable'}.</p>
          {phraseSupported && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={local}
                  onChange={(event) => { setLocal(event.target.checked); setInstallError(false); }} />
                Test on-device recognition
              </label>
              {local && (
                <>
                  <p className="text-xs text-muted-foreground">Language pack ({locale}) {packStatus ?? 'checking'}</p>
                  {packStatus === 'downloadable' && (
                    <Button type="button" size="sm" variant="outline" onClick={downloadPack}>Download language pack</Button>
                  )}
                  {packStatus === 'downloading' && (
                    <Button type="button" size="sm" variant="outline" onClick={async () => {
                      const status = await getLocalLanguageStatus(locale);
                      setPacks((previous) => ({ ...previous, [locale]: status }));
                    }}>Check download</Button>
                  )}
                  {packStatus === 'unavailable' && <p className="text-xs text-muted-foreground">Use browser default for this language.</p>}
                  {installError && <p role="alert" className="text-sm">Language pack download failed.</p>}
                  <Label htmlFor="diagnostic-hints">Phrase hints (optional, up to 10)</Label>
                  <Input id="diagnostic-hints" placeholder="Comma-separated customer names" value={hintText} onChange={(event) => setHintText(event.target.value)} />
                  {knownNames.length > 0 && (
                    <Button type="button" size="sm" variant="outline" onClick={() => setHintText(knownNames.slice(0, 10).join(', '))}>Use saved names</Button>
                  )}
                </>
              )}
            </div>
          )}
        </fieldset>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="button" onClick={busy ? stop : start}
            disabled={!busy && (!supported || voicePlaying || !expected.trim() || (local && packStatus !== 'available'))}>
            {busy ? 'Cancel test' : 'Start recognition test'}
          </Button>
          <span role="status" className="text-sm">
            {status === 'starting' ? 'Starting microphone…' : status === 'listening' ? 'Listening…' : ''}
          </span>
        </div>
        {trials.length > 0 && (
          <div className="mt-4 space-y-2" aria-label="Name recognition comparison">
            <h3 className="text-sm font-semibold">Comparison</h3>
            <p className="text-xs text-muted-foreground">Duration from pressing Start to final result or error.</p>
            {trials.map((trial) => {
              const rank = trial.alternatives.findIndex(({ transcript }) => matchesExpectedName(transcript, trial.expected, trial.prompt));
              return (
                <details key={trial.id} open={trial === trials[0]} className="rounded-md border p-2 text-sm">
                  <summary className="cursor-pointer break-words">
                    {trial.locale} · {trial.prompt === 'phrase' ? 'Complete phrase' : 'Standalone name'} · {trial.local ? 'On-device' : 'Browser default'} · {trial.hints.length} hints · {(trial.durationMs / 1000).toFixed(2)} s · {trial.error ?? (rank === 0 ? 'Top result matched' : rank > 0 ? `Alternative ${rank + 1} matched` : 'No match')}
                  </summary>
                  <p className="mt-2 break-words">Expected {trial.expected.join(' / ')}</p>
                  {trial.alternatives.length > 0 && (
                    <ol className="ml-5 list-decimal break-words">
                      {trial.alternatives.map(({ transcript, confidence }, rank) => (
                        <li key={rank} className="whitespace-pre-wrap">
                          <span className="font-medium">{rank === 0 ? 'Raw transcript' : `Alternative ${rank + 1}`}</span>{' '}{transcript || 'Empty transcript'} · confidence {confidence === undefined ? 'unavailable' : confidence.toFixed(3)}
                        </li>
                      ))}
                    </ol>
                  )}
                </details>
              );
            })}
          </div>
        )}
      </details>
    </Card>
  );
}
