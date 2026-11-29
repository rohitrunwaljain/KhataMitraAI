'use client';

import { useState, useRef, useEffect } from 'react';
import { getLocalLanguageStatus, supportsRecognitionPhrases, VoiceRecognizer } from '@/lib/voice/speechRecognition';
import { VoiceSpeaker } from '@/lib/voice/speechSynthesis';
import {
  ConversationMachine,
  type ConversationConfig,
  type ConversationState,
  type PendingTransaction,
  type DebugInfo,
} from '@/lib/voice/conversation';
import { INDIAN_AMOUNT_HINTS } from '@/lib/voice/amountHints';
import type { AppSettings } from '@/lib/types';

const RESPONSE_WINDOW = 12000;
const START_TIMEOUT = 30000;
const FINAL_RESULT_WINDOW = 8000;
const CAPTURE_WATCHDOG = 45000;
const MAX_RESTARTS = 4;

export interface VoiceState {
  state: ConversationState;
  transcript: string;
  responseText: string;
  pendingTransaction: PendingTransaction | null;
  supported: boolean;
  ttsSupported: boolean;
  error: string | null;
  debug: DebugInfo | null;
  micActive: boolean;
  activating: boolean;
  timedOut: boolean;
  nameOptions: readonly string[];
}

export interface VoiceActions {
  toggleMic: () => void;
  manualConfirm: () => void;
  manualCancel: () => void;
  manualCorrectName: (name: string) => boolean;
  dismissError: () => void;
  manualCorrectAmount: (amount: number) => void;
  submitText: (text: string) => void;
  reset: () => void;
}

const initialState: VoiceState = {
  state: 'idle', transcript: '', responseText: '', pendingTransaction: null,
  supported: false, ttsSupported: false, error: null, debug: null,
  micActive: false, activating: false, timedOut: false, nameOptions: [],
};

