import type { ParsedTransaction } from '../parser/parseCommand';
import type { TransactionType } from '../types';
import {
  confirmTransaction,
  correctedAmount,
  success,
  cancelled,
  unclear,
  maxRetriesReached,
  missingAmount,
  missingPartyName,
  ambiguousAmount,
  saveFailure,
  type ResponseTemplate,
} from '../i18n/responses';
import { parseCommand } from '../parser/parseCommand';

/**
 * Conversation state machine for the voice-first workflow.
 *
 * States:
 *   idle           → waiting for user to tap mic
 *   listening      → recognition active, capturing user speech
 *   processing     → parser is interpreting the transcript
 *   confirming     → pending transaction awaiting user confirmation
 *   awaiting_name  → udhaar recording waiting for customer name
 *   speaking       → TTS is active (recognition stopped)
 *   success        → transaction saved successfully
 *   error          → an error occurred
 */

export type ConversationState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'confirming'
  | 'awaiting_name'
  | 'speaking'
  | 'success'
  | 'error';

export interface PendingTransaction {
  type: TransactionType;
  amount: number;
  description: string;
  partyName?: string;
  paymentMethod?: 'cash' | 'upi' | 'card' | 'cheque' | 'credit' | 'other';
}

export interface ConversationEvent {
  state: ConversationState;
  transcript?: string;
  responseText?: string;
  responseSpeech?: string;
  pendingTransaction?: PendingTransaction | null;
  savedTransactionId?: string;
  error?: string;
  /** Debug info for the voice debug panel */
  debug?: DebugInfo;
}

/** Debug info surfaced to the UI for diagnostics */
export interface DebugInfo {
  rawTranscript: string;
  alternatives?: string[];
  normalizedText?: string;
  intent?: string;
  parsedAmount?: number | null;
  detectedPartyName?: string;
  state: ConversationState;
  micActive?: boolean;
  recognitionError?: string;
}

export type ConversationListener = (event: ConversationEvent) => void;

export interface ConversationConfig {
  onSpeak: (text: string, onEnd: () => void) => void;
  onSave: (tx: PendingTransaction) => Promise<string>;
  onQuery: (query: { type: string; partyName?: string }) => Promise<{ text: string; speech: string }>;
  /**
   * Called when the machine wants to resume listening automatically
   * after speech synthesis finishes. The caller (use-voice hook) is
   * responsible for actually starting the recognizer.
   */
  onResumeListening?: () => void;
}

/**
 * Words that indicate the user is NOT saying a name but giving a command.
 * Used to filter out command words when capturing a standalone name.
 */
const COMMAND_WORDS = new Set([
  'haan', 'han', 'yes', 'yeah', 'yep', 'yup', 'theek', 'thik', 'ok', 'okay',
  'nahi', 'nahin', 'na', 'no', 'nope', 'cancel',
  'save', 'karo', 'kar', 'do', 'confirm',
  'batao', 'kitna', 'kitni', 'kaisa', 'kaisi', 'hisab', 'hisaab', 'total',
  'bata', 'summary',
  'udhaar', 'udhar', 'bikri', 'bech', 'becha', 'kharid', 'khareed',
  'kharcha', 'kharch', 'rasid', 'expense', 'sale', 'purchase',
  'wapas', 'chukta', 'mila', 'mile', 'received', 'payment',
  'aaj', 'kal', 'supplier', 'vendor',
]);

/**
 * Common Indian names that might be spoken as standalone words.
 * This is NOT exhaustive — any short non-command word is accepted as a name.
 */
const COMMON_NAMES = new Set([
  'ramesh', 'suresh', 'amit', 'sunita', 'rajesh', 'mahesh', 'deepak',
  'vikram', 'sandeep', 'manoj', 'pradeep', 'anjali', 'priya', 'kavita',
  'rohit', 'rahul', 'ajay', 'vijay', 'sanjay', 'ashok', 'mohan', 'sohan',
  'rahim', 'ali', 'akbar', 'sultan', 'imran', 'khan', 'yusuf',
  'narayan', 'gopal', 'krishna', 'radha', 'sitaram', 'bharat',
]);

