'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { VoiceRecognizer, isSpeechRecognitionSupported } from '@/lib/voice/speechRecognition';
import { VoiceSpeaker, isSpeechSynthesisSupported } from '@/lib/voice/speechSynthesis';
import {
  ConversationMachine,
  type ConversationState,
  type ConversationEvent,
  type PendingTransaction,
  type DebugInfo,
} from '@/lib/voice/conversation';
import type { AppSettings } from '@/lib/types';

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
}

export interface VoiceActions {
  toggleMic: () => void;
  manualConfirm: () => void;
  manualCancel: () => void;
  manualCorrectAmount: (amount: number) => void;
  submitText: (text: string) => void;
  reset: () => void;
}

export function useVoice(
  settings: AppSettings,
  onSave: (tx: PendingTransaction) => Promise<string>,
  getQueryResult: (query: { type: string; partyName?: string }) => Promise<{ text: string; speech: string }>,
): { state: VoiceState; actions: VoiceActions } {
  const recognizerRef = useRef<VoiceRecognizer | null>(null);
  const speakerRef = useRef<VoiceSpeaker | null>(null);
  const machineRef = useRef<ConversationMachine | null>(null);
  const isMountedRef = useRef(true);

  const [state, setState] = useState<VoiceState>({
    state: 'idle',
    transcript: '',
    responseText: '',
    pendingTransaction: null,
    supported: false,
    ttsSupported: false,
    error: null,
    debug: null,
    micActive: false,
  });

  // Initialize on mount
  useEffect(() => {
    isMountedRef.current = true;
    const supported = isSpeechRecognitionSupported();
    const ttsSupported = isSpeechSynthesisSupported();

    const lang = settings.language === 'hi' ? 'hi-IN' : settings.language === 'mr' ? 'mr-IN' : 'en-IN';
    recognizerRef.current = new VoiceRecognizer(lang);
    speakerRef.current = new VoiceSpeaker();

    if (isMountedRef.current) {
      setState((prev) => ({ ...prev, supported, ttsSupported }));
    }

    return () => {
      isMountedRef.current = false;
      recognizerRef.current?.abort();
      speakerRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update recognizer language when settings change
  useEffect(() => {
    if (recognizerRef.current) {
      const lang = settings.language === 'hi' ? 'hi-IN' : settings.language === 'mr' ? 'mr-IN' : 'en-IN';
      recognizerRef.current.setLanguage(lang);
    }
  }, [settings.language]);

  const speak = useCallback(
    (text: string, onEnd: () => void) => {
      const speaker = speakerRef.current;
      if (!speaker) {
        onEnd();
        return;
      }
      // Stop recognition BEFORE speaking (half-duplex)
      recognizerRef.current?.stop();

      speaker.speak(
        text,
        {
          onEnd: () => {
            onEnd();
          },
          onError: () => {
            onEnd();
          },
        },
        {
          rate: settings.voiceRate,
          pitch: settings.voicePitch,
          volume: settings.voiceVolume,
          lang: settings.language === 'hi' ? 'hi-IN' : settings.language === 'mr' ? 'mr-IN' : 'en-IN',
          voiceId: settings.voiceId,
        },
      );
    },
    [settings.voiceRate, settings.voicePitch, settings.voiceVolume, settings.language, settings.voiceId],
  );

  /**
   * Start the recognizer with the standard callback set.
   * Used for both manual mic taps and auto-resume after speech.
   */
  const startRecognizer = useCallback(() => {
    const recognizer = recognizerRef.current;
    if (!recognizer || !recognizer.isSupported()) return;

    const machine = machineRef.current;
    if (!machine) return;

    // Force-reset active flag in case onend didn't fire (Chrome mobile bug)
    recognizer.forceReset();

    setState((prev) => ({
      ...prev,
      transcript: '',
      error: null,
      micActive: true,
    }));

    machine.updateDebug({ micActive: true, recognitionError: undefined });

    recognizer.start({
      onStart: () => {
        if (isMountedRef.current) {
          setState((prev) => ({ ...prev, micActive: true }));
          machine.updateDebug({ micActive: true });
        }
      },
      onInterim: (text) => {
        if (isMountedRef.current) {
          setState((prev) => ({ ...prev, transcript: text }));
        }
      },
      onFinal: (text, alternatives) => {
        if (isMountedRef.current) {
          setState((prev) => ({
            ...prev,
            transcript: text,
            micActive: false,
          }));
          machine.handleTranscript(text, alternatives);
        }
      },
      onError: (error) => {
        if (!isMountedRef.current) return;
        machine.updateDebug({ micActive: false, recognitionError: error });
        if (error === 'not-allowed' || error === 'service-not-allowed') {
          setState((prev) => ({
            ...prev,
            error: 'mic-denied',
            state: 'error',
            micActive: false,
          }));
        } else if (error === 'no-speech') {
          // No speech detected — go back to idle but keep pending transaction
          // so the mic button can be tapped again.
          setState((prev) => ({
            ...prev,
            micActive: false,
            state: machine.getPending() ? (machine.getState() === 'awaiting_name' ? 'awaiting_name' : 'confirming') : 'idle',
          }));
        } else if (error === 'aborted') {
          // Intentional abort — ignore
        } else if (error === 'start-failed') {
          // Chrome race condition — mic button stays tappable
          setState((prev) => ({
            ...prev,
            error: null,
            micActive: false,
            state: machine.getPending() ? (machine.getState() === 'awaiting_name' ? 'awaiting_name' : 'confirming') : 'idle',
          }));
        } else {
          setState((prev) => ({
            ...prev,
            error,
            state: 'error',
            micActive: false,
          }));
        }
      },
      onEnd: () => {
        // Recognition ended naturally. Update mic status.
        const currentState = machine.getState();
        if (isMountedRef.current) {
          setState((prev) => ({ ...prev, micActive: false }));
          machine.updateDebug({ micActive: false });
        }
        if (currentState === 'listening') {
          setState((prev) => ({
            ...prev,
            state: machine.getPending() ? (machine.getState() === 'awaiting_name' ? 'awaiting_name' : 'confirming') : 'idle',
          }));
        }
      },
    });
  }, []);

  /**
   * Auto-resume listening after speech synthesis finishes.
   * Called by the conversation machine via onResumeListening.
   * Uses 600ms delay to ensure TTS has fully stopped and avoid
   * picking up TTS echo.
   */
  const onResumeListening = useCallback(() => {
    setTimeout(() => {
      if (isMountedRef.current) {
        startRecognizer();
      }
    }, 600);
  }, [startRecognizer]);

  // Initialize conversation machine
  useEffect(() => {
    if (!machineRef.current) {
      machineRef.current = new ConversationMachine({
        onSpeak: speak,
        onSave,
        onQuery: getQueryResult,
        onResumeListening,
      });

      const unsub = machineRef.current.subscribe((event: ConversationEvent) => {
        if (isMountedRef.current) {
          setState((prev) => ({
            ...prev,
            state: event.state,
            transcript: event.transcript ?? prev.transcript,
            responseText: event.responseText ?? prev.responseText,
            pendingTransaction:
              event.pendingTransaction !== undefined ? event.pendingTransaction : prev.pendingTransaction,
            error: event.error ?? null,
            debug: event.debug ?? prev.debug,
          }));
        }
      });
      return () => unsub();
    }
    // Update machine callbacks if dependencies change
    if (machineRef.current) {
      (machineRef.current as unknown as {
        config: { onSpeak: typeof speak; onSave: typeof onSave; onQuery: typeof getQueryResult; onResumeListening: typeof onResumeListening };
      }).config = {
        onSpeak: speak,
        onSave,
        onQuery: getQueryResult,
        onResumeListening,
      };
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speak, onSave, getQueryResult, onResumeListening]);

  const startListening = useCallback(() => {
    const recognizer = recognizerRef.current;
    const machine = machineRef.current;
    if (!recognizer || !machine) return;

    if (!recognizer.isSupported()) {
      setState((prev) => ({
        ...prev,
        error: 'unsupported',
        state: 'error',
      }));
      return;
    }

    machine.startListening();
    startRecognizer();
  }, [startRecognizer]);

  const stopListening = useCallback(() => {
    recognizerRef.current?.stop();
    setState((prev) => ({ ...prev, micActive: false }));
  }, []);

  const toggleMic = useCallback(() => {
    const currentState = machineRef.current?.getState();
    if (currentState === 'listening') {
      stopListening();
    } else {
      // From idle, error, success, confirming, awaiting_name, processing — start listening
      startListening();
    }
  }, [startListening, stopListening]);

  const manualConfirm = useCallback(() => {
    machineRef.current?.manualConfirm();
  }, []);

  const manualCancel = useCallback(() => {
    machineRef.current?.manualCancel();
  }, []);

  const manualCorrectAmount = useCallback((amount: number) => {
    machineRef.current?.manualCorrectAmount(amount);
  }, []);

  const submitText = useCallback((text: string) => {
    machineRef.current?.handleTextInput(text);
  }, []);

  const reset = useCallback(() => {
    machineRef.current?.reset();
    setState((prev) => ({
      ...prev,
      state: 'idle',
      transcript: '',
      responseText: '',
      pendingTransaction: null,
      error: null,
      debug: null,
      micActive: false,
    }));
  }, []);

  return {
    state,
    actions: {
      toggleMic,
      manualConfirm,
      manualCancel,
      manualCorrectAmount,
      submitText,
      reset,
    },
  };
}
