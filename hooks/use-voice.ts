'use client';

import { useState, useRef, useEffect } from 'react';
import { VoiceRecognizer, type RecognitionAlternative } from '@/lib/voice/speechRecognition';
import { captureSarvamTurn, SarvamCaptureSession, sarvamStatus, supportsSarvamCapture, transcribeSarvamTurn } from '@/lib/voice/sarvamRecognition';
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
const FINAL_RESULT_WINDOW = 8000;
const CAPTURE_WATCHDOG = 45000;
const MAX_RESTARTS = 4;

function createLiveTranscript() {
  let snapshot = { text: '', onCommit: undefined as (() => void) | undefined };
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    publish(text: string, onCommit?: () => void) {
      if (text === snapshot.text) return;
      snapshot = { text, onCommit };
      listeners.forEach((listener) => listener());
    },
  };
}

export type LiveTranscript = ReturnType<typeof createLiveTranscript>;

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
  transcribing: boolean;
  recognitionNotice: string | null;
  activeEngine: 'sarvam' | 'browser' | null;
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
  micActive: false, activating: false, transcribing: false, recognitionNotice: null, activeEngine: null, timedOut: false, nameOptions: [],
};

export function useVoice(
  settings: AppSettings,
  onSave: ConversationConfig['onSave'],
  onQuery: ConversationConfig['onQuery'],
  knownNames?: readonly string[],
  getRecentAmounts?: ConversationConfig['getRecentAmounts'],
  onGoalSave?: ConversationConfig['onGoalSave'],
): { state: VoiceState; actions: VoiceActions; liveTranscript: LiveTranscript } {
  const [state, setState] = useState(initialState);
  const [liveTranscript] = useState(createLiveTranscript);
  const latest = useRef({ settings, onSave, onQuery, knownNames, getRecentAmounts, onGoalSave });
  useEffect(() => {
    latest.current = { settings, onSave, onQuery, knownNames, getRecentAmounts, onGoalSave };
  }, [settings, onSave, onQuery, knownNames, getRecentAmounts, onGoalSave]);

  const actionsRef = useRef<VoiceActions>({
    toggleMic() {}, manualConfirm() {}, manualCancel() {},
    manualCorrectName() { return false; }, dismissError() {}, manualCorrectAmount() {}, submitText() {}, reset() {},
  });

  useEffect(() => {
    const recognizer = new VoiceRecognizer();
    const speaker = new VoiceSpeaker();
    let mounted = true;
    const canCapture = supportsSarvamCapture();
    const accessCheck = new AbortController();
    let sarvamAttempt: AbortController | undefined;
    let sarvamSession: SarvamCaptureSession | undefined;
    let fallbackForConversation = false;
    let spokenFrom: number | undefined;
    let sarvamAvailable: boolean | undefined;
    const providerCheck = canCapture && latest.current.settings.speechEngine !== 'browser'
      ? sarvamStatus(accessCheck.signal).then(({ available }) => {
        sarvamAvailable = available;
        if (mounted && available) setState((previous) => ({ ...previous, supported: true }));
        return available;
      }).catch(() => { sarvamAvailable = false; return false; })
      : Promise.resolve(false);
    let turn = 0;
    let transcriptTurn = 0;
    let windowOpen = false;
    let handsFree = false;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent ?? '';
    const uaData = typeof navigator === 'undefined' ? undefined
      : (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
    const mobile = uaData?.mobile === true || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    const desktopChrome = !mobile && /\bChrome\//.test(ua) && !/\b(?:Edg|OPR)\//.test(ua);
    let synthesisEndedAt: number | undefined;
    let interpretedAt: number | undefined;
    const timing = (label: string, start?: number, notify = true) => {
      if (start !== undefined) machine.recordTiming(label, Math.round(performance.now() - start), notify);
    };
    let endAttempt: ((reason: string) => void) | undefined;
    const closeSarvamSession = () => {
      sarvamSession?.close();
      sarvamSession = undefined;
    };
    const language = () => ({
      hi: 'hi-IN', mr: 'mr-IN', en: 'en-IN',
    } as const)[latest.current.settings.language];
    const log = (event: string, error?: string) => machine.log(event, error);

    function stopInput(reason = 'Turn closed by app') {
      endAttempt?.(reason);
      endAttempt = undefined;
      turn++;
      windowOpen = false;
      clearTimeout(deadline);
      clearTimeout(retry);
      recognizer.abort();
      sarvamAttempt?.abort();
      sarvamAttempt = undefined;
      if (mounted) setState((prev) => ({ ...prev, micActive: false, activating: false, transcribing: false }));
    }

    function listen(afterSpeech = false) {
      const wantsSarvam = latest.current.settings.speechEngine !== 'browser' && canCapture && !fallbackForConversation;
      if (wantsSarvam && sarvamAvailable === undefined) {
        // Don't make an Auto session wait for a server capability request before
        // opening the microphone. Keep this conversation on the free browser
        // engine; the next user-started session will prefer Sarvam if available.
        if (latest.current.settings.speechEngine === 'auto' && recognizer.isSupported()) {
          fallbackForConversation = true;
          setState((prev) => ({ ...prev, recognitionNotice: 'Checking Sarvam availability. Browser recognition is active for this conversation.' }));
          log('sarvam-status-pending: browser recognition started immediately');
        } else {
          const requestedTurn = turn;
          windowOpen = true;
          setState((prev) => ({ ...prev, activating: true }));
          void providerCheck.then((available) => {
            if (!mounted || turn !== requestedTurn || !windowOpen) return;
            sarvamAvailable = available;
            listen(afterSpeech);
          });
          return;
        }
      }
      stopInput();
      const session = turn;
      transcriptTurn = session;
      interpretedAt = undefined;
      spokenFrom = undefined;
      const listenRequestedAt = performance.now();
      const previousSynthesisEnd = afterSpeech ? synthesisEndedAt : undefined;
      let speechStartAt: number | undefined;
      let speechEndAt: number | undefined;
      let resultAt: number | undefined;
      let sawInterim = false;
      const markReady = () => {
        if (ready) return;
        timing('Listen request → ready', listenRequestedAt);
        timing('Mitra finished → ready', previousSynthesisEnd);
      };
      liveTranscript.publish('');
      const recognitionLanguage = language();
      const preferSarvam = latest.current.settings.speechEngine !== 'browser';
      const useSarvam = preferSarvam && canCapture && !fallbackForConversation &&
        sarvamAvailable === true;
      const nameTurn = machine.getState() === 'awaiting_name';
      const amountTurn = machine.isAwaitingAmount();
      machine.beginListeningTurn(session, recognitionLanguage);
      machine.updateDebug({
        resultEventCount: 0,
        recognitionEnvironment: mobile ? 'Mobile' : desktopChrome ? 'Desktop Chrome' : 'Desktop / other browser',
        recognitionSettings: useSarvam ? 'Sarvam Saaras v4 · verbatim · completed audio' : `Browser default · continuous off · interim on · 5 alternatives${desktopChrome ? ' · native session end' : ''}`,
      });
      setState((prev) => ({ ...prev, activeEngine: useSarvam ? 'sarvam' : 'browser' }));
      let resultEventCount = 0;
      let restarts = 0;
      let ready = false;
      let phase: 'waiting' | 'speaking' | 'finalizing' = 'waiting';
      windowOpen = true;
      setState((prev) => ({ ...prev, activating: true, timedOut: false, error: null, transcript: '' }));
      const current = () => mounted && session === turn;
      const finish = (reason: string) => {
        if (!current()) return;
        stopInput(reason);
        const timedOut = ['start-timeout', 'response-timeout', 'final-result-timeout', 'capture-watchdog', 'name-no-final', 'amount-no-final', 'browser-no-final'].includes(reason);
        machine.updateDebug({ outcome: reason === 'name-no-final' ? 'Browser ended without a final name' : reason });
        log(reason, timedOut ? undefined : reason);
        if (timedOut && (machine.nameCaptureFailed() || machine.amountCaptureFailed())) return;
        handsFree = false;
        if (timedOut) machine.recognitionTimedOut();
        closeSarvamSession();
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

      const handleFinal = (text: string, alternatives?: string[], raw = text, confidence?: (number | undefined)[]) => {
        if (!current() || (!ready && !desktopChrome)) return;
        if (!desktopChrome) {
          timing('Speech end → final result', speechEndAt, false);
          machine.markFinalReceived();
        }
        stopInput(desktopChrome ? 'Browser ended with a final transcript' : 'Final transcript accepted from browser');
        machine.updateDebug({ rawTranscript: raw, alternatives, outcome: 'Final transcript received' });
        log('final-result');
        if (!desktopChrome) {
          const finalReceivedAt = resultAt;
          liveTranscript.publish(raw, () => {
            if (mounted && transcriptTurn === session) timing('Result → transcript committed', finalReceivedAt, false);
          });
        }
        interpretedAt = undefined;
        if (!machine.handleTranscript(text, alternatives, raw, confidence) && handsFree) listen(true);
      };

      const beginAttempt = () => {
        machine.beginRecognitionAttempt();
        const startedAt = Date.now();
        endAttempt = (reason) => {
          const duration = Date.now() - startedAt;
          machine.updateDebug({ recognitionDurationMs: duration, terminationReason: reason });
          log(`recognition-session-ended: ${reason} (${duration} ms)`);
        };
        log('recognition-start-request');
        recognizer.setLanguage(recognitionLanguage);
      };

      const showInterim = (text: string) => {
        if (!sawInterim) {
          timing('Speech start → first interim', speechStartAt, false);
          sawInterim = true;
        }
        machine.recordInterimAmount(text);
        machine.updateDebug({ interimTranscript: text }, false);
        const receivedAt = resultAt;
        liveTranscript.publish(text, () => {
          if (current()) timing('Result → transcript committed', receivedAt, false);
        });
      };

      const recordActivity = (event: string) => {
        if (event === 'result-event') {
          resultAt = performance.now();
          machine.updateDebug({ resultEventCount: ++resultEventCount }, false);
        } else {
          if (event === 'speech-start') speechStartAt = performance.now();
          if (event === 'speech-end') speechEndAt = performance.now();
          log(event);
        }
      };

      if (useSarvam) {
        const startSarvam = () => {
          if (!current()) return;
          beginAttempt();
          schedule('start-timeout', START_TIMEOUT);
          const attempt = new AbortController();
          sarvamAttempt = attempt;
          try {
            sarvamSession ??= new SarvamCaptureSession();
          } catch (error) {
            fallbackForConversation = true;
            log('sarvam-fallback', error instanceof Error ? error.message : 'audio-context-failed');
            if (!recognizer.isSupported()) { finish('sarvam-unavailable'); return; }
            machine.updateDebug({ outcome: 'Sarvam audio could not start; retry with browser recognition' });
            setState((prev) => ({ ...prev, recognitionNotice: 'Sarvam was unavailable. Browser recognition is on. Please repeat your reply.' }));
            listen();
            return;
          }
          void captureSarvamTurn(attempt.signal, {
            ready: () => {
              if (!current()) return;
              clearTimeout(deadline);
              markReady();
              ready = true;
              log('recognition-started');
              setState((prev) => ({ ...prev, micActive: true, activating: false }));
            },
            speechStart: () => { if (current()) log('speech-start'); },
            speechEnd: (lastVoiceAt) => {
              if (!current()) return;
              speechEndAt = lastVoiceAt;
              log('speech-end');
              setState((prev) => ({ ...prev, micActive: false, transcribing: true }));
            },
          }, sarvamSession).then(async (clip) => {
            if (!current()) return;
            if (!clip) { finish('response-timeout'); return; }
            const result = await transcribeSarvamTurn(clip, recognitionLanguage, attempt.signal);
            if (!current()) return;
            if (!result.transcript.trim()) throw new Error('sarvam-no-transcript');
            const received = performance.now();
            timing('Speech end → final result', speechEndAt, false);
            if (result.durationMs !== undefined) machine.recordTiming('Sarvam server round trip', result.durationMs, false);
            machine.markFinalReceived();
            stopInput('Sarvam returned a final transcript');
            machine.updateDebug({ rawTranscript: result.transcript, resultEventCount: 1, outcome: 'Final transcript received' });
            liveTranscript.publish(result.transcript, () => {
              if (mounted && transcriptTurn === session) timing('Result → transcript committed', received, false);
            });
            spokenFrom = speechEndAt;
            if (!machine.handleTranscript(result.transcript) && handsFree) listen(true);
          }).catch((error: unknown) => {
            if (!current()) return;
            if (error instanceof DOMException && error.name === 'NotAllowedError') { finish('not-allowed'); return; }
            closeSarvamSession();
            fallbackForConversation = true;
            log('sarvam-fallback', error instanceof Error ? error.message : 'capture-failed');
            if (!recognizer.isSupported()) { finish('sarvam-unavailable'); return; }
            machine.updateDebug({ outcome: 'Sarvam unavailable; retry with browser recognition' });
            setState((prev) => ({ ...prev, recognitionNotice: 'Sarvam was unavailable. Browser recognition is on. Please repeat your reply.' }));
            listen();
          });
        };
        startSarvam();
        return;
      }

      if (desktopChrome) {
        const startDesktop = () => {
          if (!current()) return;
          beginAttempt();
          schedule('capture-watchdog', CAPTURE_WATCHDOG);
          // Chrome owns the session endpoint. Never parse an interim or start
          // synthesis while the browser still has the microphone session open.
          let final: Parameters<typeof handleFinal> | undefined;
          let browserError: string | undefined;
          const bufferFinal = (...result: Parameters<typeof handleFinal>) => {
            if (!current() || final) return;
            final = result;
            const finalReceivedAt = resultAt;
            timing('Speech end → final result', speechEndAt, false);
            machine.markFinalReceived();
            liveTranscript.publish(result[2] ?? result[0], () => {
              if (mounted && transcriptTurn === session) timing('Result → transcript committed', finalReceivedAt, false);
            });
            machine.updateDebug({
              rawTranscript: result[2] ?? result[0], alternatives: result[1],
              outcome: 'Final transcript received; waiting for browser end',
            });
          };
          recognizer.start({
            onStart: () => {
              if (!current()) return;
              markReady();
              ready = true;
              log('recognition-started');
              setState((prev) => ({ ...prev, micActive: true, activating: false }));
            },
            onActivity: (event) => { if (current()) recordActivity(event); },
            onInterim: (text) => { if (current()) showInterim(text); },
            ...(nameTurn ? {
              onDiagnosticResult: (results: RecognitionAlternative[]) => {
                bufferFinal(results[0]?.transcript ?? '', results.map(({ transcript }) => transcript));
              },
            } : {
              onFinal: bufferFinal,
            }),
            onEnd: () => {
              if (!current()) return;
              if (browserError && browserError !== 'no-speech') finish(browserError);
              else if (final) handleFinal(...final);
              else finish(nameTurn ? 'name-no-final' : amountTurn ? 'amount-no-final' : 'browser-no-final');
            },
            onError: (error) => {
              if (!current()) return;
              if (error === 'start-failed' || error === 'unsupported') finish(error);
              else {
                browserError = error;
                log('browser-error: ' + error, error);
              }
            },
          }, { finishOnEnd: true });
        };
        startDesktop();
        return;
      }

      schedule('start-timeout', START_TIMEOUT);
      const start = () => {
        if (!current()) return;
        beginAttempt();
        recognizer.start({
          onStart: () => {
            if (!current()) return;
            if (!ready && phase === 'waiting') schedule('response-timeout', RESPONSE_WINDOW);
            markReady();
            ready = true;
            log('recognition-started');
            setState((prev) => ({ ...prev, micActive: true, activating: false }));
          },
          onActivity: (event) => {
            if (!current()) return;
            recordActivity(event);
            if (event === 'speech-start') speechStarted();
            if (event === 'speech-end' || event === 'audio-end') speechEnded();
          },
          onInterim: (text) => {
            if (!current()) return;
            // Some browsers send interim text without a speech-start event.
            if (phase === 'waiting') speechStarted();
            showInterim(text);
          },
          ...(nameTurn ? {
            onDiagnosticResult: (results: RecognitionAlternative[]) =>
              handleFinal(results[0]?.transcript ?? '', results.map(({ transcript }) => transcript)),
          } : { onFinal: handleFinal }),
          onEnd: () => recover('recognition-ended'),
          onError: (error) => {
            if (['no-speech', 'aborted', 'start-failed'].includes(error)) recover(error);
            else finish(error);
          },
        });
      };

      const recover = (reason: string) => {
        if (!current()) return;
        clearTimeout(retry);
        endAttempt?.(reason);
        endAttempt = undefined;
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
        machine.updateDebug({ retryReason: reason });
        log(`recognition-retry ${restarts}: ${reason}`);
        setState((prev) => ({ ...prev, micActive: false, activating: true }));
        retry = setTimeout(start, 250);
      };

      start();
    }

    const machine = new ConversationMachine({
      getLanguage: () => latest.current.settings.language,
      onInterpreted: () => { interpretedAt = performance.now(); },
      getRecentAmounts: (type) => latest.current.getRecentAmounts?.(type) ?? [],
      getKnownNames: () => latest.current.knownNames ?? [],
      onGoalSave: (period, paise, start) => latest.current.onGoalSave?.(period, paise, start) ?? 'failed',
      onSave: (tx) => latest.current.onSave(tx),
      onQuery: (query) => latest.current.onQuery(query),
      onResumeListening: () => { if (mounted && handsFree) listen(true); },
      onSpeak: (text, onEnd) => {
        stopInput();
        const responseInterpretedAt = interpretedAt;
        const responseSpeechEndAt = spokenFrom;
        spokenFrom = undefined;
        interpretedAt = undefined;
        const options = latest.current.settings;
        speaker.speak(text, {
          onStart: () => {
            timing('Interpretation → spoken response', responseInterpretedAt);
            timing('Speech end → spoken response', responseSpeechEndAt);
            log('synthesis-started');
          },
          onEnd: () => {
            if (!mounted) return;
            synthesisEndedAt = performance.now();
            log('synthesis-ended');
            onEnd();
            if (!windowOpen) closeSarvamSession();
          },
          onError: (error) => { if (mounted) log('synthesis-error: ' + error); },
        }, {
          rate: options.voiceRate, pitch: options.voicePitch, volume: options.voiceVolume,
          lang: options.language === 'mr' ? 'mr-IN' : 'hi-IN', voiceId: options.voiceId,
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
        timedOut: event.state === 'speaking' && event.responseSpeech !== undefined ? false : prev.timedOut,
        debug: event.debug ?? prev.debug,
        nameOptions: event.nameOptions ?? prev.nameOptions,
      }));
    });
    setState({ ...initialState, supported: recognizer.isSupported() || canCapture, ttsSupported: speaker.isSupported() });

    actionsRef.current = {
      toggleMic() {
        if (machine.isBusy()) return;
        if (windowOpen) {
          handsFree = false;
          stopInput();
          closeSarvamSession();
        } else {
          handsFree = true;
          fallbackForConversation = false;
          setState((prev) => ({ ...prev, recognitionNotice: latest.current.settings.speechEngine === 'sarvam' &&
            (!canCapture || sarvamAvailable === false)
            ? 'Sarvam is unavailable. Using browser recognition.' : null }));
          listen();
        }
      },
      manualConfirm() {
        machine.manualConfirm();
      },
      manualCancel() {
        handsFree = false;
        stopInput();
        closeSarvamSession();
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
        closeSarvamSession();
        machine.handleTextInput(text);
      },
      reset() {
        if (machine.isBusy()) return;
        handsFree = false;
        stopInput();
        closeSarvamSession();
        speaker.stop();
        machine.reset();
        liveTranscript.publish('');
        setState((prev) => ({ ...initialState, supported: prev.supported, ttsSupported: prev.ttsSupported }));
      },
    };

    return () => {
      mounted = false;
      accessCheck.abort();
      unsubscribe();
      stopInput();
      closeSarvamSession();
      speaker.stop();
      machine.dispose();
    };
  }, [liveTranscript]);

  return { state, actions: actionsRef.current, liveTranscript };
}