/**
 * Try to extract a person's name from a short transcript.
 * In the awaiting_name state, we accept:
 *   - A standalone name: "Ramesh", "Suresh", "Amit"
 *   - A name with a particle: "Ramesh ko", "Ramesh ne"
 *   - A multi-word name: "Ramesh Kumar", "Sunita Devi"
 * Returns undefined if the text looks like a command, not a name.
 */
function extractStandaloneName(text: string): string | undefined {
  const normalized = text.toLowerCase().trim();

  // Filter out pure command phrases
  const words = normalized.split(/\s+/).filter(Boolean);
  if (words.length === 0) return undefined;

  // If every word is a command word, this isn't a name
  const nonCommandWords = words.filter((w) => {
    // Strip trailing punctuation
    const clean = w.replace(/[।,.?!]/g, '');
    return !COMMAND_WORDS.has(clean);
  });
  if (nonCommandWords.length === 0) return undefined;

  // If the text is 1-3 words and not all command words, treat as a name
  // Capitalize first letter of each word
  const nameWords = nonCommandWords.map((w) => {
    const clean = w.replace(/[।,.?!]/g, '');
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  });

  return nameWords.join(' ');
}

/**
 * Check if a parse result's transaction intent makes sense, or if the
 * transcript was garbled. Returns a better intent if alternatives exist.
 */
function tryParseWithAlternatives(
  transcript: string,
  alternatives?: string[],
): ReturnType<typeof parseCommand> {
  const primary = parseCommand(transcript);

  // If primary intent is meaningful (not unknown), use it
  if (primary.intent !== 'unknown') {
    return primary;
  }

  // Try alternatives to find a meaningful parse
  if (alternatives && alternatives.length > 1) {
    for (let i = 1; i < alternatives.length; i++) {
      const altResult = parseCommand(alternatives[i]);
      if (altResult.intent !== 'unknown') {
        return altResult;
      }
    }
  }

  return primary;
}

export class ConversationMachine {
  private state: ConversationState = 'idle';
  private pending: PendingTransaction | null = null;
  private listeners: Set<ConversationListener> = new Set();
  private config: ConversationConfig;
  private timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  private readonly TIMEOUT_MS = 30000;
  private unclearCount = 0;
  private readonly MAX_UNCLEAR = 2;
  private lastSpokenText = '';
  private echoGuardUntil = 0;
  private readonly ECHO_GUARD_MS = 3000;
  private isSaving = false;
  private lastDebug: DebugInfo | null = null;

  constructor(config: ConversationConfig) {
    this.config = config;
  }

  subscribe(listener: ConversationListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getState(): ConversationState {
    return this.state;
  }

  getPending(): PendingTransaction | null {
    return this.pending;
  }

  getLastDebug(): DebugInfo | null {
    return this.lastDebug;
  }

  private setState(state: ConversationState, partial?: Partial<ConversationEvent>): void {
    this.state = state;
    this.emit({ state, ...partial });
  }

  private emit(event: ConversationEvent): void {
    this.listeners.forEach((l) => l(event));
  }

  private startTimeout(): void {
    this.clearTimeout();
    this.timeoutHandle = setTimeout(() => {
      this.handleTimeout();
    }, this.TIMEOUT_MS);
  }

  private clearTimeout(): void {
    if (this.timeoutHandle) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }
  }

  /**
   * After TTS finishes, either resume listening automatically or
   * fall back to a state where the mic button is tappable.
   */
  private resumeAfterSpeech(): void {
    if (this.config.onResumeListening) {
      this.setState(this.state === 'awaiting_name' ? 'awaiting_name' : 'listening');
      this.config.onResumeListening();
      this.startTimeout();
    } else {
      this.setState(this.state === 'awaiting_name' ? 'awaiting_name' : 'confirming');
    }
  }

  /** User tapped the mic button to start listening. */
  startListening(): void {
    this.pending = null;
    this.unclearCount = 0;
    this.isSaving = false;
    this.setState('listening');
  }

