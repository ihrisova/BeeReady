"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMotionValue, type MotionValue } from "motion/react";
import { api, ApiError } from "@/lib/api";
import { think } from "@/lib/brain";
import { pushMessage, updateSession } from "@/lib/actions";
import { getState } from "@/lib/store";
import { blocksOn, dateKey, fmtHM } from "@/lib/calendar";
import { imageProblem, toJpegDataUrl } from "@/lib/image";
import { LOCALE, localTimeZone } from "@/lib/time";
import { createRecognizer, speak, speechRecognitionSupported, startMicAmplitude, stopSpeaking, type MicHandle } from "@/lib/voice";
import type { AssistantCard, ImportedBlock, MascotState, PhotoRequest } from "@/lib/types";
import { CameraCapture } from "./CameraCapture";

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
  /** Send Bibi any photo: an outfit, a timetable, an invitation… Schedules also come back as calendar blocks. */
  sendImage: (file: File, req?: PhotoRequest) => Promise<void>;
  /** Open BeeReady's own camera; the shot goes to Bibi. */
  openCamera: (req?: PhotoRequest) => void;
  /** Open the system photo picker; the picked photo goes to Bibi. */
  pickPhoto: (req?: PhotoRequest) => void;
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
  const [camera, setCamera] = useState<PhotoRequest | null>(null);
  const micRef = useRef<MicHandle | null>(null);
  const recRef = useRef<ReturnType<typeof createRecognizer>>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendRef = useRef<(text: string, via?: "voice" | "text") => Promise<void>>(async () => {});
  const fileInput = useRef<HTMLInputElement>(null);
  const pickReq = useRef<PhotoRequest | undefined>(undefined);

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
        pushMessage({ role: "pip", text: "Опа, нещо се обърках. Можеш ли да го кажеш по друг начин?" });
        settle("error", 2200);
        return;
      }
      if (result.fallback) {
        const reply = await askLlm(clean, s);
        if (reply) {
          const cards: AssistantCard[] | undefined = reply.askPhoto ? [{ type: "photo-request", asked: reply.askPhoto, purpose: "any" }] : undefined;
          result = { text: reply.text, mood: "speaking" as MascotState, cards };
        }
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
    async (file: File, req: PhotoRequest = {}) => {
      stopSpeaking();
      setPanelOpen(true);
      const problem = imageProblem(file);
      const explain = async (text: string) => {
        pushMessage({ role: "pip", text });
        settle("concern", 2600);
      };
      if (problem === "pdf") return explain("Още не мога да чета PDF файлове. Направи екранна снимка (Win+Shift+S или снимка с телефона) и ми я изпрати.");
      if (problem === "not-image") return explain("Това не прилича на снимка. Изпрати ми JPG, PNG или WebP снимка или екранна снимка.");
      if (problem === "too-big") return explain("Файлът е твърде голям (над 40 MB). Изпрати по-малка снимка или екранна снимка.");
      let image: string;
      let thumb: string;
      try {
        [image, thumb] = await Promise.all([toJpegDataUrl(file, 1600, 0.85), toJpegDataUrl(file, 360, 0.7)]);
      } catch {
        // Chrome and Edge on Windows can't open iPhone HEIC photos.
        return explain(
          problem === "heic"
            ? "Тази снимка е във формат HEIC (от iPhone) и браузърът не може да я отвори. На iPhone избери Настройки → Камера → Формати → „Най-съвместим“, или направи екранна снимка и ми я изпрати."
            : "Не успях да отворя този файл. Опитай с JPG или PNG снимка или екранна снимка.",
        );
      }
      const note = req.note?.trim() || undefined;
      const purpose = req.purpose ?? "any";
      const fallbackText = purpose === "schedule" ? "Ето моя график. Добави го в календара ми." : purpose === "look" ? "Как изглеждам?" : req.asked ? "Ето." : "Виж тази снимка.";
      pushMessage({ role: "user", text: note ?? fallbackText, via: "text", images: [thumb] });
      if (settleTimer.current) clearTimeout(settleTimer.current);
      setActiveMood("processing");
      const now = Date.now();
      try {
        const res = await api<{ topic: string; reply: string; summary: string; suggestions: string[]; blocks: ImportedBlock[] }>("/pip/photo", {
          method: "POST",
          json: { image, today: dateKey(now), weekday: new Date(now).getDay(), note, purpose, asked: req.asked?.slice(0, 120), context: contextFor(getState()) },
        });
        const blocks = res.blocks ?? [];
        const cards: AssistantCard[] = [];
        let text = res.reply?.trim() ?? "";
        if (blocks.length) {
          const weekly = blocks.some((b) => b.weekdays?.length);
          text ||= `Открих ${blocks.length} ${blocks.length === 1 ? "блок" : "блока"}${weekly ? ", които се повтарят всяка седмица" : ""}.`;
          text += " Махни отметката от това, което не искаш, и ги добави.";
          cards.push({ type: "import", summary: res.summary, blocks });
        } else if (!text) {
          text =
            purpose === "schedule"
              ? "Не открих часове на тази снимка. По-ясна снимка, направена право отпред, помага. Или просто ми кажи часовете."
              : "Не успях да разбера какво има на снимката. Кажи ми с какво да помогна?";
        }
        if (res.suggestions?.length) cards.push({ type: "suggestions", items: res.suggestions });
        pushMessage({ role: "pip", text, cards: cards.length ? cards : undefined });
        await say(text, blocks.length || res.topic === "look" ? "success" : purpose === "schedule" ? "concern" : "idle");
      } catch (e) {
        const status = e instanceof ApiError ? e.status : 0;
        const text =
          status === 503
            ? "За да виждам снимки, ми трябва AI връзката, а тя още не е настроена на сървъра."
            : status === 413
              ? "Снимката е твърде голяма за мен. Опитай с екранна снимка или по-малка снимка."
              : status === 401
                ? "Моля, влез отново, за да мога да я видя."
                : status === 429
                  ? "Изпрати ми много снимки за кратко. Опитай пак след малко."
                  : status === 0
                    ? "Нямам връзка със сървъра. Провери интернета и опитай пак."
                    : "Не успях да я видя точно сега. Опитай пак след малко?";
        pushMessage({ role: "pip", text });
        settle("error", 2200);
      }
    },
    [say, settle],
  );

  const openCamera = useCallback((req: PhotoRequest = {}) => {
    stopSpeaking();
    setCamera(req);
  }, []);

  const pickPhoto = useCallback((req?: PhotoRequest) => {
    pickReq.current = req;
    fileInput.current?.click();
  }, []);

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
      flash("Гласовото въвеждане не работи в този браузър. Пиши на Биби вместо това.");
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
        if (err === "not-allowed" || err === "service-not-allowed") flash("Достъпът до микрофона е блокиран. Можеш да го разрешиш в настройките на браузъра.");
        else if (err !== "no-speech" && err !== "aborted") flash("Не те чух добре. Опитай пак?");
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
      openCamera,
      pickPhoto,
      startListening,
      stopListening,
      toggleListening,
      setAmbientMood: setAmbient,
    }),
    [mood, amplitude, listening, interim, panelOpen, notice, send, say, sendImage, openCamera, pickPhoto, startListening, stopListening, toggleListening],
  );

  return (
    <PipContext.Provider value={value}>
      {children}
      <input
        ref={fileInput}
        type="file"
        accept="image/*,.heic,.heif,.pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void sendImage(file, pickReq.current);
        }}
      />
      <CameraCapture
        request={camera}
        onClose={() => setCamera(null)}
        onCapture={(file, note) => {
          const req = camera ?? {};
          setCamera(null);
          void sendImage(file, { ...req, note: note || req.note });
        }}
        onPickInstead={() => {
          const req = camera ?? {};
          setCamera(null);
          pickPhoto(req);
        }}
      />
    </PipContext.Provider>
  );
}

