'use client';

import { useState, useRef, useEffect } from 'react';
import { VoiceRecognizer } from '@/lib/voice/speechRecognition';
import { VoiceSpeaker } from '@/lib/voice/speechSynthesis';
import {
  ConversationMachine,
  type ConversationConfig,
  type ConversationState,
  type PendingTransaction,
  type DebugInfo,
} from '@/lib/voice/conversation';
import type { AppSettings } from '@/lib/types';

const RESPONSE_WINDOW = 12000;
const START_TIMEOUT = 30000;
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
      machine.updateDebug({ recognitionError: undefined });
      let restarts = 0;
      let ready = false;
      windowOpen = true;
      setState((prev) => ({ ...prev, activating: true, timedOut: false, error: null, transcript: '' }));
      const current = () => mounted && session === turn;
      const finish = (reason: string) => {
        if (!current()) return;
        stopInput();
        if (reason === 'response-timeout') {
          log(reason);
          if (machine.nameCaptureFailed()) return;
        }
        handsFree = false;
        const error = reason === 'not-allowed' || reason === 'service-not-allowed'
          ? 'mic-denied' : reason === 'response-timeout' ? null : reason;
        if (reason !== 'response-timeout') log(reason, error ?? undefined);
        setState((prev) => ({ ...prev, error, timedOut: reason === 'response-timeout' }));
      };
      if (!afterSpeech && typeof navigator !== 'undefined' && navigator.permissions?.query) {
        navigator.permissions.query({ name: 'microphone' as PermissionName }).then(
          (permission) => { if (mounted) log('microphone-permission: ' + permission.state); },
          () => { if (mounted) log('microphone-permission: unavailable'); },
        );
      }
      deadline = setTimeout(() => finish(afterSpeech ? 'response-timeout' : 'start-timeout'),
        afterSpeech ? RESPONSE_WINDOW : START_TIMEOUT);

      const start = () => {
        if (!current()) return;
        log('recognition-start-request');
        recognizer.setLanguage(language());
        recognizer.start({
          onStart: () => {
            if (!current()) return;
            if (!ready && !afterSpeech) {
              clearTimeout(deadline);
              deadline = setTimeout(() => finish('response-timeout'), RESPONSE_WINDOW);
            }
            ready = true;
            log('recognition-started');
            setState((prev) => ({ ...prev, micActive: true, activating: false }));
          },
          onActivity: log,
          onInterim: (text) => {
            if (current()) setState((prev) => ({ ...prev, transcript: text }));
          },
          onFinal: (text, alternatives) => {
            if (!current() || !ready) return;
            stopInput();
            setState((prev) => ({ ...prev, transcript: text }));
            if (!machine.handleTranscript(text, alternatives) && handsFree) listen(true);
          },
          onEnd: () => recover('recognition-ended'),
          onError: (error) => {
            if (['no-speech', 'aborted', 'start-failed'].includes(error)) recover(error);
            else finish(error);
          },
        });
      };

      const recover = (reason: string) => {
        if (!current()) return;
        log(reason);
        if (restarts >= MAX_RESTARTS) {
          finish(reason === 'start-failed' ? reason : 'response-timeout');
          return;
        }
        restarts++;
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