  /**
   * Check if a transcript is likely an echo of the AI's own TTS output.
   * During the echo guard window, transcripts that closely match the
   * last spoken text are rejected.
   */
  private isEcho(transcript: string): boolean {
    if (Date.now() > this.echoGuardUntil) return false;
    if (!this.lastSpokenText) return false;

    const normalize = (s: string) => s.toLowerCase().replace(/[^\w\s\u0900-\u097F]/g, '').trim();
    const t = normalize(transcript);
    const s = normalize(this.lastSpokenText);

    if (!t || !s) return false;

    // Exact match
    if (t === s) return true;

    // Transcript is a substring of spoken text (partial echo)
    if (t.length > 3 && s.includes(t)) return true;

    // High overlap: check if most words in transcript appear in spoken text
    const tWords = t.split(/\s+/);
    const sWords = new Set(s.split(/\s+/));
    const matches = tWords.filter((w) => sWords.has(w)).length;
    if (tWords.length >= 2 && matches / tWords.length >= 0.8) return true;

    return false;
  }

  /** Called when the recognizer produces a final transcript. */
  handleTranscript(transcript: string, alternatives?: string[]): void {
    // Echo guard: reject transcripts that match recent TTS output
    if (this.isEcho(transcript)) {
      this.emitDebug(transcript, alternatives, 'echo-rejected');
      return;
    }

    this.clearTimeout();

    // If we're awaiting a name, handle name capture directly
    if (this.state === 'awaiting_name') {
      this.handleNameCapture(transcript, alternatives);
      return;
    }

    this.setState('processing', { transcript });
    const result = tryParseWithAlternatives(transcript, alternatives);

    // Emit debug info
    this.emitDebug(transcript, alternatives, undefined, result);

    switch (result.intent) {
      case 'record':
        this.handleRecordIntent(result.transaction!);
        break;
      case 'confirm':
        this.handleConfirmIntent();
        break;
      case 'cancel':
        this.handleCancelIntent();
        break;
      case 'correct':
        this.handleCorrectIntent(result.correctedAmount!);
        break;
      case 'query':
        this.handleQueryIntent(result.query!);
        break;
      default:
        this.handleUnknownIntent();
        break;
    }
  }

  /**
   * Handle name capture when in awaiting_name state.
   * Accepts a standalone name without requiring transaction keywords.
   */
  private handleNameCapture(transcript: string, alternatives?: string[]): void {
    const name = extractStandaloneName(transcript);

    if (name) {
      // Got a name — update the pending transaction and confirm
      this.pending = { ...this.pending!, partyName: name };
      this.unclearCount = 0;

      const resp = confirmTransaction(this.pending.type, this.pending.amount, name);
      this.setState('confirming', {
        pendingTransaction: this.pending,
        responseText: resp.text,
        responseSpeech: resp.speech,
      });
      this.speak(resp.speech, () => {
        this.resumeAfterSpeech();
      });
      return;
    }

    // Could not extract a name — try alternatives if available
    if (alternatives && alternatives.length > 1) {
      for (let i = 1; i < alternatives.length; i++) {
        const altName = extractStandaloneName(alternatives[i]);
        if (altName) {
          this.pending = { ...this.pending!, partyName: altName };
          this.unclearCount = 0;
          const resp = confirmTransaction(this.pending.type, this.pending.amount, altName);
          this.setState('confirming', {
            pendingTransaction: this.pending,
            responseText: resp.text,
            responseSpeech: resp.speech,
          });
          this.speak(resp.speech, () => {
            this.resumeAfterSpeech();
          });
          return;
        }
      }
    }

    // Name not understood — ask again
    this.unclearCount++;
    if (this.unclearCount > this.MAX_UNCLEAR) {
      this.unclearCount = 0;
      this.pending = null;
      const resp = maxRetriesReached();
      this.setState('idle', {
        responseText: resp.text,
        responseSpeech: resp.speech,
        pendingTransaction: null,
      });
      this.speak(resp.speech, () => {
        this.setState('idle');
      });
      return;
    }

    const resp = missingPartyName(this.pending?.type ?? 'udhaar_given');
    this.setState('awaiting_name', {
      pendingTransaction: this.pending,
      responseText: resp.text,
      responseSpeech: resp.speech,
    });
    this.speak(resp.speech, () => {
      this.resumeAfterSpeech();
    });
  }

