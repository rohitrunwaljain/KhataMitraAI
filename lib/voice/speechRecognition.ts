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
  fallbackToDefault?: boolean;
}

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
  onDiagnosticResult?: (alternatives: RecognitionAlternative[]) => void;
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

  start(callbacks: RecognitionCallbacks, options: RecognitionOptions = {}): void {
    this.abort();
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      callbacks.onError?.('unsupported');
      return;
    }

    const fail = (error: string) => {
      this.abort();
      if (options.fallbackToDefault && options.local &&
        ['phrases-not-supported', 'local-not-supported', 'language-not-supported', 'service-not-allowed', 'start-failed'].includes(error)) {
        callbacks.onActivity?.('amount-hints-fallback: ' + error);
        this.start(callbacks);
      } else {
        callbacks.onError?.(error);
      }
    };

    try {
      const recognition = new Ctor();
      this.recognition = recognition;
      recognition.lang = this.lang;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 5;
      if (options.local) {
        if (!('processLocally' in recognition)) {
          fail('local-not-supported');
          return;
        }
        recognition.processLocally = true;
      }
      if (options.phrases?.length) {
        const Phrase = getPhraseConstructor();
        if (!options.local || !Phrase || !('phrases' in recognition)) {
          fail('phrases-not-supported');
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
        const results = Array.from(event.results).filter((result) => result.length > 0);
        if (!results.length) return;
        const transcript = (changedIndex = -1, alternativeIndex = 0) => results
          .map((result, index) => result[index === changedIndex ? alternativeIndex : 0].transcript)
          .join(' ');
        const primary = transcript();
        if (results.some((result) => !result.isFinal)) {
          if (primary.trim()) callbacks.onInterim?.(primary.trim());
          return;
        }

        const alternative = (text: string, confidence?: number): RecognitionAlternative => ({
          transcript: text, confidence: Number.isFinite(confidence) ? confidence : undefined,
        });
        const hypotheses = [alternative(primary, results.length === 1 ? results[0][0].confidence : undefined)];
        // Preserve all returned alternatives for each final segment without
        // inventing cross-products of alternatives across unrelated segments.
        for (const [segment, result] of results.entries()) {
          for (let index = 1; index < result.length; index++) {
            hypotheses.push(alternative(transcript(segment, index),
              results.length === 1 ? result[index].confidence : undefined));
          }
        }
        this.abort();
        callbacks.onDiagnosticResult?.(hypotheses);
        if (primary.trim()) callbacks.onFinal?.(primary.trim(), hypotheses.map(({ transcript }) => transcript.trim()));
      };
      recognition.onerror = (event) => {
        if (current()) fail(event.error);
      };
      recognition.onend = () => {
        if (!current()) return;
        this.recognition = null;
        callbacks.onEnd?.();
      };
      recognition.start();
    } catch {
      fail('start-failed');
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
