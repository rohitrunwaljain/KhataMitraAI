/**
 * Browser Speech Recognition wrapper.
 * Uses the Web Speech API (webkitSpeechRecognition / SpeechRecognition).
 * Works in Chrome/Edge. Firefox has no native support.
 */

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      length: number;
      isFinal: boolean;
      [index: number]: { transcript: string; confidence: number };
    };
  };
  resultIndex: number;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  phrases?: SpeechRecognitionPhraseLike[];
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onaudioend: (() => void) | null;
  onspeechend: (() => void) | null;
  onaudiostart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onnomatch: (() => void) | null;
}

interface SpeechRecognitionPhraseLike {
  phrase: string;
  boost: number;
}

type LanguagePackStatus = 'available' | 'downloadable' | 'downloading' | 'unavailable';

type SpeechRecognitionConstructor = {
  new (): SpeechRecognitionLike;
  available?: (options: { langs: string[]; processLocally: boolean }) => Promise<LanguagePackStatus>;
  install?: (options: { langs: string[]; processLocally: boolean }) => Promise<boolean>;
};

function getPhraseConstructor() {
  return typeof window === 'undefined' ? undefined : (window as unknown as {
    SpeechRecognitionPhrase?: new (phrase: string, boost: number) => SpeechRecognitionPhraseLike;
  }).SpeechRecognitionPhrase;
}

export function supportsRecognitionPhrases(): boolean {
  const Ctor = getSpeechRecognitionConstructor();
  if (!Ctor || !getPhraseConstructor()) return false;
  try {
    return 'phrases' in new Ctor();
  } catch {
    return false;
  }
}

export async function getLocalLanguageStatus(lang: string): Promise<LanguagePackStatus> {
  const Ctor = getSpeechRecognitionConstructor();
  try {
    return await Ctor?.available?.({ langs: [lang], processLocally: true }) ?? 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export async function installLocalLanguage(lang: string): Promise<boolean> {
  const Ctor = getSpeechRecognitionConstructor();
  try {
    return await Ctor?.install?.({ langs: [lang], processLocally: true }) ?? false;
  } catch {
    return false;
  }
}

export interface RecognitionAlternative {
  transcript: string;
  confidence?: number;
}

interface RecognitionOptions {
  local?: boolean;
  phrases?: readonly string[];
  finishOnEnd?: boolean;
}

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  return (
    (window as unknown as { SpeechRecognition?: SpeechRecognitionConstructor }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionConstructor }).webkitSpeechRecognition ||
    null
  );
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export interface RecognitionCallbacks {
  onActivity?: (event: string) => void;
  onInterim?: (text: string) => void;
  onDiagnosticResult?: (alternatives: RecognitionAlternative[]) => void;
  onFinal?: (text: string, alternatives?: string[], raw?: string, confidence?: (number | undefined)[]) => void;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: string) => void;
}

export class VoiceRecognizer {
  private recognition: SpeechRecognitionLike | null = null;
  constructor(private lang = 'hi-IN') {}

  setLanguage(lang: string): void {
    this.lang = lang;
  }

  isSupported(): boolean {
    return isSpeechRecognitionSupported();
  }

  start(callbacks: RecognitionCallbacks, options: RecognitionOptions = {}): void {
    this.abort();
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      callbacks.onError?.('unsupported');
      return;
    }

    try {
      const recognition = new Ctor();
      this.recognition = recognition;
      recognition.lang = this.lang;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 5;
      if (options.local) {
        if (!('processLocally' in recognition)) {
          this.abort();
          callbacks.onError?.('local-not-supported');
          return;
        }
        recognition.processLocally = true;
      }
      if (options.phrases?.length) {
        const Phrase = getPhraseConstructor();
        if (!options.local || !Phrase || !('phrases' in recognition)) {
          this.abort();
          callbacks.onError?.('phrases-not-supported');
          return;
        }
        recognition.phrases = options.phrases.map((text) => new Phrase(text, 2));
      }

      const current = () => this.recognition === recognition;
      recognition.onstart = () => {
        if (current()) callbacks.onStart?.();
      };
      recognition.onaudiostart = () => {
        if (current()) callbacks.onActivity?.('audio-start');
      };
      recognition.onspeechstart = () => {
        if (current()) callbacks.onActivity?.('speech-start');
      };
      recognition.onaudioend = () => {
        if (current()) callbacks.onActivity?.('audio-end');
      };
      recognition.onspeechend = () => {
        if (current()) callbacks.onActivity?.('speech-end');
      };
      recognition.onresult = (event) => {
        if (!current()) return;
        callbacks.onActivity?.('result-event');
        const result = event.results[event.resultIndex];
        if (!result?.[0]) return;
        const primary = result[0].transcript.trim();
        if (!primary && !callbacks.onDiagnosticResult) return;
        if (!result.isFinal) {
          callbacks.onInterim?.(result[0].transcript);
          return;
        }
        if (!options.finishOnEnd) this.abort();
        if (callbacks.onDiagnosticResult) {
          callbacks.onDiagnosticResult(Array.from(result, ({ transcript, confidence }) => ({
            transcript, confidence: Number.isFinite(confidence) ? confidence : undefined,
          })));
        }
        if (callbacks.onFinal) {
          callbacks.onFinal(primary, Array.from(result, (entry) => entry.transcript.trim()), result[0].transcript,
            Array.from(result, ({ confidence }) => Number.isFinite(confidence) ? confidence : undefined));
        }
      };
      recognition.onnomatch = () => {
        if (current()) callbacks.onActivity?.('browser-no-match');
      };
      recognition.onerror = (event) => {
        if (!current()) return;
        if (!options.finishOnEnd) this.abort();
        callbacks.onError?.(event.error);
      };
      recognition.onend = () => {
        if (!current()) return;
        this.recognition = null;
        callbacks.onEnd?.();
      };
      recognition.start();
    } catch {
      this.abort();
      callbacks.onError?.('start-failed');
    }
  }

  abort(): void {
    const recognition = this.recognition;
    this.recognition = null;
    try {
      recognition?.abort();
    } catch {
      // The browser may already have released the recognizer.
    }
  }
}
