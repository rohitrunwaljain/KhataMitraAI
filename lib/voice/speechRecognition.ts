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
  onInterim?: (text: string) => void;
  onFinal?: (text: string, alternatives?: string[]) => void;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: string) => void;
}

export class VoiceRecognizer {
  private recognition: SpeechRecognitionLike | null = null;
  private callbacks: RecognitionCallbacks = {};
  private active = false;
  private desiredLang = 'hi-IN';
  private startRetries = 0;
  private readonly MAX_RETRIES = 3;
  private retryTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(lang: string = 'hi-IN') {
    this.desiredLang = lang;
  }

  setLanguage(lang: string): void {
    this.desiredLang = lang;
    if (this.recognition) {
      this.recognition.lang = lang;
    }
  }

  isSupported(): boolean {
    return isSpeechRecognitionSupported();
  }

  isActive(): boolean {
    return this.active;
  }

  /**
   * Force-reset the active flag. Used before starting to handle cases
   * where onend didn't fire (Chrome mobile bug), leaving active stuck.
   */
  forceReset(): void {
    if (this.active && this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // ignore
      }
    }
    this.active = false;
  }

  start(callbacks: RecognitionCallbacks): void {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      callbacks.onError?.('unsupported');
      return;
    }

    // If already active, abort first
    if (this.active && this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // ignore
      }
      this.active = false;
    }

    // Clean up any pending retry
    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout);
      this.retryTimeout = null;
    }

    this.startRetries = 0;
    this.callbacks = callbacks;
    this.doStart(Ctor);
  }

  /**
   * Actually create and start a recognition instance.
   * Includes retry logic for Chrome's "recognition already started" error.
   */
  private doStart(Ctor: SpeechRecognitionConstructor): void {
    this.recognition = new Ctor();
    this.recognition.lang = this.desiredLang;
    this.recognition.continuous = false;
    this.recognition.interimResults = true;
    this.recognition.maxAlternatives = 5;

    this.recognition.onstart = () => {
      this.active = true;
      this.startRetries = 0;
      this.callbacks.onStart?.();
    };

    this.recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interimText = '';
      let finalText = '';
      let alternatives: string[] | undefined;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalText += result[0].transcript;
          if (result.length > 1) {
            alternatives = [];
            for (let j = 0; j < result.length; j++) {
              const t = result[j].transcript.trim();
              if (t && !alternatives.includes(t)) {
                alternatives.push(t);
              }
            }
          }
        } else {
          interimText += result[0].transcript;
        }
      }

      if (interimText) {
        this.callbacks.onInterim?.(interimText);
      }
      if (finalText) {
        this.callbacks.onFinal?.(finalText.trim(), alternatives);
      }
    };

    this.recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      this.active = false;

      // Chrome throws "no-speech" when nothing is heard — not a real error
      if (event.error === 'no-speech') {
        this.callbacks.onEnd?.();
        return;
      }

      // "aborted" is intentional — not an error
      if (event.error === 'aborted') {
        return;
      }

      // "not-allowed" / "service-not-allowed" — permission denied
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.callbacks.onError?.(event.error);
        return;
      }

      // "audio-capture" — no mic available
      if (event.error === 'audio-capture') {
        this.callbacks.onError?.(event.error);
        return;
      }

      // "network" — transient, can retry
      if (event.error === 'network') {
        this.callbacks.onError?.(event.error);
        return;
      }

      // For other errors, notify
      this.callbacks.onError?.(event.error);
    };

    this.recognition.onend = () => {
      this.active = false;
      this.callbacks.onEnd?.();
    };

    try {
      this.recognition.start();
    } catch {
      // Chrome throws "recognition has already started" if the previous
      // instance hasn't fully cleaned up. Retry with a delay.
      if (this.startRetries < this.MAX_RETRIES) {
        this.startRetries++;
        // Longer delays: 250ms, 500ms, 750ms
        const delay = this.startRetries * 250;
        this.retryTimeout = setTimeout(() => {
          this.doStart(Ctor);
        }, delay);
      } else {
        this.startRetries = 0;
        this.callbacks.onError?.('start-failed');
      }
    }
  }

  stop(): void {
    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout);
      this.retryTimeout = null;
    }
    this.startRetries = 0;
    if (this.recognition && this.active) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
    }
  }

  abort(): void {
    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout);
      this.retryTimeout = null;
    }
    this.startRetries = 0;
    if (this.recognition && this.active) {
      try {
        this.recognition.abort();
      } catch {
        // ignore
      }
      this.active = false;
    }
  }
}
