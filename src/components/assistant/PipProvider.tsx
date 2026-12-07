"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMotionValue, type MotionValue } from "motion/react";
import { api, ApiError } from "@/lib/api";
import { think } from "@/lib/brain";
import { pushMessage, updateSession } from "@/lib/actions";
import { getState } from "@/lib/store";
import { dateKey } from "@/lib/calendar";
import { toJpegDataUrl } from "@/lib/image";
import { createRecognizer, speak, speechRecognitionSupported, startMicAmplitude, stopSpeaking, type MicHandle } from "@/lib/voice";
import type { ImportedBlock, MascotState } from "@/lib/types";

interface PipContextValue {
  mood: MascotState;
  amplitude: MotionValue<number>;
  listening: boolean;
  interim: string;
  panelOpen: boolean;
  notice: string | null;
  openPanel: () => void;
  closePanel: () => void;
  togglePanel: () => void;
  send: (text: string, via?: "voice" | "text") => Promise<void>;
  say: (text: string, mood?: MascotState) => Promise<void>;
  /** Send a photo of a timetable / rota; Pip reads it and offers calendar blocks. */
  sendImage: (file: File, note?: string) => Promise<void>;
  startListening: () => Promise<void>;
  stopListening: () => void;
  toggleListening: () => void;
  setAmbientMood: (m: MascotState | null) => void;
}

const PipContext = createContext<PipContextValue | null>(null);

export function usePip(): PipContextValue {
  const ctx = useContext(PipContext);
  if (!ctx) throw new Error("usePip must be used inside <PipProvider>");
  return ctx;
}

