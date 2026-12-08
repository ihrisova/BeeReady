"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMotionValue, type MotionValue } from "motion/react";
import { api, ApiError } from "@/lib/api";
import { think } from "@/lib/brain";
import { pushMessage, updateSession } from "@/lib/actions";
import { getState } from "@/lib/store";
import { blocksOn, dateKey, fmtHM } from "@/lib/calendar";
import { imageProblem, toJpegDataUrl } from "@/lib/image";
import { localTimeZone } from "@/lib/time";
import { locale, tr } from "@/lib/i18n";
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
  /**
   * Attach a photo to the next message (like any chat app): it waits in the composer and goes to
   * Bibi with whatever the person types or says next. Schedules also come back as calendar blocks.
   */
  attachImage: (file: File, req?: PhotoRequest) => Promise<void>;
  /** The photo waiting in the composer, if any. */
  attachment: PendingPhoto | null;
  removeAttachment: () => void;
  /** Open BeeReady's own camera; the shot is attached to the next message. */
  openCamera: (req?: PhotoRequest) => void;
  /** Open the system photo picker; the photo is attached to the next message. */
  pickPhoto: (req?: PhotoRequest) => void;
  startListening: () => Promise<void>;
  stopListening: () => void;
  toggleListening: () => void;
  setAmbientMood: (m: MascotState | null) => void;
}

