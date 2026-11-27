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
  private keepAliveInterval: ReturnType<typeof setInterval> | null = null;
  private onEndFallback: ReturnType<typeof setTimeout> | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;

  constructor() {
    this.supported = isSpeechSynthesisSupported();
    if (this.supported) {
      this.loadVoices();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = () => this.loadVoices();
      }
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

    // Priority 1: Google Hindi voices (best on Chrome desktop + Android)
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
      if (selected) return selected;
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

    // Cancel any ongoing speech and clean up
    this.cleanup();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = options.rate ?? 0.85;
    utterance.pitch = options.pitch ?? 1.0;
    utterance.volume = options.volume ?? 1.0;
    utterance.lang = options.lang ?? 'hi-IN';

    // Select the best voice
    const voices = this.voicesCache.length > 0
      ? this.voicesCache
      : window.speechSynthesis.getVoices();

    const selectedVoice = this.selectVoice(voices, utterance.lang, options.voiceId);
    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    let ended = false;

    const finishSpeaking = () => {
      if (ended) return;
      ended = true;
      this.speaking = false;
      this.cleanup();
      callbacks.onEnd?.();
    };

    utterance.onstart = () => {
      this.speaking = true;
      callbacks.onStart?.();

      // Chrome bug workaround: pause/resume cycle keeps the engine alive
      this.keepAliveInterval = setInterval(() => {
        if (this.speaking && 'speechSynthesis' in window) {
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        }
      }, 10000);

      // Fallback timeout: if onend never fires, force-end
      const estimatedDuration = Math.max(3000, text.length * 80);
      this.onEndFallback = setTimeout(() => {
        if (this.speaking) {
          finishSpeaking();
        }
      }, estimatedDuration + 5000);
    };

    utterance.onend = () => {
      finishSpeaking();
    };

    utterance.onerror = (event) => {
      finishSpeaking();
      callbacks.onError?.(event.error);
    };

    this.currentUtterance = utterance;

    // Small delay before speaking to ensure previous recognition fully stopped
    setTimeout(() => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.speak(utterance);
      }
    }, 50);
  }

  private cleanup(): void {
    if (this.keepAliveInterval) {
      clearInterval(this.keepAliveInterval);
      this.keepAliveInterval = null;
    }
    if (this.onEndFallback) {
      clearTimeout(this.onEndFallback);
      this.onEndFallback = null;
    }
    this.currentUtterance = null;
  }

  /** Immediately stop any ongoing speech. */
  stop(): void {
    if (this.supported) {
      window.speechSynthesis.cancel();
    }
    this.cleanup();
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