export function useVoice(
  settings: AppSettings,
  onSave: ConversationConfig['onSave'],
  onQuery: ConversationConfig['onQuery'],
  knownNames?: readonly string[],
): { state: VoiceState; actions: VoiceActions } {
  const [state, setState] = useState(initialState);
  const latest = useRef({ settings, onSave, onQuery, knownNames });
  useEffect(() => {
    latest.current = { settings, onSave, onQuery, knownNames };
  }, [settings, onSave, onQuery, knownNames]);

  const hintLocale = useRef<string | null>(null);
  useEffect(() => {
    hintLocale.current = null;
    if (!settings.amountSpeechHints || !supportsRecognitionPhrases()) return;
    const locale = { hi: 'hi-IN', en: 'en-IN', mr: 'mr-IN' }[settings.language];
    let current = true;
    void getLocalLanguageStatus(locale).then((status) => {
      if (current && status === 'available') hintLocale.current = locale;
    });
    return () => { current = false; };
  }, [settings.amountSpeechHints, settings.language]);

  const actionsRef = useRef<VoiceActions>({
    toggleMic() {}, manualConfirm() {}, manualCancel() {},
    manualCorrectName() { return false; }, dismissError() {}, manualCorrectAmount() {}, submitText() {}, reset() {},
  });

  useEffect(() => {
    const recognizer = new VoiceRecognizer();
    const speaker = new VoiceSpeaker();
    let mounted = true;
    let turn = 0;
    let windowOpen = false;
    let handsFree = false;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const language = () => ({
      hi: 'hi-IN', mr: 'mr-IN', en: 'en-IN',
    })[latest.current.settings.language];
    const log = (event: string, error?: string) => machine.log(event, error);

    function stopInput() {
      turn++;
      windowOpen = false;
      clearTimeout(deadline);
      clearTimeout(retry);
      recognizer.abort();
      if (mounted) setState((prev) => ({ ...prev, micActive: false, activating: false }));
    }

    function listen(afterSpeech = false) {
      stopInput();
      const session = turn;
      const recognitionLanguage = language();
      const nameTurn = machine.getState() === 'awaiting_name';
      const amountTurn = machine.isAwaitingAmount();
      const useHints = hintLocale.current === recognitionLanguage && (amountTurn || machine.getState() === 'idle');
      machine.beginListeningTurn(session, recognitionLanguage);
      let restarts = 0;
      let ready = false;
      let phase: 'waiting' | 'speaking' | 'finalizing' = 'waiting';
      windowOpen = true;
      setState((prev) => ({ ...prev, activating: true, timedOut: false, error: null, transcript: '' }));
      const current = () => mounted && session === turn;
      const finish = (reason: string) => {
        if (!current()) return;
        stopInput();
        const timedOut = ['response-timeout', 'final-result-timeout', 'capture-watchdog', 'name-no-final', 'amount-no-final'].includes(reason);
        machine.updateDebug({ outcome: reason === 'name-no-final' ? 'Browser ended without a final name' : reason });
        log(reason, timedOut ? undefined : reason);
        if (timedOut && (machine.nameCaptureFailed() || machine.amountCaptureFailed())) return;
        handsFree = false;
        const error = reason === 'not-allowed' || reason === 'service-not-allowed'
          ? 'mic-denied' : timedOut ? null : reason;
        setState((prev) => ({ ...prev, error, timedOut }));
      };
      if (!afterSpeech && typeof navigator !== 'undefined' && navigator.permissions?.query) {
        navigator.permissions.query({ name: 'microphone' as PermissionName }).then(
          (permission) => { if (current()) log('microphone-permission: ' + permission.state); },
          () => { if (current()) log('microphone-permission: unavailable'); },
        );
      }
      const schedule = (reason: string, duration: number) => {
        clearTimeout(deadline);
        deadline = setTimeout(() => finish(reason), duration);
      };
      schedule('start-timeout', START_TIMEOUT);

      const speechStarted = () => {
        if (phase === 'speaking') return;
        phase = 'speaking';
        schedule('capture-watchdog', CAPTURE_WATCHDOG);
      };

      const speechEnded = () => {
        if (phase !== 'speaking') return;
        phase = 'finalizing';
        schedule('final-result-timeout', FINAL_RESULT_WINDOW);
      };

      const handleFinal = (text: string, alternatives?: string[]) => {
        if (!current() || !ready) return;
        stopInput();
        machine.updateDebug({ rawTranscript: text, alternatives, outcome: 'Final transcript received' });
        log('final-result');
        setState((prev) => ({ ...prev, transcript: text }));
        if (!machine.handleTranscript(text, alternatives) && handsFree) listen(true);
      };

      const start = () => {
        if (!current()) return;
        log('recognition-start-request');
        recognizer.setLanguage(recognitionLanguage);
        if (useHints) log('amount-hints-on-device');
        recognizer.start({
          onStart: () => {
            if (!current()) return;
            if (!ready && phase === 'waiting') schedule('response-timeout', RESPONSE_WINDOW);
            ready = true;
            log('recognition-started');
            setState((prev) => ({ ...prev, micActive: true, activating: false }));
          },
          onActivity: (event) => {
            if (!current()) return;
            log(event);
            if (event === 'speech-start') speechStarted();
            if (event === 'speech-end' || event === 'audio-end') speechEnded();
          },
          onInterim: (text) => {
            if (!current()) return;
            // Some browsers send interim text without a speech-start event.
            if (phase === 'waiting') speechStarted();
            machine.updateDebug({ interimTranscript: text });
            setState((prev) => ({ ...prev, transcript: text }));
          },
          onDiagnosticResult: (results) =>
            handleFinal(results[0]?.transcript ?? '', results.map(({ transcript }) => transcript)),
          onEnd: () => recover('recognition-ended'),
          onError: (error) => {
            if (['no-speech', 'aborted', 'start-failed'].includes(error)) recover(error);
            else finish(error);
          },
        }, useHints ? { local: true, phrases: INDIAN_AMOUNT_HINTS, fallbackToDefault: true } : undefined);
      };

      const recover = (reason: string) => {
        if (!current()) return;
        log(reason);
        if ((nameTurn || amountTurn) && phase !== 'waiting' && reason !== 'start-failed') {
          finish(nameTurn ? 'name-no-final' : 'amount-no-final');
          return;
        }
        if (restarts >= MAX_RESTARTS) {
          finish(reason === 'start-failed' ? reason : 'response-timeout');
          return;
        }
        restarts++;
        if (phase !== 'waiting') {
          phase = 'waiting';
          schedule('response-timeout', RESPONSE_WINDOW);
        }
        log(`recognition-retry ${restarts}`);
        setState((prev) => ({ ...prev, micActive: false, activating: true }));
        retry = setTimeout(start, 250);
      };

      if (afterSpeech) retry = setTimeout(start, 250);
      else start();
    }

    const machine = new ConversationMachine({
      getKnownNames: () => latest.current.knownNames ?? [],
      onSave: (tx) => latest.current.onSave(tx),
      onQuery: (query) => latest.current.onQuery(query),
      onResumeListening: () => { if (mounted && handsFree) listen(true); },
      onSpeak: (text, onEnd) => {
        stopInput();
        const options = latest.current.settings;
        speaker.speak(text, {
          onStart: () => log('synthesis-started'),
          onEnd: () => {
            if (!mounted) return;
            log('synthesis-ended');
            onEnd();
          },
          onError: (error) => { if (mounted) log('synthesis-error: ' + error); },
        }, {
          rate: options.voiceRate, pitch: options.voicePitch, volume: options.voiceVolume,
          lang: 'hi-IN', voiceId: options.voiceId,
        });
      },
    });

    const unsubscribe = machine.subscribe((event) => {
      if (event.state === 'saving' && windowOpen) stopInput();
      setState((prev) => ({
        ...prev,
        state: event.state,
        transcript: event.transcript ?? prev.transcript,
        responseText: event.responseText ?? prev.responseText,
        pendingTransaction: event.pendingTransaction === undefined ? prev.pendingTransaction : event.pendingTransaction,
        error: event.error ?? prev.error,
        timedOut: event.state === 'speaking' ? false : prev.timedOut,
        debug: event.debug ?? prev.debug,
        nameOptions: event.nameOptions ?? prev.nameOptions,
      }));
    });
    setState({ ...initialState, supported: recognizer.isSupported(), ttsSupported: speaker.isSupported() });

    actionsRef.current = {
      toggleMic() {
        if (machine.isBusy()) return;
        if (windowOpen) {
          handsFree = false;
          stopInput();
        } else {
          handsFree = true;
          listen();
        }
      },
      manualConfirm() {
        machine.manualConfirm();
      },
      manualCancel() {
        handsFree = false;
        machine.manualCancel();
      },
      manualCorrectAmount(amount) {
        machine.manualCorrectAmount(amount);
      },
      manualCorrectName(name) {
        return machine.manualCorrectName(name);
      },
      dismissError() {
        setState((prev) => ({ ...prev, error: null }));
      },
      submitText(text) {
        handsFree = false;
        stopInput();
        machine.handleTextInput(text);
      },
      reset() {
        if (machine.isBusy()) return;
        handsFree = false;
        stopInput();
        speaker.stop();
        machine.reset();
        setState((prev) => ({ ...initialState, supported: prev.supported, ttsSupported: prev.ttsSupported }));
      },
    };

    return () => {
      mounted = false;
      unsubscribe();
      stopInput();
      speaker.stop();
      machine.dispose();
    };
  }, []);

  return { state, actions: actionsRef.current };
}
