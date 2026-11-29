'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { sarvamStatus, supportsSarvamCapture } from '@/lib/voice/sarvamRecognition';
import type { SpeechEngine } from '@/lib/types';

export function SpeechEngineSettings({
  engine, onChange,
}: { engine: SpeechEngine; onChange: (engine: SpeechEngine) => void }) {
  const [available, setAvailable] = useState<boolean>();

  useEffect(() => {
    const controller = new AbortController();
    if (!supportsSarvamCapture()) {
      setAvailable(false);
      return;
    }
    void sarvamStatus(controller.signal).then(({ available }) => setAvailable(available)).catch(() => {
      if (!controller.signal.aborted) setAvailable(false);
    });
    return () => controller.abort();
  }, []);

  return (
    <Card className="space-y-3 p-5 mb-4 text-sm">
      <label className="flex flex-col gap-2 font-semibold">
        Speech Recognition Engine
        <select className="rounded border bg-background p-2 font-normal" value={engine}
          onChange={(event) => onChange(event.target.value as SpeechEngine)}>
          <option value="auto">Auto (Recommended and Default)</option>
          <option value="sarvam">Sarvam AI</option>
          <option value="browser">Browser Speech Recognition</option>
        </select>
      </label>
      <p>{engine === 'browser' || available === false ? 'Engine for the next turn: Browser Speech Recognition.'
        : available ? 'Engine for the next turn: Sarvam AI.' : 'Checking Sarvam availability…'}</p>
      <p>Voice audio is sent to Sarvam AI when Sarvam is active. Browser recognition may send audio to your browser provider.</p>
    </Card>
  );
}