export function PipProvider({ children }: { children: ReactNode }) {
  const amplitude = useMotionValue(0);
  const [activeMood, setActiveMood] = useState<MascotState | null>(null);
  const [ambient, setAmbient] = useState<MascotState | null>(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const micRef = useRef<MicHandle | null>(null);
  const recRef = useRef<ReturnType<typeof createRecognizer>>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendRef = useRef<(text: string, via?: "voice" | "text") => Promise<void>>(async () => {});

  const mood: MascotState = listening ? "listening" : activeMood ?? ambient ?? "idle";

  const settle = useCallback((after: MascotState, ms: number) => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    setActiveMood(after);
    settleTimer.current = setTimeout(() => setActiveMood(null), ms);
  }, []);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4200);
  }, []);

  const say = useCallback(
    async (text: string, after: MascotState = "idle") => {
      const voiceOn = getState().settings.voiceReplies && getState().profile?.voiceEnabled !== false;
      if (!voiceOn) {
        settle(after === "idle" ? "speaking" : after, 1400);
        return;
      }
      if (settleTimer.current) clearTimeout(settleTimer.current);
      setActiveMood("speaking");
      await speak(text, amplitude);
      if (after !== "idle" && after !== "speaking") settle(after, 2600);
      else setActiveMood(null);
    },
    [amplitude, settle],
  );

  const send = useCallback(
    async (text: string, via: "voice" | "text" = "text") => {
      const clean = text.trim();
      if (!clean) return;
      stopSpeaking();
      pushMessage({ role: "user", text: clean, via });
      if (settleTimer.current) clearTimeout(settleTimer.current);
      setActiveMood("processing");
      const s = getState();
      // A short, honest beat: long enough to read as thought, short enough not to stall.
      await new Promise((r) => setTimeout(r, 450 + Math.min(700, clean.length * 12)));
      let result;
      try {
        result = think(clean, { now: Date.now(), profile: s.profile, session: s.session, history: s.history, events: s.events });
      } catch {
        setActiveMood("error");
        pushMessage({ role: "pip", text: "Sorry — I tripped over that. Could you say it another way?" });
        settle("error", 2200);
        return;
      }
      if (result.fallback) {
        const reply = await askLlm(clean, s);
        if (reply) result = { text: reply, mood: "speaking" as MascotState };
      }
      if (result.session) updateSession(result.session);
      pushMessage({ role: "pip", text: result.text, cards: result.cards });
      const after = result.mood === "speaking" || result.mood === "processing" ? "idle" : result.mood;
      await say(result.text, after);
    },
    [say, settle],
  );

  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  const sendImage = useCallback(
    async (file: File, note?: string) => {
      stopSpeaking();
      setPanelOpen(true);
      let image: string;
      let thumb: string;
      try {
        [image, thumb] = await Promise.all([toJpegDataUrl(file, 1600, 0.85), toJpegDataUrl(file, 360, 0.7)]);
      } catch {
        flash("I couldn't open that file. Try a JPG or PNG photo or screenshot.");
        settle("error", 1800);
        return;
      }
      pushMessage({ role: "user", text: note?.trim() || "Here's my schedule. Can you put it in my calendar?", via: "text", images: [thumb] });
      if (settleTimer.current) clearTimeout(settleTimer.current);
      setActiveMood("processing");
      const now = Date.now();
      try {
        const res = await api<{ summary: string; blocks: ImportedBlock[] }>("/pip/read-schedule", {
          method: "POST",
          json: { image, today: dateKey(now), weekday: new Date(now).getDay(), note: note?.trim() || undefined },
        });
        const blocks = res.blocks ?? [];
        if (!blocks.length) {
          const text = "I couldn't find any times in that picture. A sharper, straight-on photo helps, or just tell me the times.";
          pushMessage({ role: "pip", text });
          await say(text, "concern");
          return;
        }
        const weekly = blocks.some((b) => b.weekdays?.length);
        const text = `I found ${blocks.length} block${blocks.length === 1 ? "" : "s"}${weekly ? " that repeat every week" : ""}. Untick anything you don't want, then add them.`;
        pushMessage({ role: "pip", text, cards: [{ type: "import", summary: res.summary, blocks }] });
        await say(text, "success");
      } catch (e) {
        const status = e instanceof ApiError ? e.status : 0;
        const text =
          status === 503
            ? "Reading photos needs my AI connection, and it isn't set up on this server yet. You can still add blocks yourself in Calendar."
            : status === 413
              ? "That picture is a bit too big for me. Try a screenshot or a smaller photo."
              : status === 401
                ? "Please sign in again so I can read that for you."
                : "I couldn't read that one just now. Try again in a moment?";
        pushMessage({ role: "pip", text });
        settle("error", 2200);
      }
    },
    [flash, say, settle],
  );

  const stopListening = useCallback(() => {
    recRef.current?.stop();
    micRef.current?.stop();
    micRef.current = null;
    setListening(false);
  }, []);

  const startListening = useCallback(async () => {
    if (listening) return;
    stopSpeaking();
    if (!speechRecognitionSupported()) {
      setPanelOpen(true);
      settle("error", 1800);
      flash("Voice input isn't available in this browser — type to Pip instead.");
      return;
    }
    setInterim("");
    setListening(true);
    const rec = createRecognizer({
      onInterim: (t) => setInterim(t),
      onFinal: (t) => {
        setInterim("");
        void sendRef.current(t, "voice");
      },
      onError: (err) => {
        if (err === "not-allowed" || err === "service-not-allowed") flash("Microphone access is blocked. You can allow it in your browser settings.");
        else if (err !== "no-speech" && err !== "aborted") flash("I couldn't hear that clearly. Try again?");
      },
      onEnd: () => {
        micRef.current?.stop();
        micRef.current = null;
        setListening(false);
      },
    });
    recRef.current = rec;
    try {
      rec?.start();
    } catch {
      setListening(false);
      return;
    }
    micRef.current = await startMicAmplitude(amplitude);
  }, [listening, amplitude, settle, flash]);

  const toggleListening = useCallback(() => {
    if (listening) stopListening();
    else void startListening();
  }, [listening, startListening, stopListening]);

  useEffect(() => () => {
    micRef.current?.stop();
    recRef.current?.abort();
    stopSpeaking();
  }, []);

  const value = useMemo<PipContextValue>(
    () => ({
      mood,
      amplitude,
      listening,
      interim,
      panelOpen,
      notice,
      openPanel: () => setPanelOpen(true),
      closePanel: () => setPanelOpen(false),
      togglePanel: () => setPanelOpen((o) => !o),
      send,
      say,
      sendImage,
      startListening,
      stopListening,
      toggleListening,
      setAmbientMood: setAmbient,
    }),
    [mood, amplitude, listening, interim, panelOpen, notice, send, say, sendImage, startListening, stopListening, toggleListening],
  );

  return <PipContext.Provider value={value}>{children}</PipContext.Provider>;
}

/* ---------------- Hosted LLM for open-ended chat (OpenRouter via the backend) ---------------- */

let llmAvailable: boolean | null = null;

async function askLlm(text: string, s: ReturnType<typeof getState>): Promise<string | null> {
  if (llmAvailable === false) return null;
  const history = s.chat.slice(-10).map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.text }));
  const ctx = [
    s.profile ? `User's name: ${s.profile.name}. Coaching tone: ${s.profile.coachTone}.` : "",
    s.session && !s.session.completedAt ? `They are in a live routine for "${s.session.title}".` : "",
    s.memories.length ? `Known preferences: ${s.memories.slice(0, 8).map((m) => m.text).join("; ")}.` : "",
    "If they want to plan or change a routine, suggest phrasing like \"dinner at 8\" or \"5 more minutes for hair\".",
  ]
    .filter(Boolean)
    .join(" ");
  try {
    const res = await api<{ text: string }>("/pip/chat", { method: "POST", json: { messages: [...history, { role: "user", content: text }], context: ctx } });
    llmAvailable = true;
    return res.text?.trim() || null;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 503 || e.status === 404)) llmAvailable = false;
    return null;
  }
}