/** A photo prepared for sending: full size for Bibi, a thumbnail for the chat. */
export interface PendingPhoto {
  image: string;
  thumb: string;
  req: PhotoRequest;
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
  const [attachment, setAttachment] = useState<PendingPhoto | null>(null);
  const attachmentRef = useRef<PendingPhoto | null>(null);
  const setPending = useCallback((p: PendingPhoto | null) => {
    attachmentRef.current = p;
    setAttachment(p);
  }, []);
  const micRef = useRef<MicHandle | null>(null);
  const recRef = useRef<ReturnType<typeof createRecognizer>>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendRef = useRef<(text: string, via?: "voice" | "text") => Promise<void>>(async () => {});
  const sendPhotoRef = useRef<(p: PendingPhoto, text: string, via: "voice" | "text") => Promise<void>>(async () => {});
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
      // A waiting photo goes out together with this message (the text is optional then).
      const photo = attachmentRef.current;
      if (photo) {
        setPending(null);
        await sendPhotoRef.current(photo, clean, via);
        return;
      }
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
        pushMessage({ role: "pip", text: tr("Опа, нещо се обърках. Можеш ли да го кажеш по друг начин?", "Oops, I got confused. Could you say it another way?") });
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
    [say, settle, setPending],
  );

  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  /** Check and shrink a photo, then park it in the composer until the next message. */
  const attachImage = useCallback(
    async (file: File, req: PhotoRequest = {}) => {
      setPanelOpen(true);
      const problem = imageProblem(file);
      const explain = (text: string) => {
        pushMessage({ role: "pip", text });
        settle("concern", 2600);
      };
      if (problem === "pdf") return explain(tr("Още не мога да чета PDF файлове. Направи екранна снимка (Win+Shift+S или снимка с телефона) и ми я изпрати.", "I can't read PDF files yet. Take a screenshot (Win+Shift+S or a photo with your phone) and send me that."));
      if (problem === "not-image") return explain(tr("Това не прилича на снимка. Изпрати ми JPG, PNG или WebP снимка или екранна снимка.", "That doesn't look like a photo. Send me a JPG, PNG or WebP photo or a screenshot."));
      if (problem === "too-big") return explain(tr("Файлът е твърде голям (над 40 MB). Изпрати по-малка снимка или екранна снимка.", "The file is too big (over 40 MB). Send a smaller photo or a screenshot."));
      let image: string;
      let thumb: string;
      try {
        [image, thumb] = await Promise.all([toJpegDataUrl(file, 1600, 0.85), toJpegDataUrl(file, 360, 0.7)]);
      } catch {
        // Chrome and Edge on Windows can't open iPhone HEIC photos.
        return explain(
          problem === "heic"
            ? tr("Тази снимка е във формат HEIC (от iPhone) и браузърът не може да я отвори. На iPhone избери Настройки → Камера → Формати → „Най-съвместим“, или направи екранна снимка и ми я изпрати.", "This photo is in HEIC format (from an iPhone) and the browser can't open it. On the iPhone choose Settings → Camera → Formats → “Most Compatible”, or take a screenshot and send me that.")
            : tr("Не успях да отворя този файл. Опитай с JPG или PNG снимка или екранна снимка.", "I couldn't open this file. Try a JPG or PNG photo or a screenshot."),
        );
      }
      setPending({ image, thumb, req });
    },
    [settle, setPending],
  );

  const sendPhoto = useCallback(
    async ({ image, thumb, req }: PendingPhoto, text: string, via: "voice" | "text") => {
      stopSpeaking();
      setPanelOpen(true);
      const note = text || req.note?.trim() || undefined;
      const purpose = req.purpose ?? "any";
      const fallbackText = purpose === "schedule" ? tr("Ето моя график. Добави го в календара ми.", "Here's my schedule. Add it to my calendar.") : purpose === "look" ? tr("Как изглеждам?", "How do I look?") : req.asked ? tr("Ето.", "Here you go.") : tr("Виж тази снимка.", "Look at this photo.");
      pushMessage({ role: "user", text: note ?? fallbackText, via, images: [thumb] });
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
          text ||= tr(`Открих ${blocks.length} ${blocks.length === 1 ? "блок" : "блока"}${weekly ? ", които се повтарят всяка седмица" : ""}.`, `I found ${blocks.length} ${blocks.length === 1 ? "block" : "blocks"}${weekly ? " that repeat every week" : ""}.`);
          text += tr(" Махни отметката от това, което не искаш, и ги добави.", " Untick anything you don't want, then add them.");
          cards.push({ type: "import", summary: res.summary, blocks });
        } else if (!text) {
          text =
            purpose === "schedule"
              ? tr("Не открих часове на тази снимка. По-ясна снимка, направена право отпред, помага. Или просто ми кажи часовете.", "I couldn't find any times in this photo. A clearer photo taken straight on helps. Or just tell me the times.")
              : tr("Не успях да разбера какво има на снимката. Кажи ми с какво да помогна?", "I couldn't work out what's in the photo. What can I help with?");
        }
        if (res.suggestions?.length) cards.push({ type: "suggestions", items: res.suggestions });
        pushMessage({ role: "pip", text, cards: cards.length ? cards : undefined });
        await say(text, blocks.length || res.topic === "look" ? "success" : purpose === "schedule" ? "concern" : "idle");
      } catch (e) {
        const status = e instanceof ApiError ? e.status : 0;
        const text =
          status === 503
            ? tr("За да виждам снимки, ми трябва AI връзката, а тя още не е настроена на сървъра.", "To see photos I need the AI connection, and it isn't set up on the server yet.")
            : status === 413
              ? tr("Снимката е твърде голяма за мен. Опитай с екранна снимка или по-малка снимка.", "The photo is too big for me. Try a screenshot or a smaller photo.")
              : status === 401
                ? tr("Моля, влез отново, за да мога да я видя.", "Please sign in again so I can see it.")
                : status === 429
                  ? tr("Изпрати ми много снимки за кратко. Опитай пак след малко.", "You sent me a lot of photos in a short time. Try again in a bit.")
                  : status === 0
                    ? tr("Нямам връзка със сървъра. Провери интернета и опитай пак.", "I can't reach the server. Check your internet and try again.")
                    : status === 502 && e instanceof ApiError && e.message
                      ? e.message // the server's own reason (timeout, model refused the photo…)
                      : status === 500 || status === 504
                        ? tr(
                            "Четенето на снимката отне твърде дълго. Опитай пак или снимай по-малка част (например само един ден).",
                            "Reading the photo took too long. Try again or photograph a smaller part (for example one day).",
                          )
                        : tr(
                            `Не успях да я видя точно сега (грешка ${status}). Опитай пак след малко?`,
                            `I couldn't see it just now (error ${status}). Try again in a moment?`,
                          );
        pushMessage({ role: "pip", text });
        settle("error", 2200);
      }
    },
    [say, settle],
  );
  useEffect(() => {
    sendPhotoRef.current = sendPhoto;
  }, [sendPhoto]);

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
      flash(tr("Гласовото въвеждане не работи в този браузър. Пиши на Биби вместо това.", "Voice input doesn't work in this browser. Type to Bibi instead."));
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
        if (err === "not-allowed" || err === "service-not-allowed") flash(tr("Достъпът до микрофона е блокиран. Можеш да го разрешиш в настройките на браузъра.", "Microphone access is blocked. You can allow it in the browser settings."));
        else if (err !== "no-speech" && err !== "aborted") flash(tr("Не те чух добре. Опитай пак?", "I didn't catch that. Try again?"));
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
      attachImage,
      attachment,
      removeAttachment: () => setPending(null),
      openCamera,
      pickPhoto,
      startListening,
      stopListening,
      toggleListening,
      setAmbientMood: setAmbient,
    }),
    [mood, amplitude, listening, interim, panelOpen, notice, send, say, attachImage, attachment, setPending, openCamera, pickPhoto, startListening, stopListening, toggleListening],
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
          if (file) void attachImage(file, pickReq.current);
        }}
      />
      <CameraCapture
        request={camera}
        onClose={() => setCamera(null)}
        onCapture={(file, note) => {
          const req = camera ?? {};
          setCamera(null);
          void attachImage(file, { ...req, note: note || req.note });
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
  const when = new Date(now).toLocaleString(locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  const agenda = s.profile
    ? blocksOn(today, s.calendar ?? [], s.events, s.routines, s.profile)
        .filter((b) => b.end > now)
        .slice(0, 8)
        .map((b) => `${fmtHM(b.start)}–${fmtHM(b.end)} ${b.type === "item" ? b.item.title : b.type === "prep" ? tr(`подготовка за ${b.event.title}`, `getting ready for ${b.event.title}`) : b.event.title}`)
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
  const history = past.slice(-10).map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.images?.length ? tr(`[изпрати снимка] ${m.text}`, `[sent a photo] ${m.text}`) : m.text }));
  const ctx = tr(`${contextFor(s)} If they want to plan or change a routine, suggest phrasing like "вечеря в 20:00" or "още 5 минути за косата".`, `${contextFor(s)} If they want to plan or change a routine, suggest phrasing like "dinner at 20:00" or "5 more minutes for hair".`);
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
