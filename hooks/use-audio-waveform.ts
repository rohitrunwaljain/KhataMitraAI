'use client';

import { useRef, useState, useEffect, useCallback } from 'react';

/**
 * Real-time audio-responsive waveform using Web Audio API.
 *
 * Captures microphone audio via getUserMedia, runs it through an
 * AnalyserNode, and exposes normalized frequency-bar heights for
 * visual rendering. Falls back gracefully when audio analysis is
 * unavailable — the caller should show a simple listening indicator.
 *
 * Microphone resources are managed carefully:
 *   - The audio stream is separate from speech recognition.
 *   - Streams are released on stop() and on unmount.
 *   - No conflict with SpeechRecognition (which uses its own internal stream).
 */

const NUM_BARS = 20;
const SMOOTHING = 0.7;
const RESTING_HEIGHT = 0.08;

export interface WaveformBar {
  height: number;
}

export function useAudioWaveform() {
  const [bars, setBars] = useState<number[]>(() => new Array(NUM_BARS).fill(RESTING_HEIGHT));
  const [isActive, setIsActive] = useState(false);
  const [isSupported, setIsSupported] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const smoothedHeightsRef = useRef<number[]>(new Array(NUM_BARS).fill(RESTING_HEIGHT));

  // Check support on mount
  useEffect(() => {
    const hasMediaDevices = typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia;
    const hasAudioContext = typeof window !== 'undefined' && (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    setIsSupported(!!(hasMediaDevices && hasAudioContext));
  }, []);

  /**
   * Start capturing microphone audio and producing live bar heights.
   * Returns true if successful, false if audio analysis is unavailable.
   */
  const start = useCallback(async (): Promise<boolean> => {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx || !navigator.mediaDevices?.getUserMedia) {
      return false;
    }

    try {
      // Clean up any existing session first
      if (audioCtxRef.current) {
        stop();
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      sourceRef.current = source;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.8;
      analyserRef.current = analyser;

      source.connect(analyser);

      setIsActive(true);

      const freqData = new Uint8Array(analyser.frequencyBinCount);

      const animate = () => {
        if (!analyserRef.current) return;

        analyserRef.current.getByteFrequencyData(freqData);

        // Map frequency bins to bars, applying logarithmic distribution
        // for a more natural-looking waveform
        const prev = smoothedHeightsRef.current;
        const next: number[] = [];

        for (let i = 0; i < NUM_BARS; i++) {
          // Sample frequency bins with a curve that emphasizes mid-range
          const ratio = i / NUM_BARS;
          const binIndex = Math.floor(Math.pow(ratio, 1.5) * freqData.length);
          const raw = freqData[Math.min(binIndex, freqData.length - 1)] / 255;

          // Apply smoothing for fluid motion
          const smoothed = prev[i] * SMOOTHING + raw * (1 - SMOOTHING);
          next.push(smoothed);
        }

        smoothedHeightsRef.current = next;

        // Normalize: ensure resting height when silent, scale up with volume
        const normalized = next.map((v) => {
          if (v < 0.02) return RESTING_HEIGHT;
          return Math.max(RESTING_HEIGHT, Math.min(1, v * 1.5));
        });

        setBars(normalized);
        rafRef.current = requestAnimationFrame(animate);
      };

      rafRef.current = requestAnimationFrame(animate);
      return true;
    } catch {
      // Permission denied or audio device unavailable
      cleanup();
      return false;
    }
  }, []);

  /** Stop capturing and release all audio resources. */
  const stop = useCallback(() => {
    cleanup();
    setIsActive(false);
    setBars(new Array(NUM_BARS).fill(RESTING_HEIGHT));
    smoothedHeightsRef.current = new Array(NUM_BARS).fill(RESTING_HEIGHT);
  }, []);

  const cleanup = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceRef.current) {
      try { sourceRef.current.disconnect(); } catch { /* ignore */ }
      sourceRef.current = null;
    }
    if (analyserRef.current) {
      try { analyserRef.current.disconnect(); } catch { /* ignore */ }
      analyserRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      try { audioCtxRef.current.close(); } catch { /* ignore */ }
      audioCtxRef.current = null;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => { cleanup(); };
  }, [cleanup]);

  return { bars, isActive, isSupported, start, stop };
}
