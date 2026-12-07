"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useDragControls, useReducedMotion } from "motion/react";
import { ArrowUp, ImagePlus, Keyboard, Mic, RotateCcw, X } from "lucide-react";
import { clearChat } from "@/lib/actions";
import { useApp } from "@/lib/store";
import type { ChatMessage } from "@/lib/types";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { IconButton } from "@/components/ui/Button";
import { CardView } from "./Cards";
import { usePip } from "./PipProvider";
import { VoiceWave } from "./VoiceControl";
import { ImportPhotoButton } from "./ImportPhoto";

/** Stands in for the "send a photo" chip in the suggestion list. */
const PHOTO_CHIP = "photo";
const IDLE_SUGGESTIONS = ["Dinner at 8 tonight", PHOTO_CHIP, "Work tomorrow at 9, 25 min commute", "How long does my hair take?", "I always have coffee first", "Date outfit ideas"];
const LIVE_SUGGESTIONS = ["5 more minutes", "Skip make-up", "Will I make it?", "I'm done", "I'm running late"];

/** Pip's stage: the mascot leads, structured cards follow, input is voice-first. */
export function AssistantSurface({ onClose }: { onClose?: () => void }) {
  const { chat, session, profile } = useApp();
  const { mood, amplitude, listening, interim, send, toggleListening, notice } = usePip();
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [chat.length, interim, reduce]);

  useEffect(() => {
    if (typing) inputRef.current?.focus();
  }, [typing]);

  const live = Boolean(session && !session.completedAt);
  const suggestions = live ? LIVE_SUGGESTIONS : IDLE_SUGGESTIONS;
  const lastPip = [...chat].reverse().find((m) => m.role === "pip");
  const statusLine = listening
    ? interim || "I'm listening…"
    : mood === "processing"
      ? "Thinking it through…"
      : lastPip?.text ?? (profile ? `Hi ${profile.name}. What are we getting ready for?` : "What are we getting ready for?");

  const submit = () => {
    const t = draft.trim();
    if (!t) return;
    setDraft("");
    void send(t, "text");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Stage */}
      <div className="relative flex items-start gap-3 px-5 pt-5">
        <div className="-ml-1 -mt-1 shrink-0">
          <BeeMascot state={mood} size={76} amplitude={amplitude} />
        </div>
        <div className="min-w-0 flex-1 pt-2">
          <p className="eyebrow flex items-center gap-2">
            Pip
            <span className="normal-case tracking-normal text-ink-4">
              {listening ? "listening" : mood === "processing" ? "thinking" : mood === "speaking" ? "speaking" : live ? "with you" : "here to help"}
            </span>
          </p>
          <AnimatePresence mode="wait">
            <motion.p
              key={statusLine}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25 }}
              className={`display mt-1 text-[24px] leading-[1.12] ${listening && !interim ? "text-ink-3" : "text-ink"}`}
              aria-live="polite"
            >
              {statusLine}
            </motion.p>
          </AnimatePresence>
        </div>
        <div className="flex shrink-0 gap-1">
          {chat.length > 0 && (
            <IconButton label="Clear conversation" variant="ghost" className="size-9" onClick={clearChat}>
              <RotateCcw className="size-4" />
            </IconButton>
          )}
          {onClose && (
            <IconButton label="Close" variant="ghost" className="size-9" onClick={onClose}>
              <X className="size-4.5" />
            </IconButton>
          )}
        </div>
      </div>

      {/* Thread */}
      <div ref={scroller} className="rail mt-3 min-h-0 flex-1 overflow-y-auto px-5 pb-4">
        {chat.length === 0 ? (
          <div className="pt-4">
            <p className="eyebrow mb-3">Try saying</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) =>
                s === PHOTO_CHIP ? (
                  <ImportPhotoButton key={s} label="Send Pip a photo of your schedule" className="inline-flex items-center gap-1.5 rounded-full bg-honey-soft px-3.5 py-2 text-[14px] font-semibold text-amber-ink transition hover:bg-honey hover:text-on-honey">
                    <ImagePlus className="size-4" /> Add my timetable from a photo
                  </ImportPhotoButton>
                ) : (
                  <button key={s} onClick={() => void send(s, "text")} className="rounded-full px-3.5 py-2 text-[14px] text-ink-2 ring-1 ring-line-strong transition hover:bg-ink/[0.04] hover:text-ink">
                    “{s}”
                  </button>
                ),
              )}
            </div>
          </div>
        ) : (
          <ol className="space-y-5">
            {chat.map((m) => (
              <Message key={m.id} m={m} />
            ))}
          </ol>
        )}
      </div>

      {/* Live suggestions as a quick rail */}
      {chat.length > 0 && (
        <div className="rail flex gap-2 overflow-x-auto px-5 pb-2">
          {suggestions.filter((x) => x !== PHOTO_CHIP).slice(0, 4).map((s) => (
            <button key={s} onClick={() => void send(s, "text")} className="shrink-0 rounded-full bg-ink/[0.05] px-3 py-1.5 text-[13px] text-ink-2 transition hover:bg-ink/[0.09]">
              {s}
            </button>
          ))}
        </div>
      )}

      <AnimatePresence>
        {notice && (
          <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mx-5 mb-2 rounded-2xl bg-clay/20 px-3 py-2 text-[13px] text-clay-ink">
            {notice}
          </motion.p>
        )}
      </AnimatePresence>

      {/* Composer: voice first, typing one tap away */}
      <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="surface-1 flex items-center gap-2 rounded-full p-1.5">
          <motion.button
            type="button"
            onClick={toggleListening}
            whileTap={{ scale: 0.92 }}
            aria-label={listening ? "Stop and send" : "Talk to Pip"}
            aria-pressed={listening}
            className={`relative flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-4 ${listening ? "bg-ink text-paper" : "btn-honey"}`}
          >
            {listening ? <VoiceWave amplitude={amplitude} active /> : <Mic className="size-5" />}
            <span className="text-[14px] font-semibold">{listening ? "Done" : typing ? "" : "Talk"}</span>
          </motion.button>
          <ImportPhotoButton label="Send Pip a photo (timetable, rota, schedule)" className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-ink/[0.05] hover:text-ink">
            <ImagePlus className="size-5" />
          </ImportPhotoButton>
          {typing ? (
            <form
              className="flex min-w-0 flex-1 items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <label htmlFor="pip-input" className="sr-only">
                Message Pip
              </label>
              <input
                id="pip-input"
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={live ? "e.g. 5 more minutes for hair" : "e.g. Dinner at 8, 20 min away"}
                className="h-11 min-w-0 flex-1 bg-transparent px-2 text-[15px] text-ink placeholder:text-ink-4 focus:outline-none"
                autoComplete="off"
              />
              <IconButton label="Send" variant="ink" className="size-10" type="submit" disabled={!draft.trim()}>
                <ArrowUp className="size-4.5" />
              </IconButton>
            </form>
          ) : (
            <button type="button" onClick={() => setTyping(true)} className="flex h-11 flex-1 items-center gap-2 rounded-full px-3 text-left text-[15px] text-ink-3 transition hover:text-ink">
              <Keyboard className="size-4.5" />
              Type instead
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Message({ m }: { m: ChatMessage }) {
  if (m.role === "user") {
    return (
      <motion.li initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-end gap-2">
        {m.images?.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- a local data-URL thumbnail
          <img key={i} src={src} alt="Photo you sent to Pip" className="max-h-44 max-w-[70%] rounded-2xl object-cover shadow-1 ring-1 ring-line" />
        ))}
        <p className="max-w-[85%] text-right text-[15px] leading-snug text-ink-2">
          <span className="mr-1.5 inline-block translate-y-[1px] text-ink-4">{m.via === "voice" ? <Mic className="inline size-3.5" /> : "—"}</span>
          {m.text}
        </p>
      </motion.li>
    );
  }
  return (
    <motion.li initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 26 }} className="space-y-2.5">
      <p className="flex gap-2 text-[15.5px] leading-snug text-ink">
        <span className="mt-[7px] size-2 shrink-0 rounded-full bg-honey ring-2 ring-honey-soft" aria-hidden />
        {m.text}
      </p>
      {m.cards?.map((c, i) => (
        <motion.div key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 + i * 0.1, type: "spring", stiffness: 220, damping: 26 }}>
          <CardView card={c} messageId={m.id} index={i} />
        </motion.div>
      ))}
    </motion.li>
  );
}

/** Mobile: Pip rises in a bottom sheet. Dismiss by dragging down, tapping outside or Esc. */
export function AssistantSheet() {
  const { panelOpen, closePanel } = usePip();
  const drag = useDragControls();
  useEffect(() => {
    if (!panelOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closePanel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelOpen, closePanel]);
  return (
    <AnimatePresence>
      {panelOpen && (
        <>
          <motion.div
            key="scrim"
            className="fixed inset-0 z-40 bg-scrim/30 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closePanel}
          />
          <motion.section
            key="sheet"
            role="dialog"
            aria-label="Talk to Pip"
            className="surface-3 fixed inset-x-0 bottom-0 z-50 flex h-[86dvh] flex-col rounded-t-[34px] lg:hidden"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 34 }}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) closePanel();
            }}
          >
            <div className="flex cursor-grab touch-none justify-center pb-1 pt-2.5" onPointerDown={(e) => drag.start(e)}>
              <span className="h-1.5 w-10 rounded-full bg-ink/15" />
            </div>
            <AssistantSurface onClose={closePanel} />
          </motion.section>
        </>
      )}
    </AnimatePresence>
  );
}