  private handleRecordIntent(tx: ParsedTransaction): void {
    this.unclearCount = 0;

    if (tx.amount === 0) {
      const resp = missingAmount();
      this.pending = {
        type: tx.type,
        amount: 0,
        description: tx.description,
        partyName: tx.partyName,
        paymentMethod: tx.paymentMethod,
      };
      this.setState('confirming', {
        pendingTransaction: this.pending,
        responseText: resp.text,
        responseSpeech: resp.speech,
      });
      this.speak(resp.speech, () => {
        this.resumeAfterSpeech();
      });
      return;
    }

    // For udhaar types, require a party name
    if ((tx.type === 'udhaar_given' || tx.type === 'udhaar_repaid') && !tx.partyName) {
      const resp = missingPartyName(tx.type);
      this.pending = {
        type: tx.type,
        amount: tx.amount,
        description: tx.description,
        partyName: undefined,
        paymentMethod: tx.paymentMethod,
      };
      this.setState('awaiting_name', {
        pendingTransaction: this.pending,
        responseText: resp.text,
        responseSpeech: resp.speech,
      });
      this.speak(resp.speech, () => {
        this.resumeAfterSpeech();
      });
      return;
    }

    // If amount is ambiguous, ask for clarification before saving
    if (tx.amountAmbiguous && tx.amountAlternatives && tx.amountAlternatives.length > 0) {
      const resp = ambiguousAmount(tx.amount, tx.amountAlternatives);
      this.pending = {
        type: tx.type,
        amount: tx.amount,
        description: tx.description,
        partyName: tx.partyName,
        paymentMethod: tx.paymentMethod,
      };
      this.setState('confirming', {
        pendingTransaction: this.pending,
        responseText: resp.text,
        responseSpeech: resp.speech,
      });
      this.speak(resp.speech, () => {
        this.resumeAfterSpeech();
      });
      return;
    }

    this.pending = {
      type: tx.type,
      amount: tx.amount,
      description: tx.description,
      partyName: tx.partyName,
      paymentMethod: tx.paymentMethod,
    };

    const resp = confirmTransaction(tx.type, tx.amount, tx.partyName);
    this.setState('confirming', {
      pendingTransaction: this.pending,
      responseText: resp.text,
      responseSpeech: resp.speech,
    });
    this.speak(resp.speech, () => {
      this.resumeAfterSpeech();
    });
  }

  private handleConfirmIntent(): void {
    // Only allow confirmation when in the confirming state
    if (this.state !== 'confirming') {
      return;
    }

    if (!this.pending || this.pending.amount === 0) {
      this.handleUnknownIntent();
      return;
    }

    // Prevent double-save
    if (this.isSaving) return;
    this.isSaving = true;

    const tx = this.pending;
    this.setState('speaking', { pendingTransaction: this.pending });

    this.config
      .onSave(tx)
      .then((id) => {
        const resp = success(tx.type, tx.amount, tx.partyName);
        this.pending = null;
        this.isSaving = false;
        this.setState('success', {
          savedTransactionId: id,
          responseText: resp.text,
          responseSpeech: resp.speech,
          pendingTransaction: null,
        });
        this.speak(resp.speech, () => {
          this.setState('idle');
        });
      })
      .catch(() => {
        const resp = saveFailure();
        this.isSaving = false;
        this.setState('error', {
          responseText: resp.text,
          responseSpeech: resp.speech,
          error: 'save-failed',
        });
        this.speak(resp.speech, () => {
          this.setState('idle');
        });
      });
  }

  private handleCancelIntent(): void {
    const resp = cancelled();
    this.pending = null;
    this.unclearCount = 0;
    this.setState('idle', {
      responseText: resp.text,
      responseSpeech: resp.speech,
      pendingTransaction: null,
    });
    this.speak(resp.speech, () => {
      this.setState('idle');
    });
  }

