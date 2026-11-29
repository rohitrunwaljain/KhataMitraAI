'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getSarvamToken, sarvamStatus, setSarvamToken, supportsSarvamCapture } from '@/lib/voice/sarvamRecognition';
import type { SpeechEngine } from '@/lib/types';

export function SpeechEngineSettings({
  engine, onChange,
}: { engine: SpeechEngine; onChange: (engine: SpeechEngine) => void }) {
  const [status, setStatus] = useState<{ configured: boolean; authorized: boolean; requiresToken: boolean }>();
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');
  const [checking, setChecking] = useState(false);
  const [canCapture, setCanCapture] = useState(false);

  useEffect(() => {
    setCanCapture(supportsSarvamCapture());
    const controller = new AbortController();
    void sarvamStatus(getSarvamToken(), controller.signal).then(setStatus).catch(() => {
      if (!controller.signal.aborted) setMessage('Could not check Sarvam access.');
    });
    return () => controller.abort();
  }, []);

  async function connect() {
    setChecking(true);
    setMessage('');
    try {
      const next = await sarvamStatus(token.trim(), AbortSignal.timeout(6000));
      setStatus(next);
      if (next.authorized) {
        setSarvamToken(token.trim());
        setToken('');
      } else {
        setMessage('That diagnostic access token was not accepted.');
      }
    } catch {
      setMessage('Could not verify access for this browser tab.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <Card className="space-y-3 p-5 mb-4 text-sm">
      <label className="flex flex-col gap-2 font-semibold">
        Speech Recognition Engine
        <select className="rounded border bg-background p-2 font-normal" value={engine}
          onChange={(event) => onChange(event.target.value as SpeechEngine)}>
          <option value="auto">Auto</option>
          <option value="sarvam">Sarvam AI</option>
          <option value="browser">Browser Speech Recognition</option>
        </select>
      </label>
      {engine === 'browser' ? <p>Voice transactions use browser recognition.</p> : (
        <>
          <p>When connected, voice transactions send completed recordings to Sarvam AI. Browser recognition is available without a key.</p>
          {status && !status.configured && <p>Sarvam is not configured on this server. Using browser recognition.</p>}
          {status?.configured && !canCapture && <p>This browser cannot record for Sarvam. Using browser recognition.</p>}
          {status?.configured && canCapture && status.requiresToken && (
            status.authorized ? (
              <div className="flex items-center justify-between gap-2">
                <p>Sarvam connected in this tab.</p>
                <Button type="button" size="sm" variant="outline" onClick={() => {
                  setSarvamToken('');
                  setStatus({ ...status, authorized: false });
                }}>Disconnect</Button>
              </div>
            ) : (
              <form className="space-y-2" onSubmit={(event) => {
                event.preventDefault();
                if (!checking && token.trim()) void connect();
              }}>
                <label className="flex flex-col gap-1">
                  Diagnostic access token
                  <input className="rounded border p-2" type="password" autoComplete="off"
                    value={token} onChange={(event) => setToken(event.target.value)} />
                </label>
                <Button type="submit" size="sm" disabled={checking || !token.trim()}>
                  {checking ? 'Checking…' : 'Connect Sarvam'}
                </Button>
              </form>
            )
          )}
          {status?.authorized && canCapture && !status.requiresToken && <p>Sarvam is available on this local server.</p>}
        </>
      )}
      {message && <p role="status">{message}</p>}
    </Card>
  );
}
