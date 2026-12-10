'use client';

import { useState, useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import {
  Mic, MicOff, Check, X, AlertCircle, Loader2, Volume2, Pencil,
  Bug, ChevronDown, ChevronUp, Send, User, HelpCircle, RotateCcw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { TRANSACTION_TYPE_LABELS } from '@/lib/types';
import type { VoiceState, VoiceActions, LiveTranscript } from '@/hooks/use-voice';
import type { PendingTransaction, DebugInfo } from '@/lib/voice/conversation';

interface VoiceAssistantProps {
  state: VoiceState;
  actions: VoiceActions;
  liveTranscript: LiveTranscript;
}

const STATE_LABELS: Record<string, string> = {
  idle: 'Tap to speak',
  listening: 'Boliye, Mitra!',
  processing: 'Understanding your hisaab...',
  confirming: 'Tap mic to reply',
  awaiting_amount: 'Say or enter the amount',
  verifying_amount: 'Verify the amount by voice',
  awaiting_type: 'Clarify transaction type',
  awaiting_name: 'Naam boliye',
  speaking: 'Mitra is speaking...',
  saving: 'Saving…',
  success: 'Saved!',
  error: 'Error',
};

/* ─── Real-time audio waveform ─────────────────────────────── */

/** Static CSS-animated waveform for AI speaking state */
function SpeakingWaveform() {
  const bars = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
  return (
    <div className="flex items-center justify-center gap-[3px] h-14 text-teal">
      {bars.map((i) => (
        <div
          key={i}
          className="w-1.5 rounded-full bg-current animate-wave-pulse"
          style={{ animationDelay: `${i * 50}ms` }}
        />
      ))}
    </div>
  );
}

/** Minimal resting indicator for when audio analysis is unavailable */
function SimpleListeningIndicator() {
  const bars = [0, 1, 2, 3, 4, 5, 6];
  return (
    <div className="flex items-center justify-center gap-1 h-14 text-primary">
      {bars.map((i) => (
        <div
          key={i}
          className="w-1.5 rounded-full bg-current animate-wave-pulse"
          style={{ animationDelay: `${i * 80}ms` }}
        />
      ))}
    </div>
  );
}

/* ─── Debug panel ──────────────────────────────────────────── */

function getTxLabel(type: string): string {
  return TRANSACTION_TYPE_LABELS[type as keyof typeof TRANSACTION_TYPE_LABELS]?.hi ?? type;
}

function DebugRow({ label, value }: { label: string; value: string | undefined | null }) {
  return (
    <div className="flex gap-2 text-xs py-0.5">
      <span className="text-muted-foreground shrink-0 w-28">{label}:</span>
      <span className={cn('font-mono break-all', value ? 'text-foreground' : 'text-muted-foreground/50')}>
        {value || '—'}
      </span>
    </div>
  );
}

function RecognitionDebugRows({ debug }: { debug?: Omit<DebugInfo, 'history'> | null }) {
  return (
    <>
      <DebugRow label="Environment" value={debug?.recognitionEnvironment} />
      <DebugRow label="Language" value={debug?.recognitionLanguage} />
      <DebugRow label="Recog. settings" value={debug?.recognitionSettings} />
      <DebugRow label="Result events" value={debug?.resultEventCount?.toString()} />
      <DebugRow label="Last duration" value={debug?.recognitionDurationMs == null ? undefined : `${debug.recognitionDurationMs} ms`} />
      <DebugRow label="Termination" value={debug?.terminationReason} />
      <DebugRow label="Retry reason" value={debug?.retryReason} />
      {Object.entries(debug?.timings ?? {}).map(([label, ms]) => (
        <DebugRow key={label} label={label} value={`${ms} ms`} />
      ))}
    </>
  );
}

function AmountDebugRows({ debug }: { debug?: Omit<DebugInfo, 'history'> | null }) {
  return (
    <>
      <DebugRow label="Number words" value={debug?.numberWords?.join(' · ')} />
      <DebugRow label="Confidence" value={debug?.recognitionConfidence?.map((score) => score === undefined ? '—' : score.toFixed(2)).join(' · ')} />
      {debug?.interimAmounts?.map((candidate, index) => (
        <DebugRow key={index} label="Interim amount" value={`${new Date(candidate.at).toISOString()} · ${candidate.text} · ₹${candidate.amount}${candidate.complete ? '' : ' (partial)'}`} />
      ))}
      <DebugRow label="Number scales" value={debug?.numberScales?.join(' · ')} />
      <DebugRow label="Transaction type" value={debug?.transactionType} />
      {debug?.amountChanges?.map((change, index) => <DebugRow key={index} label="Amount decision" value={change} />)}
    </>
  );
}

function DebugPanel({ debug, micActive }: { debug: DebugInfo | null; micActive: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="w-full max-w-sm mt-2">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        <Bug className="h-3.5 w-3.5" />
        <span>Voice Debug</span>
        {open ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
      </button>

      {open && (
        <Card className="mt-2 p-3 bg-secondary/30 border-border/50 animate-fade-in">
          <DebugRow label="Listening turn" value={debug?.recognitionTurn?.toString()} />
          <RecognitionDebugRows debug={debug} />
          <DebugRow label="Interim" value={debug?.interimTranscript} />
          <DebugRow label="Raw transcript" value={debug?.rawTranscript} />
          {debug?.alternatives && debug.alternatives.length > 0 && (
            <div className="py-0.5">
              <div className="text-xs text-muted-foreground w-28 shrink-0">Alternatives:</div>
              {debug.alternatives.map((alt, i) => (
                <div key={i} className="text-xs font-mono pl-28 break-all">
                  [{i}] {alt}{debug.alternativeAmounts?.[i] && ` · ${debug.alternativeAmounts[i]}`}
                </div>
              ))}
            </div>
          )}
          <DebugRow label="Normalized" value={debug?.normalizedText} />
          <AmountDebugRows debug={debug} />
          <DebugRow label="Intent" value={debug?.intent} />
          <DebugRow label="Amount" value={debug?.parsedAmount != null ? `₹${debug.parsedAmount}` : null} />
          <DebugRow label="Party name" value={debug?.detectedPartyName} />
          <DebugRow label="Turn started in" value={debug?.startedState} />
          <DebugRow label="Outcome" value={debug?.outcome} />
          <DebugRow label="Conv state" value={debug?.state} />
          <DebugRow label="Mic active" value={micActive ? 'YES' : 'NO'} />
          <DebugRow label="Recog. error" value={debug?.recognitionError} />
          {debug?.events?.map((event, index) => <DebugRow key={index} label="Event" value={event} />)}
          {debug?.history && debug.history.length > 0 && (
            <div className="mt-3 space-y-2">
              <h3 className="text-xs font-semibold">Previous listening turns ({debug.history.length}/10)</h3>
              {debug.history.map((turn) => (
                <details key={turn.recognitionTurn} className="rounded border p-2 text-xs">
                  <summary className="cursor-pointer break-words">
                    Turn {turn.recognitionTurn} · {turn.startedState} → {turn.state} · {turn.parsedAmount != null && `₹${turn.parsedAmount} · `}{turn.outcome ?? 'No final transcript'}
                  </summary>
                  <RecognitionDebugRows debug={turn} />
                  <DebugRow label="Interim" value={turn.interimTranscript} />
                  <DebugRow label="Raw transcript" value={turn.rawTranscript} />
                  <DebugRow label="Normalized" value={turn.normalizedText} />
                  <AmountDebugRows debug={turn} />
                  <DebugRow label="Outcome" value={turn.outcome} />
                  <DebugRow label="Intent" value={turn.intent} />
                  <DebugRow label="Amount" value={turn.parsedAmount != null ? `₹${turn.parsedAmount}` : null} />
                  <DebugRow label="Party name" value={turn.detectedPartyName} />
                  <DebugRow label="Recog. error" value={turn.recognitionError} />
                  {turn.alternatives?.map((text, index) => (
                    <DebugRow key={index} label={`Alternative ${index + 1}`} value={turn.alternativeAmounts?.[index] ? `${text} · ${turn.alternativeAmounts[index]}` : text} />
                  ))}
                  {turn.events?.map((event, index) => <DebugRow key={index} label="Event" value={event} />)}
                </details>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

/* ─── Text input fallback ──────────────────────────────────── */

function TextInputFallback({
  onSubmit,
  placeholder,
  disabled,
}: {
  onSubmit: (text: string) => void;
  placeholder: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState('');

  const handleSubmit = () => {
    if (text.trim()) {
      onSubmit(text.trim());
      setText('');
    }
  };

  return (
    <div className="flex items-center gap-2 w-full max-w-sm mt-3 animate-fade-in">
      <Input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="flex-1 h-9 text-sm"
        disabled={disabled}
        onKeyDown={(e) => {
          if (e.key === 'Enter') handleSubmit();
        }}
      />
      <Button
        size="sm"
        variant="outline"
        onClick={handleSubmit}
        disabled={disabled || !text.trim()}
        className="h-9 px-3"
      >
        <Send className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

/* ─── Mic permission denied card ───────────────────────────── */

function MicPermissionCard({
  onRetry,
  onReset,
  showHelp,
  onToggleHelp,
}: {
  onRetry: () => void;
  onReset: () => void;
  showHelp: boolean;
  onToggleHelp: () => void;
}) {
  return (
    <Card className="w-full max-w-sm p-5 border-orange/30 bg-orange/5 animate-scale-in">
      <div className="flex items-center gap-2 mb-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange/10">
          <AlertCircle className="h-5 w-5 text-orange" />
        </div>
        <div>
          <p className="text-sm font-semibold text-navy">Microphone Access Needed</p>
          <p className="text-xs text-muted-foreground">Mitra needs your mic to listen</p>
        </div>
      </div>

      <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
        Embedded preview environments may restrict microphone access. If you&apos;re on a
        phone, try opening the published website directly in Chrome.
      </p>

      <div className="flex gap-2 mb-3">
        <Button size="sm" onClick={onRetry} className="flex-1">
          <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
          Try Again
        </Button>
        <Button size="sm" variant="outline" onClick={onToggleHelp}>
          <HelpCircle className="h-3.5 w-3.5 mr-1.5" />
          How to Enable
        </Button>
      </div>

      {showHelp && (
        <div className="rounded-lg bg-secondary/50 p-3 space-y-2 animate-fade-in">
          <p className="text-xs font-semibold text-navy">Chrome (Android):</p>
          <ol className="text-xs text-muted-foreground space-y-1 list-decimal list-inside">
            <li>Tap the lock icon next to the address bar</li>
            <li>Find &ldquo;Microphone&rdquo; in Permissions</li>
            <li>Set it to &ldquo;Allow&rdquo;</li>
            <li>Refresh the page</li>
          </ol>
          <p className="text-xs font-semibold text-navy mt-2">Chrome (Desktop):</p>
          <ol className="text-xs text-muted-foreground space-y-1 list-decimal list-inside">
            <li>Click the camera/mic icon in the address bar</li>
            <li>Allow microphone access</li>
            <li>Refresh the page</li>
          </ol>
          <p className="text-xs text-muted-foreground mt-2">
            You can still use manual text entry below while voice is unavailable.
          </p>
        </div>
      )}

      <Button size="sm" variant="ghost" onClick={onReset} className="w-full mt-2 text-xs">
       Dismiss
      </Button>
    </Card>
  );
}

/* ─── Pending transaction card ─────────────────────────────── */

function PendingCard({
  pending,
  onConfirm,
  onCancel,
  onEditAmount,
  onEditName,
  disabled,
  verificationRequired,
}: {
  pending: PendingTransaction;
  onConfirm: () => void;
  onCancel: () => void;
  onEditAmount: (amount: number) => void;
  onEditName: (name: string) => boolean;
  disabled?: boolean;
  verificationRequired?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameValue, setNameValue] = useState(pending.partyName ?? '');
  const [invalidName, setInvalidName] = useState(false);
  const needsName = ['udhaar_given', 'udhaar_repaid'].includes(pending.type) && !pending.partyName;

  const saveName = () => {
    if (onEditName(nameValue)) setEditingName(false);
    else setInvalidName(true);
  };
  const [editValue, setEditValue] = useState(String(pending.amount));

  useEffect(() => {
    setEditValue(String(pending.amount));
  }, [pending.amount]);

  const handleSaveEdit = () => {
    const num = Number(editValue);
    if (Number.isFinite(num) && num > 0) {
      onEditAmount(num);
      setEditing(false);
    }
  };

  if (pending.amount === 0) {
    return (
      <Card className="p-4 border-2 border-orange/30 bg-orange/5 animate-scale-in">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-orange uppercase tracking-wide">Amount Missing</span>
          <span className="text-xs text-muted-foreground">{getTxLabel(pending.type)}</span>
        </div>
        <p className="mb-2 text-sm">Say the full amount, or enter it below.</p>
        <div className="flex items-center gap-2 mb-3">
          <Input
            type="number"
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            placeholder="Enter amount"
            className="w-32 h-9 text-lg font-bold"
          />
          <Button size="sm" onClick={handleSaveEdit} className="h-9" disabled={disabled}>
            <Check className="h-4 w-4 mr-1" />
            Set
          </Button>
        </div>
        <Button
          onClick={onCancel}
          variant="outline"
          size="sm"
          className="w-full"
          disabled={disabled}
        >
          <X className="h-4 w-4 mr-1.5" />
          Cancel
        </Button>
      </Card>
    );
  }

  return (
    <Card className="p-4 border-2 border-teal/30 bg-teal/5 animate-scale-in">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-teal uppercase tracking-wide">Confirm Entry</span>
        <span className="text-xs text-muted-foreground">{getTxLabel(pending.type)}</span>
      </div>
      <div className="flex items-baseline gap-2 mb-2">
        {editing ? (
          <div className="flex items-center gap-2">
            <Input
              type="number"
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              className="w-32 h-8 text-lg font-bold"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveEdit();
              }}
            />
            <Button size="sm" onClick={handleSaveEdit} className="h-8" disabled={disabled}>
              <Check className="h-3.5 w-3.5" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)} className="h-8">
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <>
            <span className="text-2xl font-bold text-navy">
              ₹{pending.amount.toLocaleString('en-IN')}
            </span>
            <button
              onClick={() => setEditing(true)}
              className="text-muted-foreground hover:text-primary transition-colors"
              aria-label="Edit amount"
              disabled={disabled}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
      {editingName ? (
        <div className="mb-3">
          <div className="flex gap-2">
            <Input aria-label="Customer name" value={nameValue} disabled={disabled}
              onChange={(event) => { setNameValue(event.target.value); setInvalidName(false); }} />
            <Button onClick={saveName} disabled={disabled}>Set name</Button>
          </div>
          {invalidName && <p className="text-xs text-destructive">Enter a customer name.</p>}
        </div>
      ) : (pending.partyName || needsName) && (
        <p className="text-sm text-muted-foreground mb-1">
          {pending.partyName && <>Party <span className="font-medium text-foreground">{pending.partyName}</span></>}
          <Button variant="ghost" size="sm" disabled={disabled}
            onClick={() => { setNameValue(pending.partyName ?? ''); setEditingName(true); }}>
            {needsName ? 'Enter name' : 'Edit name'}
          </Button>
        </p>
      )}
      {pending.description && (
        <p className="text-xs text-muted-foreground mb-3">{pending.description}</p>
      )}
      <div className="flex gap-2">
        <Button
          onClick={onConfirm}
          className="flex-1 bg-teal hover:bg-teal/90 text-white"
          size="sm"
          disabled={disabled || verificationRequired || pending.amount <= 0 || needsName || editing || editingName}
        >
          <Check className="h-4 w-4 mr-1.5" />
          Save
        </Button>
        <Button
          onClick={() => setEditing(true)}
          variant="outline"
          size="sm"
          disabled={disabled}
        >
          <Pencil className="h-4 w-4 mr-1.5" />
          Edit
        </Button>
        <Button
          onClick={onCancel}
          variant="outline"
          size="sm"
          disabled={disabled}
          className="text-destructive border-destructive/30 hover:bg-destructive/5"
        >
          <X className="h-4 w-4 mr-1.5" />
          Cancel
        </Button>
      </div>
    </Card>
  );
}

/* ─── Main VoiceAssistant ──────────────────────────────────── */

function Transcript({ store }: { store: LiveTranscript }) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  useLayoutEffect(() => { snapshot.onCommit?.(); }, [snapshot]);
  if (!snapshot.text) return null;
  return (
    <div className="max-w-md text-center px-4">
      <p className="text-sm text-foreground/80 italic">&ldquo;{snapshot.text}&rdquo;</p>
    </div>
  );
}

export function VoiceAssistant({ state, actions, liveTranscript }: VoiceAssistantProps) {
  const isListening = state.micActive;
  const isProcessing = state.state === 'processing' || state.transcribing;
  const isSpeaking = state.state === 'speaking';
  const isConfirming = state.state === 'confirming';
  const isError = !!state.error;
  const isSaving = state.state === 'saving';
  const isSuccess = state.state === 'success';
  const isAwaitingName = state.state === 'awaiting_name';
  const isMicDenied = state.error === 'mic-denied';

  const micDisabled = (isProcessing && !state.transcribing) || isSpeaking || isSaving;
  const showPendingCard = state.pendingTransaction !== null && !isSuccess;
  const showTextInput = isConfirming || state.state === 'awaiting_type' || !!state.pendingTransaction || !state.supported || isError;

  const [showMicHelp, setShowMicHelp] = useState(false);

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Status pill */}
      <div role="status"
        className={cn(
          'flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-all',
          isListening && 'bg-primary/10 text-primary',
          isProcessing && 'bg-orange/10 text-orange',
          isConfirming && 'bg-teal/10 text-teal',
          isAwaitingName && 'bg-orange/10 text-orange',
          isSpeaking && 'bg-teal/10 text-teal',
          isSuccess && 'bg-teal/10 text-teal',
          isError && 'bg-destructive/10 text-destructive',
          state.state === 'idle' && 'bg-secondary text-muted-foreground',
        )}
      >
        {isProcessing && <Loader2 className="h-3 w-3 animate-spin" />}
        {isSpeaking && <Volume2 className="h-3 w-3" />}
        {isError && <AlertCircle className="h-3 w-3" />}
        {isListening && <Mic className="h-3 w-3" />}
        {isConfirming && <Mic className="h-3 w-3" />}
        {isAwaitingName && <User className="h-3 w-3" />}
        {state.transcribing ? 'Understanding…' : state.activating ? 'Activating microphone…' : isListening ? 'Listening…' : isError ? 'Microphone unavailable' : STATE_LABELS[state.state]}
      </div>

      {/* Waveform area */}
      {isListening && <SimpleListeningIndicator />}
      {isSpeaking && <SpeakingWaveform />}
      {isProcessing && (
        <div className="flex items-center gap-2 text-orange h-14">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm text-muted-foreground">Processing...</span>
        </div>
      )}

      {/* Microphone button */}
      <button
        onClick={actions.toggleMic}
        disabled={micDisabled}
        className={cn(
          'relative flex h-20 w-20 items-center justify-center rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30 disabled:opacity-50 disabled:cursor-not-allowed',
          isListening
            ? 'bg-primary text-white animate-mic-pulse'
            : isConfirming
              ? 'bg-teal text-white hover:bg-teal/90'
              : isAwaitingName
                ? 'bg-orange text-white hover:bg-orange/90'
                : isSuccess
                  ? 'bg-teal text-white'
                  : isError
                    ? 'bg-destructive text-white'
                    : 'gradient-navy text-white hover:scale-105 shadow-lg hover:shadow-xl',
        )}
        aria-label={isListening || state.activating || state.transcribing ? 'Stop listening' : 'Start speaking'}
      >
        {isListening ? (
          <MicOff className="h-7 w-7" />
        ) : isProcessing ? (
          <Loader2 className="h-7 w-7 animate-spin" />
        ) : isSuccess ? (
          <Check className="h-7 w-7" />
        ) : isError ? (
          <AlertCircle className="h-7 w-7" />
        ) : isAwaitingName ? (
          <User className="h-7 w-7" />
        ) : (
          <Mic className="h-7 w-7" />
        )}
      </button>

      {/* Live transcript — below mic, above response */}
      <Transcript store={liveTranscript} />

      {state.activeEngine && <p className="text-xs text-muted-foreground">
        {state.activeEngine === 'sarvam' ? 'Sarvam AI' : 'Browser Speech Recognition'}
      </p>}
      {state.recognitionNotice && <p role="status" className="text-xs text-muted-foreground">{state.recognitionNotice}</p>}

      {state.timedOut && (
        <p className="text-xs text-muted-foreground">Listening paused. Tap the mic to continue.</p>
      )}

      {/* Response text */}
      {state.responseText && !isListening && (
        <div className="max-w-md text-center px-4 animate-fade-in">
          <p className="text-sm font-medium text-foreground">
            {state.responseText}
          </p>
        </div>
      )}

      {/* Pending transaction card */}
      {showPendingCard && state.pendingTransaction && (
        <div className="w-full max-w-sm">
          <PendingCard
            pending={state.pendingTransaction}
            onConfirm={actions.manualConfirm}
            onCancel={actions.manualCancel}
            onEditAmount={actions.manualCorrectAmount}
            onEditName={actions.manualCorrectName}
            disabled={isSpeaking || isSaving || isProcessing}
            verificationRequired={state.state === 'verifying_amount'}
          />
        </div>
      )}

      {/* Mic permission denied — friendly card with help */}
      {isError && isMicDenied && (
        <MicPermissionCard
          onRetry={actions.toggleMic}
          onReset={actions.dismissError}
          showHelp={showMicHelp}
          onToggleHelp={() => setShowMicHelp(!showMicHelp)}
        />
      )}

      {/* Generic error (not mic-denied) */}
      {isError && !isMicDenied && (
        <div className="max-w-sm text-center px-4 animate-fade-in">
          <p className="text-sm text-destructive">
            {state.error === 'unsupported'
              ? 'Voice recognition requires Chrome or Edge browser. You can still use manual entry below.'
              : state.error === 'network'
                ? 'The browser speech service is unavailable. Check your connection and try again.'
                : 'Microphone or speech recognition could not start. Try again or enter the details below.'}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={actions.toggleMic}
            className="mt-3"
          >
            Try again
          </Button>
        </div>
      )}

      {isAwaitingName && state.nameOptions.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2" aria-label="Possible names from speech">
          {state.nameOptions.map((name) => (
            <Button key={name} variant="outline" size="sm" onClick={() => actions.manualCorrectName(name)}>
              {name}
            </Button>
          ))}
        </div>
      )}

      {/* Text input fallback */}
      {showTextInput && (
        <TextInputFallback
          onSubmit={actions.submitText}
          placeholder={isAwaitingName ? 'Naam type karein...' : 'Type a command or correction…'}
          disabled={isSpeaking || isProcessing || isSaving}
        />
      )}

      {/* Debug panel — collapsed by default */}
      <DebugPanel debug={state.debug} micActive={state.micActive} />

      {/* Browser support warning */}
      {!state.supported && state.state === 'idle' && (
        <div className="max-w-sm text-center px-4">
          <p className="text-xs text-muted-foreground">
            Voice input needs Chrome/Edge. Manual entry is available below.
          </p>
        </div>
      )}
    </div>
  );
}