/* ---------------- Hosted LLM for open-ended chat (OpenRouter via the backend) ---------------- */

let llmAvailable: boolean | null = null;

/** What Bibi should know right now (time, today's agenda, live routine, preferences), as plain text for the LLM. */
function contextFor(s: ReturnType<typeof getState>): string {
  const now = Date.now();
  const today = dateKey(now);
  const when = new Date(now).toLocaleString(LOCALE, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  const agenda = s.profile
    ? blocksOn(today, s.calendar ?? [], s.events, s.routines, s.profile)
        .filter((b) => b.end > now)
        .slice(0, 8)
        .map((b) => `${fmtHM(b.start)}–${fmtHM(b.end)} ${b.type === "item" ? b.item.title : b.type === "prep" ? `подготовка за ${b.event.title}` : b.event.title}`)
    : [];
  const live = s.session && !s.session.completedAt ? s.session : null;
  const step = live?.activities.find((a) => a.status === "active");
  return [
    `The user's local date and time right now: ${when} (time zone ${localTimeZone()}).`,
    s.profile ? `User's name: ${s.profile.name}. Coaching tone: ${s.profile.coachTone}.` : "",
    agenda.length ? `Still ahead today in their calendar: ${agenda.join("; ")}.` : "Nothing else is in their calendar for today.",
    live ? `They are in a live routine for "${live.title}", leaving at ${fmtHM(live.leaveAt)}${step ? `; current step: ${step.label}` : ""}.` : "",
    s.memories.length ? `Known preferences: ${s.memories.slice(0, 8).map((m) => m.text).join("; ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

async function askLlm(text: string, s: ReturnType<typeof getState>): Promise<{ text: string; askPhoto?: string } | null> {
  if (llmAvailable === false) return null;
  // The new message is already in the chat; send it once, as the last turn.
  const past = s.chat.at(-1)?.role === "user" && s.chat.at(-1)?.text === text ? s.chat.slice(0, -1) : s.chat;
  const history = past.slice(-10).map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.images?.length ? `[изпрати снимка] ${m.text}` : m.text }));
  const ctx = `${contextFor(s)} If they want to plan or change a routine, suggest phrasing like "вечеря в 20:00" or "още 5 минути за косата".`;
  try {
    const res = await api<{ text: string; askPhoto?: string }>("/pip/chat", { method: "POST", json: { messages: [...history, { role: "user", content: text }], context: ctx } });
    llmAvailable = true;
    const reply = res.text?.trim();
    return reply ? { text: reply, askPhoto: res.askPhoto?.trim() || undefined } : null;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 503 || e.status === 404)) llmAvailable = false;
    return null;
  }
}
