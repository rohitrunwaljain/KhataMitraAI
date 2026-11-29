export const sarvamPath = '/api/diagnostics/sarvam';
const tokenKey = 'khatamitra:sarvam-access';
const formats = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];
type Locale = 'hi-IN' | 'mr-IN' | 'en-IN';

export function getSarvamToken(): string {
  try { return sessionStorage.getItem(tokenKey) ?? ''; } catch { return ''; }
}

export function setSarvamToken(token: string) {
  if (token) sessionStorage.setItem(tokenKey, token);
  else sessionStorage.removeItem(tokenKey);
}

export async function sarvamStatus(token = '', signal?: AbortSignal) {
  const response = await fetch(sarvamPath, {
    cache: 'no-store', signal, headers: token ? { 'x-sarvam-diagnostic-token': token } : undefined,
  });
  if (!response.ok) throw new Error('Could not check Sarvam access.');
  return response.json() as Promise<{ configured: boolean; authorized: boolean; requiresToken: boolean }>;
}

export function supportsSarvamCapture(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
    && typeof AudioContext !== 'undefined' && typeof MediaRecorder !== 'undefined'
    && formats.some((format) => MediaRecorder.isTypeSupported(format));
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
    const mimeType = formats.find((format) => MediaRecorder.isTypeSupported(format));
    if (!mimeType) { reject(new Error('unsupported-audio')); return; }
    const context = new AudioContext();
    let stream: MediaStream | undefined;
    let recorder: MediaRecorder | undefined;
    let clock: ReturnType<typeof setInterval> | undefined;
    let settled = false;
    let voiced = false;
    let lastVoiceAt = 0;
    const chunks: Blob[] = [];

    function cleanup() {
      clearInterval(clock);
      signal.removeEventListener('abort', abort);
      stream?.getTracks().forEach((track) => track.stop());
      void context.close().catch(() => {});
    }

    function finish(clip: Blob | null, error?: unknown) {
      if (settled) return;
      settled = true;
      if (recorder?.state === 'recording') recorder.stop();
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
      context.createMediaStreamSource(input).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      const endpoint = createVoiceEndpoint();
      const audio = new MediaRecorder(input, { mimeType });
      recorder = audio;
      audio.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      audio.onerror = () => finish(null, new Error('recording-failed'));
      audio.onstop = () => {
        const clip = new Blob(chunks, { type: audio.mimeType || mimeType });
        finish(voiced && clip.size ? clip : null);
      };
      audio.start();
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
          if (audio.state === 'recording') audio.stop();
          else finish(null);
        }
      }, 40);
      events.ready();
    }).catch((error) => finish(null, error));
  });
}

export async function transcribeSarvamTurn(clip: Blob, locale: Locale, token: string, signal: AbortSignal) {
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
        'x-sarvam-diagnostic-token': token,
        'x-sarvam-purpose': 'conversation',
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
