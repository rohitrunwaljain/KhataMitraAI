import { parseGoalCommand } from '../parser/goal-command';
import { goalStart, type GoalPeriod } from '../goals';
import { goalVoice } from '../i18n/goals';
import { goalQuestion, healthPeriod, insightQuestion } from '../parser/khata';
import { speakHindiAmount } from '../i18n/hindiAmount';
import { amountVerificationReason, interimAmountCandidate, parseSpokenDigits, type InterimAmountCandidate } from './amountValidation';
import type { ParsedTransaction } from '../parser/parseCommand';
import type { TransactionType } from '../types';
import {
  confirmTransaction,
  correctedAmount,
  success,
  cancelled,
  unclear,
  maxRetriesReached,
  missingPartyName,
  repeatAmount,
  saveFailure,
  type ResponseTemplate,
} from '../i18n/responses';
import { hasNameChoice, normalizeNameText, stripNamePhrase } from './customerName';
import { describeAmountTokens, extractAmountDetailed, isAmountReply, normalizeAmountText, stripAmountCorrection } from '../parser/numbers';
import { buildDescription, normalize, parseCommand, type ParseResult } from '../parser/parseCommand';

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

function marathiResponse(text: string): ResponseTemplate {
  return { text, speech: text };
}

function marathiTransaction(type: PendingTransaction['type'], amount: number, partyName?: string): string {
  const labels: Record<PendingTransaction['type'], string> = {
    sale: 'विक्री', purchase: 'खरेदी', expense: 'खर्च', receipt: 'रक्कम जमा',
    supplier_payment: 'पुरवठादाराला दिले', udhaar_given: 'उधारी दिली', udhaar_repaid: 'उधारी परत मिळाली',
  };
  return `${amount} रुपये, ${labels[type]}${partyName ? ', ' + partyName : ''}.`;
}

export type ConversationState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'confirming'
  | 'awaiting_amount'
  | 'verifying_amount'
  | 'awaiting_type'
  | 'awaiting_name'
  | 'speaking'
  | 'saving'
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
  nameOptions?: readonly string[];
  error?: string;
  /** Debug info for the voice debug panel */
  debug?: DebugInfo;
}

/** Debug info surfaced to the UI for diagnostics */
export interface DebugInfo {
  rawTranscript: string;
  interimTranscript?: string;
  recognitionTurn?: number;
  recognitionLanguage?: string;
  recognitionEnvironment?: string;
  recognitionSettings?: string;
  recognitionDurationMs?: number;
  timings?: Record<string, number>;
  resultEventCount?: number;
  terminationReason?: string;
  retryReason?: string;
  startedState?: ConversationState;
  outcome?: string;
  numberWords?: string[];
  numberScales?: string[];
  transactionType?: TransactionType;
  amountChanges?: string[];
  interimAmounts?: InterimAmountCandidate[];
  recognitionConfidence?: (number | undefined)[];
  history?: readonly Omit<DebugInfo, 'history'>[];
  alternatives?: string[];
  alternativeAmounts?: (string | undefined)[];
  normalizedText?: string;
  intent?: string;
  parsedAmount?: number | null;
  detectedPartyName?: string;
  state: ConversationState;
  micActive?: boolean;
  recognitionError?: string;
  events?: string[];
}

export type ConversationListener = (event: ConversationEvent) => void;

