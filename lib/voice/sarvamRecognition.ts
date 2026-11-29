const sarvamPath = '/api/speech/sarvam';
type Locale = 'hi-IN' | 'mr-IN' | 'en-IN';

export async function sarvamStatus(signal?: AbortSignal) {
  if (signal?.aborted) throw signal.reason;
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const deadline = setTimeout(abort, 2500);
  try {
    const response = await fetch(sarvamPath, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error('Could not check Sarvam availability.');
    return await response.json() as { available: boolean };
  } finally {
    clearTimeout(deadline);
    signal?.removeEventListener('abort', abort);
  }
}

export function supportsSarvamCapture(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
    && typeof AudioContext !== 'undefined';
}

function wavClip(samples: Int16Array, rate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, 'RIFF'); write(8, 'WAVEfmt '); write(36, 'data');
  view.setUint32(4, buffer.byteLength - 8, true);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => view.setInt16(44 + index * 2, sample, true));
  return new Blob([buffer], { type: 'audio/wav' });
}

export function createVoiceEndpoint() {
  let frames = 0;
  let voiced = false;
  let lastVoice = 0;
  return (rms: number, elapsed: number): 'waiting' | 'speech-start' | 'speech' | 'end' | 'no-speech' => {
    if (rms >= 0.014) {
      frames++;
      if (voiced || frames >= 2) lastVoice = elapsed;
    } else {
      frames = 0;
    }
    if (!voiced && frames >= 2) {
      voiced = true;
      return 'speech-start';
    }
    if (!voiced) return elapsed >= 12000 ? 'no-speech' : 'waiting';
    return elapsed - lastVoice >= 650 || elapsed >= 15000 ? 'end' : 'speech';
  };
}

/** Records one short utterance and closes all mic resources before returning the clip. */
export function captureSarvamTurn(signal: AbortSignal, events: {
  ready: () => void;
  speechStart: () => void;
  speechEnd: (lastVoiceAt: number) => void;
}): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const context = new AudioContext({ sampleRate: 16000 });
    let stream: MediaStream | undefined;
    let processor: ScriptProcessorNode | undefined;
    let clock: ReturnType<typeof setInterval> | undefined;
    let settled = false;
    let voiced = false;
    let lastVoiceAt = 0;
    const captured = new Int16Array(context.sampleRate * 15);
    let sampleCount = 0;

    function cleanup() {
      clearInterval(clock);
      signal.removeEventListener('abort', abort);
      if (processor) { processor.onaudioprocess = null; processor.disconnect(); }
      stream?.getTracks().forEach((track) => track.stop());
      void context.close().catch(() => {});
    }

    function finish(clip: Blob | null, error?: unknown) {
      if (settled) return;
      settled = true;
      cleanup();
      if (error !== undefined) reject(error);
      else resolve(clip);
    }

    function abort() { finish(null, signal.reason); }
    signal.addEventListener('abort', abort, { once: true });

    // Resume inside the user gesture, before awaiting device selection.
    const resume = context.resume();
    void resume.catch((error) => finish(null, error));
    void navigator.mediaDevices.getUserMedia({ audio: true }).then(async (input) => {
      if (settled) { input.getTracks().forEach((track) => track.stop()); return; }
      stream = input;
      await resume;
      if (settled) return;
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      const source = context.createMediaStreamSource(input);
      source.connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      const endpoint = createVoiceEndpoint();
      // Use mono PCM so the server can verify actual duration without a media decoder.
      const pcm = context.createScriptProcessor(2048, 1, 1);
      processor = pcm;
      pcm.onaudioprocess = ({ inputBuffer }) => {
        const channel = inputBuffer.getChannelData(0);
        const count = Math.min(channel.length, captured.length - sampleCount);
        for (let i = 0; i < count; i++) {
          captured[sampleCount++] = Math.round(Math.max(-1, Math.min(1, channel[i])) * 32767);
        }
      };
      source.connect(pcm);
      pcm.connect(context.destination);
      const started = performance.now();
      clock = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        let energy = 0;
        for (const sample of samples) energy += sample * sample;
        const rms = Math.sqrt(energy / samples.length);
        const now = performance.now();
        const phase = endpoint(rms, now - started);
        if (phase === 'speech-start') {
          voiced = true;
          events.speechStart();
        }
        if (voiced && rms >= 0.014) lastVoiceAt = now;
        if (phase === 'end' || phase === 'no-speech') {
          clearInterval(clock);
          if (voiced) events.speechEnd(lastVoiceAt);
          finish(voiced && sampleCount ? wavClip(captured.subarray(0, sampleCount), context.sampleRate) : null);
        }
      }, 40);
      events.ready();
    }).catch((error) => finish(null, error));
  });
}

export async function transcribeSarvamTurn(clip: Blob, locale: Locale, signal: AbortSignal) {
  if (signal.aborted) throw signal.reason;
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  signal.addEventListener('abort', abort, { once: true });
  const deadline = setTimeout(() => controller.abort(new Error('sarvam-timeout')), 24000);
  try {
    const response = await fetch(sarvamPath, {
      method: 'POST', body: clip, signal: controller.signal,
      headers: {
        'content-type': clip.type,
        'x-sarvam-locale': locale,
      },
    });
    if (!response.ok) throw new Error(`sarvam-http-${response.status}`);
    const data = await response.json() as { results?: { transcript?: string; durationMs?: number }[] };
    const result = data.results?.[0];
    if (typeof result?.transcript !== 'string') throw new Error('sarvam-transcription-failed');
    return { transcript: result.transcript, durationMs: result.durationMs };
  } finally {
    clearTimeout(deadline);
    signal.removeEventListener('abort', abort);
  }
}
