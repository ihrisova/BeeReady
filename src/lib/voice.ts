"use client";

import type { MotionValue } from "motion/react";
import { getState } from "./store";
import { getLang, speechLang } from "./i18n";

/** Pip listens and speaks in the app language (Bulgarian or English). */


/* ---------------- Microphone amplitude ---------------- */

export interface MicHandle {
  stop: () => void;
}

/** Streams microphone loudness (0..1) into a motion value until stopped. */
export async function startMicAmplitude(target: MotionValue<number>): Promise<MicHandle | null> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return null;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.6;
    src.connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    let raf = 0;
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      target.set(Math.min(1, rms * 4.5));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return {
      stop: () => {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        target.set(0);
      },
    };
  } catch {
    return null;
  }
}

/* ---------------- Speech recognition (Web Speech API) ---------------- */

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export function speechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function createRecognizer(handlers: {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (error: string) => void;
  onEnd: () => void;
}): RecognitionLike | null {
  if (!speechRecognitionSupported()) return null;
  const w = window as unknown as { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition!;
  const rec = new Ctor();
  rec.lang = speechLang();
  rec.interimResults = true;
  rec.continuous = false;
  let finalText = "";
  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    handlers.onInterim((finalText + interim).trim());
  };
  rec.onerror = (e) => handlers.onError(e.error);
  rec.onend = () => {
    if (finalText.trim()) handlers.onFinal(finalText.trim());
    handlers.onEnd();
  };
  return rec;
}

/* ---------------- Speech playback ---------------- */

let currentAudio: HTMLAudioElement | null = null;
let ttsUnavailable = false;

/**
 * Speak a line. Uses ElevenLabs via /api/tts when the server has a key
 * (mouth follows the real waveform); otherwise falls back to the browser's
 * speech synthesis with Pip's simulated mouth movement.
 */
export async function speak(text: string, amplitude: MotionValue<number> | null, opts: { onStart?: () => void; voiceId?: string } = {}): Promise<void> {
  stopSpeaking();
  if (!ttsUnavailable) {
    try {
      const voiceId = opts.voiceId ?? getState().settings.voiceId;
      const res = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json", "X-Lang": getLang() }, body: JSON.stringify({ text: text.slice(0, 600), ...(voiceId ? { voiceId } : {}) }) });
      if (res.status === 204 || res.status === 501) ttsUnavailable = true;
      else if (res.ok) {
        const blob = await res.blob();
        await playWithAnalyser(URL.createObjectURL(blob), amplitude, opts.onStart);
        return;
      }
    } catch {
      ttsUnavailable = true;
    }
  }
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  await new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechLang();
    u.rate = 1.03;
    u.pitch = 1.08;
    const preferred = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(getLang()));
    if (preferred) u.voice = preferred;
    u.onstart = () => opts.onStart?.();
    u.onend = () => resolve();
    u.onerror = () => resolve();
    window.speechSynthesis.speak(u);
    // Safety net — some browsers never fire onend.
    setTimeout(resolve, Math.max(2500, text.length * 85));
  });
}

async function playWithAnalyser(url: string, amplitude: MotionValue<number> | null, onStart?: () => void) {
  const audio = new Audio(url);
  currentAudio = audio;
  let ctx: AudioContext | null = null;
  let raf = 0;
  if (amplitude) {
    ctx = new AudioContext();
    const src = ctx.createMediaElementSource(audio);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    src.connect(analyser);
    analyser.connect(ctx.destination);
    const data = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 2; i < 40; i++) sum += data[i];
      amplitude.set(Math.min(1, sum / (38 * 170)));
      raf = requestAnimationFrame(tick);
    };
    tick();
  }
  await new Promise<void>((resolve) => {
    audio.onplay = () => onStart?.();
    audio.onended = () => resolve();
    audio.onerror = () => resolve();
    audio.play().catch(() => resolve());
  });
  cancelAnimationFrame(raf);
  amplitude?.set(0);
  void ctx?.close();
  URL.revokeObjectURL(url);
  currentAudio = null;
}

/** Play a short sample of a voice (Profile's voice picker). Resolves when it ends. */
export async function previewVoice(text: string, voiceId: string): Promise<void> {
  ttsUnavailable = false;
  await speak(text, null, { voiceId });
}

export function stopSpeaking() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