  private handleCorrectIntent(newAmount: number): void {
    if (!this.pending) {
      this.handleUnknownIntent();
      return;
    }

    this.pending = { ...this.pending, amount: newAmount };
    const resp = correctedAmount(this.pending.type, newAmount, this.pending.partyName);
    this.setState('confirming', {
      pendingTransaction: this.pending,
      responseText: resp.text,
      responseSpeech: resp.speech,
    });
    this.speak(resp.speech, () => {
      this.resumeAfterSpeech();
    });
  }

  private async handleQueryIntent(query: { type: string; partyName?: string }): Promise<void> {
    try {
      const result = await this.config.onQuery(query);
      this.setState('speaking', {
        responseText: result.text,
        responseSpeech: result.speech,
      });
      this.speak(result.speech, () => {
        this.setState('idle');
      });
    } catch {
      this.handleUnknownIntent();
    }
  }

  private handleUnknownIntent(): void {
    this.unclearCount++;
    if (this.unclearCount > this.MAX_UNCLEAR) {
      // After max retries, return to ready/idle state
      this.unclearCount = 0;
      const resp = maxRetriesReached();
      this.pending = null;
      this.setState('idle', {
        responseText: resp.text,
        responseSpeech: resp.speech,
        pendingTransaction: null,
      });
      this.speak(resp.speech, () => {
        this.setState('idle');
      });
      return;
    }

    const resp = unclear();
    this.setState('confirming', {
      pendingTransaction: this.pending,
      responseText: resp.text,
      responseSpeech: resp.speech,
    });
    this.speak(resp.speech, () => {
      this.resumeAfterSpeech();
    });
  }

  private handleTimeout(): void {
    this.pending = null;
    this.unclearCount = 0;
    this.setState('idle', { pendingTransaction: null });
  }

  /**
   * Track the last spoken text for echo guard purposes.
   * Called by the speak() wrapper.
   */
  setLastSpokenText(text: string): void {
    this.lastSpokenText = text;
    this.echoGuardUntil = Date.now() + this.ECHO_GUARD_MS;
  }

  /** Speak text via the configured onSpeak, tracking it for echo guard. */
  private speak(text: string, onEnd: () => void): void {
    this.setLastSpokenText(text);
    this.config.onSpeak(text, onEnd);
  }

  /** User manually tapped "Save" on the confirmation card. */
  manualConfirm(): void {
    this.handleConfirmIntent();
  }

  /** User manually tapped "Cancel" on the confirmation card. */
  manualCancel(): void {
    this.handleCancelIntent();
  }

  /** User manually tapped "Edit amount" on the confirmation card. */
  manualCorrectAmount(newAmount: number): void {
    this.handleCorrectIntent(newAmount);
  }

  /**
   * User manually submitted text via the text input fallback.
   * Processes the text as if it were a speech transcript.
   */
  handleTextInput(text: string): void {
    if (!text.trim()) return;
    if (this.state === 'awaiting_name') {
      this.handleNameCapture(text);
      return;
    }
    this.handleTranscript(text);
  }

  /** Update debug info from external sources (mic status, recognition errors). */
  updateDebug(partial: Partial<DebugInfo>): void {
    this.lastDebug = { ...(this.lastDebug ?? { rawTranscript: '', state: this.state }), ...partial, state: this.state };
    this.emit({ state: this.state, debug: this.lastDebug });
  }

  private emitDebug(
    transcript: string,
    alternatives: string[] | undefined,
    note?: string,
    parseResult?: ReturnType<typeof parseCommand>,
  ): void {
    this.lastDebug = {
      rawTranscript: transcript,
      alternatives,
      normalizedText: transcript.toLowerCase().trim(),
      intent: parseResult?.intent ?? note,
      parsedAmount: parseResult?.transaction?.amount ?? null,
      detectedPartyName: parseResult?.transaction?.partyName,
      state: this.state,
    };
    this.emit({ state: this.state, debug: this.lastDebug });
  }

  /** Reset to idle state. */
  reset(): void {
    this.clearTimeout();
    this.pending = null;
    this.unclearCount = 0;
    this.isSaving = false;
    this.lastDebug = null;
    this.setState('idle', { pendingTransaction: null });
  }
}

// Re-export for consumers that need ResponseTemplate
export type { ResponseTemplate };