export interface ConversationConfig {
  onSpeak: (text: string, onEnd: () => void) => void;
  onSave: (tx: PendingTransaction) => Promise<string>;
  onGoalSave?: (period: GoalPeriod, paise: number, start: string) => 'saved' | 'failed' | 'rollover';
  onQuery: (query: NonNullable<ParseResult['query']>) => Promise<{ text: string; speech: string }>;
  /**
   * Called when the machine wants to resume listening automatically
   * after speech synthesis finishes. The caller (use-voice hook) is
   * responsible for actually starting the recognizer.
   */
  onResumeListening?: () => void;
  getLanguage?: () => string;
  onInterpreted?: () => void;
  getRecentAmounts?: (type: TransactionType) => readonly number[];
  getKnownNames?: () => readonly string[];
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

function extractStandaloneName(text: string): string | undefined {
  if (hasNameChoice(text)) return undefined;
  const name = stripNamePhrase(normalizeNameText(text))
    .replace(/ (?:ko|ne|se|को|ने|से)(?: (?:udhaa?r|उधार) (?:diya|diye|दिया|दिए))?$/iu, '').trim();
  const words = name.split(/\s+/);
  if (words.length > 4 || words.some((word) => !/^\p{L}[\p{L}\p{M}'’-]*$/u.test(word))) return undefined;
  if (words.every((word) => COMMAND_WORDS.has(word.toLowerCase())
    || /^(?:हाँ|हां|नहीं|नही|सेव|कर|करो|दो|ठीक|मित्र|रुपये|रुपए|उधार|हज़ार|हजार|लाख|करोड़|पैसे|बिक्री|खर्च|हो|सेव्ह|नोंद|करा)$/u.test(word))) return undefined;
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

// Short acknowledgements and fragments from the name prompt are not names.
const NON_NAME_REPLY = /^(?:hello|nothing|no idea|i don't know|i do not know|samajh nahi aaya|pata nahi|naam|name|kis ke naam|namaste|समझ नहीं आया|पता नहीं|किसके नाम|नाम|नमस्ते)$/iu;
const NAME_CANCEL = /^(?:cancel(?: karo)?|no|nahi|nahin|कैंसल(?: करो)?|नहीं|नही)[।,.!?]*$/iu;

// These replies identify direction only while clarifying an existing Udhaar draft.
function udhaarDirectionReply(text: string): 'udhaar_given' | 'udhaar_repaid' | undefined {
  const reply = normalize(text).replace(/[।.!?]+$/u, '');
  if (/^(?:(?:naya|nayaa|nayi|नया|नई|नवीन) (?:udhaar|udhar|udhari|उधार|उधारी|khata|खाता)|(?:(?:udhaar|udhar|उधार|उधारी) )?(?:diya|diye|दिया|दिए|दिये|दिली)|given)(?: (?:hai|है|आहे))?$/u.test(reply)) return 'udhaar_given';
  if (/^(?:(?:(?:purana|पुराना) )?(?:(?:udhaar|udhar|उधार|उधारी|paise|पैसे) (?:(?:ki|की) )?)?(?:wapsi|wapasi|vapsi|वापसी|(?:wapas|wapis|vapas|वापस|वापिस|परत) (?:mila|mile|mili|मिला|मिले|मिली|मिळाली))|repaid)(?: (?:hai|है|आहे))?$/u.test(reply)) return 'udhaar_repaid';
}

function clarifiedUdhaarType(result: ParseResult) {
  const direct = udhaarDirectionReply(result.raw);
  if (direct) return direct;
  const reply = normalize(result.raw);
  const ambiguous = /(?:^| )(?:(?:ya|या|or|nahi|nahin|नहीं|नही|not)(?=$|[ .,।!?]))/u.test(reply);
  const newCredit = /(?:^| )(?:naya|nayi|नया|नई) (?:udhaa?r|udhari|उधार|उधारी|khata|खाता)(?=$|[ .,।!?])/u.test(reply);
  const repayment = /(?:^| )(?:wapsi|wapas|wapis|chukaya|वापसी|वापस|वापिस|चुकाया)(?=$|[ .,।!?])/u.test(reply);
  const type = result.transaction?.type;
  const explicitGiven = /(?:^| )(?:diya|diye|दिया|दिए|दिये|दिली|दिले|given)(?=$|[ .,।!?])/u.test(reply);
  return !ambiguous && !(newCredit && repayment) && (type === 'udhaar_repaid' || (type === 'udhaar_given' && explicitGiven))
    ? type : undefined;
}

const AMOUNT_REJECTION = /^(?:nahi|nahin|no|नहीं|नही|galat hai|गलत है|itna nahi|इतना नहीं)$/u;

const EXPLICIT_CONFIRMATION = /^(?:(?:haan|han|yes|हाँ|हां)(?:[ ,]+(?:save|सेव)(?: (?:kar do|karo|कर दो|करो))?)?|(?:save|सेव) (?:kar do|karo|it|कर दो|करो)|confirm(?: karo)?|कन्फर्म)$/iu;

export class ConversationMachine {
  private state: ConversationState = 'idle';
  private typeDraft: Pick<ParseResult, 'amount' | 'creditDirectionUnclear' | 'partyName' | 'paymentMethod'> & { voiceRaw?: string } | null = null;
  private pending: PendingTransaction | null = null;
  private listeners: Set<ConversationListener> = new Set();
  private unclearCount = 0;
  private nameAttempts = 0;
  private nameOptions: string[] = [];
  private lastSpokenText = '';
  private echoGuardUntil = 0;
  private speechSequence = 0;
  private speaking = false;
  private goalDraft: { period: GoalPeriod; paise: number; start: string } | null = null;

  private get goalCopy() {
    const lang = this.config.getLanguage?.();
    return goalVoice(lang === 'hi' || lang === 'mr' ? lang : 'en');
  }

  private sayGoal(text: string) {
    this.speak({ text, speech: text }, this.goalDraft ? 'confirming' : this.restingState(), !!this.goalDraft);
  }

  private finishGoal(confirm: boolean) {
    const goal = this.goalDraft;
    if (!goal) return;
    this.goalDraft = null;
    let result: 'saved' | 'failed' | 'rollover' | 'cancelled' = 'cancelled';
    if (confirm) {
      try {
        result = this.config.onGoalSave?.(goal.period, goal.paise, goal.start) ?? 'failed';
      } catch {
        result = 'failed';
      }
    }
    this.sayGoal(this.goalCopy[result]);
  }

  private goalTurn(text: string, alternatives: string[] = []): boolean {
    const q = normalize(text).replace(/[?.!।,]+$/u, '').trim();
    const command = parseGoalCommand(q);
    if (!command && !this.goalDraft) return false;
    if (command) {
      if (command === 'invalid' || !this.config.onGoalSave || alternatives.some(value => {
        const alternate = parseGoalCommand(value);
        return alternate && (alternate === 'invalid' || alternate.period !== command.period || alternate.paise !== command.paise);
      })) {
        this.goalDraft = null;
        this.sayGoal(this.goalCopy.invalid);
        return true;
      }
      this.goalDraft = { ...command, start: goalStart(command.period, new Date()) };
      this.sayGoal(this.goalCopy.confirm(command.period, command.paise));
      return true;
    }
    const yes = /^(?:yes|yeah|haan|han|हाँ|हां|हा|हो|होय|yes save it)$/u;
    const no = /^(?:no|cancel|nahi|nahin|नहीं|नही|नको|रद्द|रद्द करो|रद्द करा)$/u;
    if (no.test(q)) this.finishGoal(false);
    else if (yes.test(q) && !alternatives.some(value => no.test(normalize(value).replace(/[?.!।,]+$/u, '').trim()))) {
      this.finishGoal(true);
    } else {
      this.sayGoal(this.goalCopy.retry);
    }
    return true;
  }
  private disposed = false;
  private needsAmount = false;
  private verificationReason?: string;
  private digitRecovery = false;
  private recoveryFailures = 0;
  private lastDebug: DebugInfo | null = null;

  private finalReceivedAt?: number;
  private firstCurrentInterim = 0;

  constructor(private readonly config: ConversationConfig) {}

  subscribe(listener: ConversationListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getState(): ConversationState { return this.state; }
  getPending(): PendingTransaction | null { return this.pending; }
  getLastDebug(): DebugInfo | null { return this.lastDebug; }

  isBusy(): boolean {
    return this.speaking || this.state === 'saving' || this.state === 'processing';
  }

  private setState(state: ConversationState, partial?: Partial<ConversationEvent>): void {
    if (this.disposed) return;
    const previous = this.state;
    this.state = state;
    if (this.lastDebug && previous !== state) {
      this.lastDebug = { ...this.lastDebug, state, events: this.appendDebugEvent(`state ${previous} → ${state}`) };
    }
    this.emit({ state, nameOptions: this.nameOptions, debug: this.lastDebug ?? undefined, ...partial });
  }

  private emit(event: ConversationEvent): void {
    this.listeners.forEach((listener) => listener(event));
  }

  private restingState(): ConversationState {
    if (this.typeDraft) return 'awaiting_type';
    if (!this.pending) return 'idle';
    if (this.needsAmount) return 'awaiting_amount';
    if (this.verificationReason) return 'verifying_amount';
    return this.requiresName() && !this.needsAmount ? 'awaiting_name' : 'confirming';
  }

  private requiresName(): boolean {
    return !!this.pending && !this.pending.partyName
      && ['udhaar_given', 'udhaar_repaid'].includes(this.pending.type);
  }

  private isEcho(transcript: string): boolean {
    const clean = (text: string) => normalize(text).replace(/[^\p{L}\p{M}\p{N} ]/gu, '').trim();
    const spoken = clean(this.lastSpokenText);
    const heard = clean(transcript);
    if (Date.now() >= this.echoGuardUntil || heard.length <= 3) return false;
    if (` ${spoken} `.includes(` ${heard} `)) return true;
    return false;
  }

  // A question must never become a customer name, correction or confirmation.
  private reportQuestion(text: string) {
    const goalPeriod = goalQuestion(text);
    if (goalPeriod) {
      void this.handleQueryIntent({ type: 'sales_goals', goalPeriod });
      return true;
    }
    if (insightQuestion(text)) {
      void this.handleQueryIntent({ type: 'business_insights' });
      return true;
    }
    const period = healthPeriod(text);
    if (!period) return false;
    void this.handleQueryIntent({ type: 'business_health', period });
    return true;
  }

  handleTranscript(transcript: string, alternatives?: string[], raw = transcript, confidence?: (number | undefined)[]): boolean {
    if (this.isBusy() || this.disposed) return false;
    if (this.goalDraft || parseGoalCommand(transcript)) {
      if (this.isEcho(transcript)) return false;
      return this.goalTurn(transcript, alternatives);
    }
    // If recognition disagrees about goal versus ledger intent, ask for a
    // fresh goal phrase instead of putting the recognized amount in the ledger.
    if (alternatives?.some(alternate => parseGoalCommand(alternate))) {
      if (this.isEcho(transcript)) return false;
      this.sayGoal(this.goalCopy.invalid);
      return true;
    }
    if (goalQuestion(transcript) || insightQuestion(transcript) || healthPeriod(transcript)) {
      if (this.isEcho(transcript)) return false;
      return this.reportQuestion(transcript);
    }
    if (this.restingState() === 'awaiting_name' && !this.isAmountCorrection(transcript)) {
      this.captureName(transcript, alternatives, raw);
      return true;
    }
    if (this.isEcho(transcript)) {
      this.updateDebug({ outcome: 'Echo rejected' });
      this.log('echo-rejected');
      return false;
    }
    this.process(transcript, alternatives, raw, true, confidence);
    return true;
  }

  beginRecognitionAttempt(): void {
    this.firstCurrentInterim = Date.now();
  }

  recordInterimAmount(text: string): void {
    const candidate = interimAmountCandidate(text);
    const prior = this.lastDebug?.interimAmounts ?? [];
    if (candidate && prior.at(-1)?.text !== candidate.text) {
      this.updateDebug({ interimAmounts: [...prior.slice(-15), candidate] }, false);
    }
  }

  markFinalReceived(): void {
    this.finalReceivedAt = performance.now();
  }

  private interpreted(): void {
    if (this.finalReceivedAt !== undefined) {
      this.recordTiming('Final result → interpretation', Math.round(performance.now() - this.finalReceivedAt), false);
      this.finalReceivedAt = undefined;
    }
    this.config.onInterpreted?.();
  }

  private isAmountCorrection(text: string): boolean {
    const normalized = normalize(text);
    if (AMOUNT_REJECTION.test(normalized.replace(/[।.!?]+$/u, ''))) return true;
    const reply = stripAmountCorrection(normalized);
    return (reply !== normalized && isAmountReply(reply)) || parseCommand(text).intent === 'repeat_amount';
  }

  private requestNewAmount(response: ResponseTemplate, reason: string): void {
    const pending = this.pending!;
    this.needsAmount = true;
    this.verificationReason = undefined;
    this.digitRecovery = false;
    this.recoveryFailures = 0;
    this.pending = { ...pending, amount: 0 };
    this.recordAmountChange(pending.amount > 0 ? `${reason} (previous amount ₹${pending.amount})` : reason);
    this.speak(response, 'awaiting_amount', true);
  }

  private recordAmountChange(change: string): void {
    this.updateDebug({ amountChanges: [...(this.lastDebug?.amountChanges ?? []), change] });
  }

  private process(transcript: string, alternatives?: string[], raw = transcript, voice = false, confidence?: (number | undefined)[]): void {
    const previous = this.restingState();
    const parse = (text: string): ParseResult => {
      const digitAmount = this.needsAmount && this.digitRecovery ? parseSpokenDigits(text) : undefined;
      if (digitAmount !== undefined) return { intent: 'correct', correctedAmount: digitAmount, raw: text };
      const parsed = parseCommand(text);
      if (this.digitRecovery && parsed.intent === 'correct') return { intent: 'unknown', raw: text };
      return parsed;
    };
    const parsed = parse(transcript);
    const alternativesParsed = (alternatives ?? []).map(parse);
    const recordAlternatives = alternativesParsed.filter(({ intent }) => intent === 'record');
    const candidate = recordAlternatives[0]?.transaction;
    const consistent = candidate && recordAlternatives.every(({ transaction }) =>
      transaction?.type === candidate.type && transaction.partyName === candidate.partyName);
    let primary = previous === 'idle' && parsed.intent === 'unknown' && !this.pending && consistent
      ? recordAlternatives[0] : parsed;
    const conflictingType = !this.pending && !this.typeDraft && primary.transaction
      && recordAlternatives.some(({ transaction }) => transaction?.type !== primary.transaction?.type);
    if (conflictingType) {
      const transaction = primary.transaction!;
      const creditTypes = ['udhaar_given', 'udhaar_repaid'];
      primary = {
        intent: 'clarify_type',
        amount: transaction.amountAmbiguous ? undefined : transaction.amount,
        creditDirectionUnclear: creditTypes.includes(transaction.type)
          && recordAlternatives.every(({ transaction }) => !!transaction && creditTypes.includes(transaction.type)),
        raw,
      };
    }
    // A missing primary amount can be recovered from complete, same-type
    // alternatives only when every usable amount agrees. Partial primaries
    // still require a repeat so their modifiers cannot be dropped.
    if (primary.transaction?.amount === 0 && !primary.transaction.amountAmbiguous) {
      const matches = recordAlternatives.filter(({ transaction }) =>
        transaction?.type === primary.transaction!.type && !transaction?.amountAmbiguous && !!transaction?.amount);
      const amount = matches[0]?.transaction?.amount;
      if (amount && matches.every(({ transaction }) => transaction?.amount === amount)) {
        primary = { ...primary, transaction: { ...primary.transaction, amount } };
      }
    }
    if (this.isAwaitingAmount() && primary.intent === 'unknown' && !extractAmountDetailed(transcript)) {
      const completeReply = alternativesParsed.find((alt) =>
        alt.intent === 'correct' && !alt.correctionAmbiguous && !!alt.correctedAmount && isAmountReply(alt.raw));
      if (completeReply) primary = completeReply;
    }
    const primaryAmount = primary.transaction?.amount ?? primary.correctedAmount ?? primary.amount;
    const conflictingAmounts = new Set<number>();
    if (primaryAmount != null && primaryAmount > 0) conflictingAmounts.add(primaryAmount);
    let ambiguousAlternative = false;
    for (const alt of alternativesParsed) {
      const amount = alt.transaction?.amount ?? alt.correctedAmount ?? alt.amount;
      if (amount && !alt.transaction?.amountAmbiguous && !alt.correctionAmbiguous) conflictingAmounts.add(amount);
      if ((alt.transaction?.amountAmbiguous || alt.correctionAmbiguous) && primaryAmount &&
          !extractAmountDetailed(alt.raw)?.alternatives?.includes(String(primaryAmount))) ambiguousAlternative = true;
    }
    const interimConflict = voice && !!primaryAmount && (this.lastDebug?.interimAmounts ?? []).some((candidate) => {
      if (candidate.at < this.firstCurrentInterim || !candidate.complete || candidate.amount === primaryAmount) return false;
      const larger = Math.max(candidate.amount, primaryAmount);
      const smaller = Math.min(candidate.amount, primaryAmount);
      if (larger < 3 * smaller) return false;
      conflictingAmounts.add(candidate.amount);
      return true;
    });
    const amountConflict = conflictingAmounts.size > 1 || ambiguousAlternative;
    const choices = [...conflictingAmounts].sort((a, b) => a - b);
    const clarification = amountConflict && choices.length === 2 && !this.marathi
      ? {
        text: `Mitra, ₹${choices[0].toLocaleString('en-IN')} ya ₹${choices[1].toLocaleString('en-IN')}? Poora amount boliye.`,
        speech: `मित्र, ${speakHindiAmount(choices[0])} रुपये या ${speakHindiAmount(choices[1])} रुपये? पूरी रकम फिर से बोलिए।`,
      } : repeatAmount();
    const needsRepeat = !!(primary.transaction?.amountAmbiguous || primary.correctionAmbiguous || amountConflict);
    const reply = normalize(transcript).replace(/[।.!?]+$/u, '');
    const rejection = AMOUNT_REJECTION.test(reply);
    const verify = voice && primaryAmount && !needsRepeat && (primary.transaction?.type ?? this.pending?.type)
      ? amountVerificationReason(primaryAmount, raw,
        this.config.getRecentAmounts?.((primary.transaction?.type ?? this.pending!.type)) ?? [],
        confidence?.[0])
      : undefined;
    const explicitConfirm = EXPLICIT_CONFIRMATION.test(reply)
      || (this.marathi && /^(?:हो(?:[ ,]+(?:सेव्ह करा|नोंद करा))?|सेव्ह करा|नोंद करा)$/u.test(reply));
    this.interpreted();
    this.updateDebug({
      rawTranscript: raw, alternatives, normalizedText: normalizeAmountText(raw),
      ...describeAmountTokens(raw), recognitionConfidence: confidence, transactionType: primary.transaction?.type ?? this.pending?.type,
      alternativeAmounts: alternativesParsed.map((alt) => {
        if (alt.transaction?.amountAmbiguous || alt.correctionAmbiguous) return 'amount unclear';
        const amount = alt.transaction?.amount ?? alt.correctedAmount ?? alt.amount;
        return amount ? `₹${amount}` : undefined;
      }),
      intent: primary.intent, parsedAmount: primaryAmount || null,
      detectedPartyName: primary.transaction?.partyName,
    });
    if (needsRepeat) this.updateDebug({
      amountChanges: [interimConflict ? 'Interim and final amounts disagree' : amountConflict ? 'Clarification requested after conflicting recognition alternatives' : 'Clarification requested for incomplete or ambiguous amount'],
      outcome: amountConflict ? 'Alternatives disagree on amount; repeat requested' : 'Incomplete or ambiguous amount; repeat requested',
    });
    if (this.pending && rejection && previous !== 'awaiting_amount') {
      this.requestNewAmount(repeatAmount(), 'Merchant rejected the amount');
      return;
    }
    if (this.pending && rejection && previous === 'awaiting_amount') {
      this.amountCaptureFailed();
      return;
    }
    if (primary.intent === 'cancel') {
      this.updateDebug({ outcome: 'Cancellation recognized' });
      this.manualCancel();
      return;
    }
    if (this.typeDraft) {
      this.resolveType(primary, alternativesParsed, needsRepeat ? clarification : undefined, voice ? raw : undefined);
      return;
    }
    if (!this.pending && (primary.intent === 'clarify_type' ||
        (primary.intent === 'correct' && primaryAmount && isAmountReply(primary.raw)))) {
      this.typeDraft = {
        amount: needsRepeat ? undefined : primaryAmount,
        voiceRaw: voice ? raw : undefined,
        creditDirectionUnclear: primary.creditDirectionUnclear,
        partyName: primary.partyName,
        paymentMethod: primary.paymentMethod,
      };
      this.updateDebug({ outcome: 'Transaction type needs clarification' });
      this.promptType();
      return;
    }
    if (previous === 'verifying_amount' && explicitConfirm) {
      if (needsRepeat) this.requestNewAmount(clarification, 'Verification alternatives disagreed on the amount');
      else {
        this.verificationReason = undefined;
        this.recordAmountChange('Merchant verified amount; save confirmation still required');
        this.promptPending();
      }
      return;
    }
    if (explicitConfirm && previous === 'confirming' && !this.needsAmount) {
      if (needsRepeat) this.requestNewAmount(clarification, 'Confirmation alternatives disagreed on the amount');
      else this.manualConfirm();
      return;
    }
    this.setState('processing', { transcript });
    switch (primary.intent) {
      case 'repeat_amount':
        if (this.pending) this.requestNewAmount(repeatAmount(), 'Merchant requested a fresh amount');
        else this.retry(unclear());
        break;
      case 'record': {
        const transaction = primary.transaction!;
        if (this.isAwaitingAmount()) {
          if (!needsRepeat && transaction.type === this.pending!.type && transaction.amount > 0) {
            this.applyAmount(transaction.amount, voice ? 'voice' : 'typed', verify);
          } else {
            this.amountCaptureFailed();
          }
          break;
        }
        this.handleRecordIntent(needsRepeat ? { ...transaction, amount: 0, amountAmbiguous: true } : transaction, needsRepeat ? clarification : undefined, verify);
        break;
      }
      case 'correct':
        if (this.pending) {
          if (needsRepeat) {
            if (this.needsAmount) this.amountCaptureFailed(clarification);
            else this.requestNewAmount(clarification, 'Pending amount cleared until clarified');
          } else if (this.needsAmount && !this.digitRecovery && !isAmountReply(primary.raw) &&
            !isAmountReply(stripAmountCorrection(normalize(primary.raw)))) {
            this.updateDebug({ outcome: 'Expected a complete standalone amount' });
            this.amountCaptureFailed();
          } else {
            this.applyAmount(primary.correctedAmount!, voice ? (this.digitRecovery ? 'voice digits' : 'voice') : 'typed', verify);
          }
          break;
        }
        this.updateDebug({ outcome: 'Amount correction ignored because there is no draft' });
        this.retry(unclear());
        break;
      case 'query':
        void this.handleQueryIntent(primary.query!);
        break;
      default:
        this.updateDebug({ outcome: this.pending ? 'Reply did not match the pending entry' : 'No transaction detected' });
        if (!this.amountCaptureFailed()) this.retry(unclear());
    }
  }

  private promptType(isRetry = false): void {
    const text = this.typeDraft?.creditDirectionUnclear
      ? this.marathi ? 'मित्र, पैसे दिले की परत आले?' : 'मित्र, पैसे बाहर गए या वापस आए?'
      : this.marathi ? 'मित्र, कोणता व्यवहार नोंदवू?' : 'मित्र, कौन सा लेन-देन लिखूँ?';
    const response = { text, speech: text };
    if (isRetry) this.retry(response);
    else this.speak(response, 'awaiting_type', true);
  }

  private resolveType(primary: ParseResult, alternatives: ParseResult[], clarification?: ResponseTemplate, voiceRaw?: string): void {
    const draft = this.typeDraft!;
    const transaction = primary.transaction;
    const reply = normalize(primary.raw).replace(/[।.!?]+$/u, '');
    const type = draft.creditDirectionUnclear ? clarifiedUdhaarType(primary) : transaction?.type;
    const conflict = alternatives.some((alt) => {
      const alternativeType = draft.creditDirectionUnclear
        ? clarifiedUdhaarType(alt) : alt.transaction?.type;
      return alternativeType && alternativeType !== type;
    });
    if (!type || conflict) {
      this.updateDebug({ outcome: 'Transaction direction or type remains unclear; draft retained' });
      this.promptType(true);
      return;
    }
    const hasDifferentAmount = !!(draft.amount && transaction?.amount && draft.amount !== transaction.amount);
    const amountAmbiguous = !!clarification || transaction?.amountAmbiguous || hasDifferentAmount
      || alternatives.some((alt) => alt.transaction?.amountAmbiguous ||
        (!!alt.transaction?.amount && alt.transaction.amount !== (draft.amount ?? transaction?.amount)));
    const amount = amountAmbiguous ? 0 : draft.amount ?? transaction?.amount ?? 0;
    const amountSource = draft.amount ? draft.voiceRaw : voiceRaw;
    const verify = amount > 0 && amountSource
      ? amountVerificationReason(amount, amountSource, this.config.getRecentAmounts?.(type) ?? [])
      : undefined;
    this.typeDraft = null;
    this.handleRecordIntent({
      type, amount, amountAmbiguous,
      description: buildDescription(type, amount, reply),
      partyName: draft.partyName ?? transaction?.partyName,
      paymentMethod: draft.paymentMethod ?? transaction?.paymentMethod,
    }, clarification, verify);
  }

  private captureName(transcript: string, alternatives: readonly string[] = [], raw = transcript): void {
    this.updateDebug({
      rawTranscript: raw, alternatives: [...alternatives], normalizedText: normalize(transcript),
      intent: 'awaiting_name', detectedPartyName: undefined,
    });
    if (NAME_CANCEL.test(normalize(transcript)) || (this.marathi && /^(?:नाही|रद्द करा)[।.!]*$/u.test(normalize(transcript)))) {
      this.updateDebug({ outcome: 'Cancellation recognized during name collection' });
      this.interpreted();
      this.manualCancel();
      return;
    }

    const inspect = (text: string) => {
      const cleaned = normalizeNameText(text);
      if (this.isEcho(text)) return { reason: 'prompt echo' };
      if (NON_NAME_REPLY.test(cleaned)) return { reason: 'non-name reply' };
      const name = extractStandaloneName(cleaned);
      if (!name || NON_NAME_REPLY.test(name)) return { reason: 'invalid name format' };
      return { name };
    };
    const primary = inspect(transcript);
    const options = new Map<string, string>();
    for (const text of [transcript, ...alternatives]) {
      const { name } = inspect(text);
      if (name) options.set(normalize(name), name);
    }
    if (primary.name && options.size === 1) {
      this.updateDebug({ outcome: 'Name accepted; confirmation required' });
      this.interpreted();
      this.applyName(primary.name);
      return;
    }

    const detail = primary.name ? 'conflicting alternatives' : primary.reason;
    this.updateDebug({
      outcome: options.size ? `Name selection required (${detail})` : `Name rejected (${detail})`,
    });

    // The ledger can prioritize exact matches already present in the browser's
    // alternatives. A match never adds or selects a name on the user's behalf.
    if (options.size) {
      const known = new Set((this.config.getKnownNames?.() ?? []).map(normalize));
      this.nameOptions = [...options].sort(([a], [b]) => Number(known.has(b)) - Number(known.has(a)))
        .map(([, name]) => name);
    }
    this.interpreted();
    this.nameCaptureFailed();
  }

  isAwaitingAmount(): boolean {
    return this.pending !== null && this.needsAmount;
  }

  recognitionTimedOut(): void {
    if (this.isBusy() || this.disposed) return;
    this.speak(this.marathi ? marathiResponse('मित्र, आवाज समजला नाही. माईकवर टॅप करून पुन्हा बोला.') : {
      text: 'Mitra, awaaz samajh nahi aayi. Mic tap karke phir boliye.',
      speech: 'मित्र, आवाज़ समझ नहीं आई। माइक टैप करके फिर बोलिए।',
    }, this.restingState());
  }

  amountCaptureFailed(clarification?: ResponseTemplate): boolean {
    if (this.speaking || this.state === 'saving' || this.disposed || !this.isAwaitingAmount()) return false;
    this.recoveryFailures++;
    const attempts = this.recoveryFailures;
    if (attempts === 2) this.digitRecovery = true;
    const speech = attempts === 1
      ? 'मित्र, रकम दूसरे तरीके से बोलिए, जैसे पच्चीस सौ या दो हज़ार पाँच सौ।'
      : attempts === 2 ? 'मित्र, रकम के अंक एक एक करके बोलिए।'
      : 'मित्र, रकम टाइप करें या माइक दबाकर फिर बोलें।';
    const text = attempts === 1 ? 'Say the amount another way, such as 25 hundred.'
      : attempts === 2 ? 'Say each digit separately.' : 'Type the amount or tap the mic to try again.';
    this.recordAmountChange(`Recovery attempt ${attempts}: ${text}`);
    if (clarification && attempts === 1 && !this.marathi) this.speak(clarification, 'awaiting_amount', true);
    else if (this.marathi && attempts < 2) this.retry(repeatAmount());
    else this.speak({ text, speech: this.marathi
      ? attempts === 2 ? 'मित्र, रकमेचे अंक एक एक करून सांगा.' : 'मित्र, रक्कम टाइप करा.'
      : speech }, 'awaiting_amount', attempts < 3);
    return true;
  }

  nameCaptureFailed(): boolean {
    if (this.isBusy() || this.restingState() !== 'awaiting_name') return false;
    this.nameAttempts++;
    const manual = this.nameAttempts >= 2;
    const response = manual ? {
      text: this.nameOptions.length ? 'Naam type karein ya neeche se chunein.' : 'Customer ka naam type karein.',
      speech: 'मित्र, ग्राहक का नाम टाइप करें।',
    } : this.nameOptions.length ? {
      text: 'Naam chunein ya phir se boliye.',
      speech: 'मित्र, नाम चुनें या फिर से बोलिए।',
    } : missingPartyName(this.pending!.type);
    this.speak(this.marathi ? marathiResponse(manual ? 'मित्र, ग्राहकाचे नाव टाइप करा.' : 'मित्र, ग्राहकाचे नाव पुन्हा सांगा.') : response, 'awaiting_name', !manual);
    return true;
  }

  private clearNameCapture(): void {
    this.nameAttempts = 0;
    this.nameOptions = [];
  }

  private handleRecordIntent(tx: ParsedTransaction, clarification?: ResponseTemplate, verify?: string): void {
    this.clearNameCapture();
    this.unclearCount = 0;
    this.needsAmount = tx.amount === 0 || !!tx.amountAmbiguous;
    this.verificationReason = this.needsAmount ? undefined : verify;
    this.recoveryFailures = 0;
    this.digitRecovery = false;
    this.pending = {
      type: tx.type, amount: this.needsAmount ? 0 : tx.amount,
      description: tx.description, partyName: tx.partyName, paymentMethod: tx.paymentMethod,
    };
    if (!tx.amountAmbiguous) this.updateDebug({ outcome: tx.amount > 0 ? 'Amount parsed; confirmation required' : 'Amount missing' });
    this.promptPending(clarification);
  }

  private promptPending(clarification?: ResponseTemplate): void {
    const tx = this.pending!;
    if (this.verificationReason && !this.needsAmount) {
      this.recordAmountChange('Additional verification: ' + this.verificationReason);
      const text = `Mitra, ₹${tx.amount.toLocaleString('en-IN')}. Is this amount correct?`;
      const speech = this.marathi ? `मित्र, रक्कम ${tx.amount} रुपये आहे. बरोबर आहे का?`
        : `मित्र, रकम ${speakHindiAmount(tx.amount)} रुपये है। क्या यह सही है?`;
      this.speak({ text, speech }, 'verifying_amount', true);
      return;
    }
    const response = clarification ?? (this.needsAmount ? repeatAmount()
      : this.requiresName() ? missingPartyName(tx.type)
      : confirmTransaction(tx.type, tx.amount, tx.partyName));
    if (this.marathi) {
      const text = this.needsAmount ? 'मित्र, पूर्ण रक्कम पुन्हा सांगा.'
        : this.requiresName() ? 'मित्र, ग्राहकाचे नाव सांगा.'
        : marathiTransaction(tx.type, tx.amount, tx.partyName) + ' नोंद करू का?';
      this.speak({ text, speech: text }, this.restingState(), true);
    } else {
      this.speak(response, this.restingState(), true);
    }
  }

  manualConfirm(): void {
    if (this.goalDraft && !this.isBusy() && !this.disposed) { this.finishGoal(true); return; }
    const tx = this.pending;
    if (this.isBusy() || this.disposed || !tx || this.needsAmount || this.verificationReason || this.requiresName()) return;
    this.setState('saving', { pendingTransaction: tx, error: '' });
    this.recordAmountChange(`Explicitly confirmed ₹${tx.amount}`);
    this.log('save-started');
    void this.save(tx);
  }

  private async save(tx: PendingTransaction): Promise<void> {
    let id: string;
    try {
      id = await this.config.onSave(tx);
    } catch {
      if (this.disposed) return;
      this.log('save-failed');
      this.speak(this.marathi ? marathiResponse('मित्र, नोंद जतन झाली नाही.') : saveFailure(), this.restingState());
      return;
    }
    if (this.disposed) return;
    this.pending = null;
    this.log('save-committed');
    const saved = 'झाले, मित्र! ' + marathiTransaction(tx.type, tx.amount, tx.partyName) + ' नोंद झाली.';
    this.speak(this.marathi ? { text: saved, speech: saved } : success(tx.type, tx.amount, tx.partyName), 'success', false, id);
  }

  manualCancel(): void {
    if (this.state === 'saving' || this.speaking || this.disposed) return;
    if (this.goalDraft) { this.finishGoal(false); return; }
    this.typeDraft = null;
    this.pending = null;
    this.needsAmount = false;
    this.digitRecovery = false;
    this.recoveryFailures = 0;
    this.verificationReason = undefined;
    this.unclearCount = 0;
    this.clearNameCapture();
    this.log('draft-cancelled');
    this.speak(this.marathi ? marathiResponse('नोंद रद्द केली, मित्र.') : cancelled(), 'idle');
  }

  private applyAmount(amount: number, source = 'manual', verify?: string): void {
    if (!this.pending || !Number.isFinite(amount) || amount <= 0) return;
    const previous = this.pending.amount;
    this.digitRecovery = false;
    this.recoveryFailures = 0;
    this.verificationReason = verify;
    this.pending = { ...this.pending, amount };
    this.recordAmountChange(previous > 0 ? `Amount corrected from ₹${previous} to ₹${amount} (${source})` : `Amount supplied: ₹${amount} (${source})`);
    this.updateDebug({ outcome: 'Amount updated; confirmation required', transactionType: this.pending.type });
    this.needsAmount = false;
    this.unclearCount = 0;
    const response = this.requiresName() ? undefined
      : correctedAmount(this.pending.type, amount, this.pending.partyName);
    this.promptPending(response);
  }

  manualCorrectAmount(amount: number): void {
    if (!this.isBusy()) this.applyAmount(amount);
  }

  private applyName(name: string): void {
    this.clearNameCapture();
    this.pending = { ...this.pending!, partyName: name };
    this.updateDebug({ detectedPartyName: name });
    this.unclearCount = 0;
    this.promptPending();
  }

  manualCorrectName(text: string): boolean {
    if (this.isBusy() || this.disposed || !this.pending) return false;
    const name = extractStandaloneName(text);
    if (!name) return false;
    this.applyName(name);
    return true;
  }

  private async handleQueryIntent(query: NonNullable<ParseResult['query']>): Promise<void> {
    try {
      const result = await this.config.onQuery(query);
      this.speak(result, this.restingState());
    } catch {
      this.retry(unclear());
    }
  }

  private retry(response: ResponseTemplate): void {
    this.unclearCount++;
    const exhausted = this.unclearCount > 2;
    if (exhausted) this.unclearCount = 0;
    const retryResponse = this.marathi && !this.typeDraft ? marathiResponse(exhausted
      ? 'मित्र, माईकवर टॅप करून पुन्हा बोला.'
      : this.needsAmount ? 'मित्र, पूर्ण रक्कम पुन्हा सांगा.' : 'मित्र, पुन्हा बोला.')
      : exhausted ? maxRetriesReached() : response;
    this.speak(retryResponse, this.restingState(), !exhausted);
  }

  private get marathi(): boolean {
    return this.config.getLanguage?.() === 'mr';
  }

  private speak(response: ResponseTemplate, next: ConversationState, resume = false, id?: string): void {
    if (this.disposed) return;
    this.speaking = true;
    const sequence = ++this.speechSequence;
    const partial = {
      responseText: response.text, responseSpeech: response.speech, pendingTransaction: this.goalDraft ? null : this.pending,
    };
    this.setState('speaking', partial);
    this.config.onSpeak(response.speech, () => {
      if (sequence !== this.speechSequence || !this.speaking || this.disposed) return;
      this.speaking = false;
      this.lastSpokenText = response.speech;
      this.echoGuardUntil = Date.now() + 3000;
      this.setState(next, { ...partial, savedTransactionId: id });
      if (resume) this.config.onResumeListening?.();
    });
  }

  handleTextInput(text: string): void {
    if (!text.trim() || this.isBusy() || this.disposed) return;
    if (this.goalTurn(text) || this.reportQuestion(text)) return;
    if (this.restingState() === 'awaiting_name' && !this.isAmountCorrection(text)) {
      if (NAME_CANCEL.test(normalize(text))) this.manualCancel();
      else if (!this.manualCorrectName(text)) this.nameCaptureFailed();
      return;
    }
    this.process(text);
  }

  beginListeningTurn(turn: number, language: string): void {
    this.finalReceivedAt = undefined;
    const previous = this.lastDebug;
    let history = previous?.history ?? [];
    if (previous?.recognitionTurn !== undefined) {
      const { history: earlier, ...completed } = previous;
      history = [completed, ...(earlier ?? [])].slice(0, 10);
    }
    this.lastDebug = null;
    this.updateDebug({
      recognitionTurn: turn, recognitionLanguage: language, startedState: this.state, history,
    });
    this.log(`listen-turn ${turn} (${language}, ${this.state})`);
  }

  private appendDebugEvent(event: string): string[] {
    return [...(this.lastDebug?.events ?? []).slice(-29), new Date().toISOString() + ' ' + event];
  }

  recordTiming(label: string, ms: number, notify = true): void {
    this.updateDebug({ timings: { ...this.lastDebug?.timings, [label]: ms } }, notify);
  }

  updateDebug(partial: Partial<DebugInfo>, notify = true): void {
    this.lastDebug = { rawTranscript: '', ...this.lastDebug, ...partial, state: this.state };
    if (notify) this.emit({ state: this.state, debug: this.lastDebug });
  }

  log(event: string, recognitionError?: string): void {
    this.updateDebug({
      events: this.appendDebugEvent(event),
      ...(recognitionError ? { recognitionError } : {}),
    });
  }

  reset(): void {
    if (this.isBusy()) return;
    if (this.goalDraft) { this.finishGoal(false); return; }
    this.typeDraft = null;
    this.pending = null;
    this.needsAmount = false;
    this.digitRecovery = false;
    this.recoveryFailures = 0;
    this.verificationReason = undefined;
    this.unclearCount = 0;
    this.lastDebug = null;
    this.clearNameCapture();
    this.setState('idle', { pendingTransaction: null });
  }

  dispose(): void {
    this.disposed = true;
    this.listeners.clear();
  }
}

export type { ResponseTemplate };
