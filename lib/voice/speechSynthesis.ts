/**
 * Browser Speech Synthesis wrapper.
 * Uses the Web Speech API SpeechSynthesis for audible TTS.
 *
 * Known Chrome bug: speechSynthesis can stop firing onend after ~15 seconds
 * of continuous speech or when cancel() is called at the wrong time.
 * Workaround: resume() periodically and use a timeout fallback for onend.
 */

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export interface SynthesisCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: string) => void;
}

export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  volume?: number;
  lang?: string;
  voiceId?: string;
}

export interface VoiceInfo {
  id: string;
  name: string;
  lang: string;
  gender?: 'male' | 'female' | 'unknown';
}

export class VoiceSpeaker {
  private supported: boolean;
  private speaking = false;
  private voicesCache: SpeechSynthesisVoice[] = [];
  private onEndFallback: ReturnType<typeof setTimeout> | null = null;
  private startTimer: ReturnType<typeof setTimeout> | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;

  constructor() {
    this.supported = isSpeechSynthesisSupported();
    if (this.supported) {
      this.loadVoices();
    }
  }

  private loadVoices(): void {
    if (this.supported && 'speechSynthesis' in window) {
      this.voicesCache = window.speechSynthesis.getVoices();
    }
  }

  isSupported(): boolean {
    return this.supported;
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  /**
   * Get all available voices as VoiceInfo objects.
   */
  getAvailableVoices(): VoiceInfo[] {
    this.loadVoices();
    const voices = this.voicesCache.length > 0
      ? this.voicesCache
      : this.supported ? window.speechSynthesis.getVoices() : [];
    return voices.map((v) => ({
      id: `${v.name}|||${v.lang}`,
      name: v.name,
      lang: v.lang,
      gender: detectGender(v.name),
    }));
  }

  /**
   * Heuristic: detect voice gender from voice name.
   * Google voices on Android are typically female by default.
   * Microsoft voices often have "Male"/"Female" in the name.
   */
  static detectGenderFromName(name: string): 'male' | 'female' | 'unknown' {
    return detectGender(name);
  }

  /**
   * Select the best available Hindi voice.
   * Prefers a user-selected voice, then Google Hindi, then any hi-IN voice.
   */
  private selectHindiVoice(voices: SpeechSynthesisVoice[], preferredVoiceId?: string): SpeechSynthesisVoice | null {
    if (voices.length === 0) return null;

    // If user selected a specific voice, use it
    if (preferredVoiceId) {
      const selected = voices.find((v) => `${v.name}|||${v.lang}` === preferredVoiceId);
      if (selected) return selected;
    }

    const maleHindi = voices.find((v) => v.lang.toLowerCase().startsWith('hi')
      && detectGender(v.name) === 'male');
    if (maleHindi) return maleHindi;

    // Prefer Google Hindi voices (best on Chrome desktop + Android)
    const googleHindi = voices.find(
      (v) => v.lang === 'hi-IN' && v.name.toLowerCase().includes('google'),
    );
    if (googleHindi) return googleHindi;

    // Priority 2: Any hi-IN exact match
    const exactHindi = voices.find((v) => v.lang === 'hi-IN');
    if (exactHindi) return exactHindi;

    // Priority 3: Any voice whose lang starts with "hi"
    const prefixHindi = voices.find((v) => v.lang.startsWith('hi'));
    if (prefixHindi) return prefixHindi;

    // Priority 4: Microsoft Hindi (Windows)
    const msHindi = voices.find(
      (v) => v.lang === 'hi-IN' && v.name.toLowerCase().includes('microsoft'),
    );
    if (msHindi) return msHindi;

    return null;
  }

  /**
   * Select the best voice for the given language code.
   */
  private selectVoice(voices: SpeechSynthesisVoice[], lang: string, preferredVoiceId?: string): SpeechSynthesisVoice | null {
    if (lang.startsWith('hi')) {
      return this.selectHindiVoice(voices, preferredVoiceId);
    }

    // If user selected a specific voice, use it
    if (preferredVoiceId) {
      const selected = voices.find((v) => `${v.name}|||${v.lang}` === preferredVoiceId);
      if (selected?.lang.toLowerCase().split('-')[0] === lang.toLowerCase().split('-')[0]) return selected;
    }

    // For other languages: exact match, then prefix
    const exactMatch = voices.find((v) => v.lang === lang);
    if (exactMatch) return exactMatch;

    const prefixMatch = voices.find((v) => v.lang.startsWith(lang.split('-')[0]));
    if (prefixMatch) return prefixMatch;

    return null;
  }

  /**
   * Speak text with the given options. Calls onEnd when speech finishes.
   * This is the critical half-duplex control point: the caller must
   * stop speech recognition before calling this, and resume it after onEnd.
   */
  speak(text: string, callbacks: SynthesisCallbacks, options: SpeakOptions = {}): void {
    if (!this.supported) {
      callbacks.onStart?.();
      callbacks.onEnd?.();
      return;
    }

    this.stop();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = options.rate ?? 0.85;
    utterance.pitch = options.pitch ?? 1.0;
    utterance.volume = options.volume ?? 1.0;
    utterance.lang = options.lang ?? 'hi-IN';

    // Select the best voice
    this.loadVoices();
    const voices = this.voicesCache.length > 0
      ? this.voicesCache
      : window.speechSynthesis.getVoices();

    const selectedVoice = this.selectVoice(voices, utterance.lang, options.voiceId);
    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    this.currentUtterance = utterance;
    const finishSpeaking = (error?: string, cancelPlayback = false) => {
      if (this.currentUtterance !== utterance) return;
      if (cancelPlayback) this.stop();
      else {
        this.cleanup();
        this.speaking = false;
      }
      if (error) callbacks.onError?.(error);
      callbacks.onEnd?.();
    };

    utterance.onstart = () => {
      if (this.currentUtterance !== utterance) return;
      this.speaking = true;
      callbacks.onStart?.();
      clearTimeout(this.onEndFallback ?? undefined);
      const duration = Math.max(3000, text.length * 100 / utterance.rate);
      this.onEndFallback = setTimeout(() => finishSpeaking('synthesis-timeout', true), duration + 3000);
    };
    utterance.onend = () => finishSpeaking();
    utterance.onerror = (event) => finishSpeaking(event.error, true);
    this.onEndFallback = setTimeout(() => finishSpeaking('synthesis-start-timeout', true), 4000);

    this.startTimer = setTimeout(() => {
      if (this.currentUtterance !== utterance) return;
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        finishSpeaking('synthesis-start-failed', true);
      }
    }, 50);
  }

  private cleanup(): void {
    clearTimeout(this.startTimer ?? undefined);
    this.startTimer = null;
    if (this.onEndFallback) {
      clearTimeout(this.onEndFallback);
      this.onEndFallback = null;
    }
    this.currentUtterance = null;
  }

  /** Immediately stop any ongoing speech. */
  stop(): void {
    this.cleanup();
    if (this.supported) {
      window.speechSynthesis.cancel();
    }
    this.speaking = false;
  }
}

/**
 * Detect voice gender from the voice name using common patterns.
 * Microsoft voices often include "Male"/"Female" in the name.
 * Some Indian-language voices have gendered names.
 */
function detectGender(name: string): 'male' | 'female' | 'unknown' {
  const lower = name.toLowerCase();
  if (lower.includes('male') && !lower.includes('female')) return 'male';
  if (lower.includes('female')) return 'female';
  // Common male voice name indicators
  if (lower.includes('hemant') || lower.includes('raj') || lower.includes('ravi')) return 'male';
  // Common female voice name indicators
  if (lower.includes('swara') || lower.includes('kalpana') || lower.includes('priya')) return 'female';
  return 'unknown';
}
