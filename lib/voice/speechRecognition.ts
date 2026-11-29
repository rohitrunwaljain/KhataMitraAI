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
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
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
  onFinal?: (text: string, alternatives?: string[]) => void;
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

  start(callbacks: RecognitionCallbacks): void {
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
        const result = event.results[event.resultIndex];
        if (!result?.[0]) return;
        const primary = result[0].transcript.trim();
        if (!primary) return;
        if (!result.isFinal) {
          callbacks.onInterim?.(primary);
          return;
        }
        const alternatives = Array.from(result, (entry) => entry.transcript.trim());
        this.abort();
        callbacks.onFinal?.(primary, alternatives);
      };
      recognition.onerror = (event) => {
        if (!current()) return;
        this.abort();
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
