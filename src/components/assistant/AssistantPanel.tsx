"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { AnimatePresence, motion, useDragControls, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowUp, Camera, History, ImagePlus, Keyboard, MessageCircle, Mic, Shirt, SquarePen, Trash2, X } from "lucide-react";
import { deleteChat, newChat, openChat } from "@/lib/actions";
import { agoBg, g, tr } from "@/lib/i18n";
import { imageFromTransfer } from "@/lib/image";
import { useApp, useNow } from "@/lib/store";
import type { ChatMessage } from "@/lib/types";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { IconButton } from "@/components/ui/Button";
import { CardView } from "./Cards";
import { usePip } from "./PipProvider";
import { VoiceWave } from "./VoiceControl";
import { PhotoButton } from "./ImportPhoto";

/** Stand in for the photo chips in the suggestion list. */
const LOOK_CHIP = "photo:look";
const SHOW_CHIP = "photo:any";
const IDLE_SUGGESTIONS = () => ([tr("Вечеря в 20:00 довечера", "Dinner at 20:00 tonight"), LOOK_CHIP, tr("Работа утре в 9, 25 мин път", "Work tomorrow at 9, 25 min travel"), SHOW_CHIP, tr("Колко време ми отнема косата?", "How long does my hair take?"), tr("Винаги първо пия кафе", "I always have coffee first"), tr("Идеи за тоалет за среща", "Outfit ideas for a date")]);
const isPhotoChip = (s: string) => s.startsWith("photo:");

/** Pip's stage: the mascot leads, structured cards follow, input is voice-first. */
export function AssistantSurface({ onClose }: { onClose?: () => void }) {
  const { chat, chatHistory, session, profile } = useApp();
  const { mood, amplitude, listening, interim, send, attachImage, attachment, removeAttachment, toggleListening, notice } = usePip();
  /** Photos wait in the composer; the draft stays so it can go with them. */
  const photoNote = () => {
    setShowHistory(false);
    return {};
  };
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [dragging, setDragging] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();
  const gender = profile?.gender;
  const liveSuggestions = [tr("Още 5 минути", "5 more minutes"), tr("Пропусни грима", "Skip make-up"), tr("Ще успея ли?", "Will I make it?"), g(gender, tr("Готова съм", "I'm ready"), tr("Готов съм", "I'm ready")), tr("Как изглеждам?", "How do I look?"), tr("Закъснявам", "I'm running late")];

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [chat.length, interim, reduce, showHistory]);

  useEffect(() => {
    if (typing) inputRef.current?.focus();
  }, [typing]);

  // A new attachment opens the keyboard so a note can be added before sending.
  useEffect(() => {
    if (!attachment) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTyping(true);
    setShowHistory(false);
    inputRef.current?.focus();
  }, [attachment]);

  const live = Boolean(session && !session.completedAt);
  const suggestions = live ? liveSuggestions : IDLE_SUGGESTIONS();
  const lastPip = [...chat].reverse().find((m) => m.role === "pip");
  const statusLine = showHistory
    ? tr("Предишни разговори", "Earlier chats")
    : listening
      ? interim || tr("Слушам те…", "Listening…")
      : mood === "processing"
        ? tr("Мисля…", "Thinking…")
        : lastPip?.text ?? (profile ? tr(`Здравей, ${profile.name}! За какво се приготвяме?`, `Hi, ${profile.name}! What are we getting ready for?`) : tr("За какво се приготвяме?", "What are we getting ready for?"));

  const submit = () => {
    const t = draft.trim();
    if (!t && !attachment) return;
    setDraft("");
    void send(t, "text");
  };

  // Photos can be dropped on the panel or pasted (Ctrl+V), as well as picked with the button.
  const onDragOver = (e: DragEvent) => {
    if (![...e.dataTransfer.types].includes("Files")) return;
    e.preventDefault();
    setDragging(true);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = imageFromTransfer(e.dataTransfer);
    if (file) void attachImage(file, photoNote());
  };

  return (
    <div
      className="relative flex h-full min-h-0 flex-col"
      onDragOver={onDragOver}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
      onPaste={(e) => {
        const file = imageFromTransfer(e.clipboardData);
        if (file) {
          e.preventDefault();
          void attachImage(file, photoNote());
        }
      }}
    >
      <AnimatePresence>
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-3 z-10 flex flex-col items-center justify-center gap-2 rounded-[28px] border-2 border-dashed border-honey bg-card/90 text-center"
          >
            <ImagePlus className="size-8 text-amber-ink" />
            <p className="display text-[20px] text-ink">{tr("Пусни снимката тук", "Drop the photo here")}</p>
            <p className="text-[14px] text-ink-2">{tr("Тоалет, график, покана — Биби ще погледне и ще помогне.", "Outfit, schedule, invitation — Bibi will take a look and help.")}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stage */}
      <div className="relative flex items-start gap-3 px-5 pt-5">
        <div className="-ml-1 -mt-1 shrink-0">
          <BeeMascot state={mood} size={76} amplitude={amplitude} />
        </div>
        <div className="min-w-0 flex-1 pt-2">
          <p className="eyebrow flex items-center gap-2">
            {tr("Биби", "Bibi")}
            <span className="normal-case tracking-normal text-ink-4">
              {listening ? tr("слуша", "listening") : mood === "processing" ? tr("мисли", "thinking") : mood === "speaking" ? tr("говори", "speaking") : live ? tr("до теб", "with you") : tr("тук е, за да помогне", "here to help")}
            </span>
          </p>
          <AnimatePresence mode="wait">
            <motion.p
              key={statusLine}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25 }}
              className={`display mt-1 line-clamp-4 text-[22px] leading-[1.15] ${listening && !interim ? "text-ink-3" : "text-ink"}`}
              aria-live="polite"
            >
              {statusLine}
            </motion.p>
          </AnimatePresence>
        </div>
        <div className="flex shrink-0 gap-1">
          <IconButton
            label={showHistory ? tr("Обратно към разговора", "Back to the chat") : tr("История на разговорите", "Chat history")}
            variant="ghost"
            className="size-9"
            aria-pressed={showHistory}
            onClick={() => setShowHistory((v) => !v)}
          >
            {showHistory ? <ArrowLeft className="size-4" /> : <History className="size-4" />}
          </IconButton>
          {chat.length > 0 && !showHistory && (
            <IconButton label={tr("Нов разговор", "New chat")} variant="ghost" className="size-9" onClick={newChat}>
              <SquarePen className="size-4" />
            </IconButton>
          )}
          {onClose && (
            <IconButton label={tr("Затвори", "Close")} variant="ghost" className="size-9" onClick={onClose}>
              <X className="size-4.5" />
            </IconButton>
          )}
        </div>
      </div>

      {/* Thread, or the list of earlier chats */}
      <div ref={scroller} className="rail mt-3 min-h-0 flex-1 overflow-y-auto px-5 pb-4">
        {showHistory ? (
          <ChatHistoryList
            onOpen={(id) => {
              openChat(id);
              setShowHistory(false);
            }}
            onNew={() => {
              newChat();
              setShowHistory(false);
            }}
            hasCurrent={chat.length > 0}
            count={chatHistory.length}
          />
        ) : chat.length === 0 ? (
          <div className="pt-4">
            <p className="eyebrow mb-3">{tr("Опитай да кажеш", "Try saying")}</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) =>
                isPhotoChip(s) ? (
                  <PhotoButton
                    key={s}
                    request={s === LOOK_CHIP ? { purpose: "look", asked: tr("тоалета ти", "your outfit") } : undefined}
                    label={s === LOOK_CHIP ? tr("Покажи на Биби тоалета си", "Show Bibi your outfit") : tr("Покажи на Биби снимка", "Show Bibi a photo")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-honey-soft px-3.5 py-2 text-[14px] font-semibold text-amber-ink transition hover:bg-honey hover:text-on-honey"
                  >
                    {s === LOOK_CHIP ? <Shirt className="size-4" /> : <Camera className="size-4" />}
                    {s === LOOK_CHIP ? tr("Как ми стои тоалетът?", "How does my outfit look?") : tr("Покажи ми нещо", "Show me something")}
                  </PhotoButton>
                ) : (
                  <button key={s} onClick={() => void send(s, "text")} className="rounded-full px-3.5 py-2 text-[14px] text-ink-2 ring-1 ring-line-strong transition hover:bg-ink/[0.04] hover:text-ink">
                    „{s}“
                  </button>
                ),
              )}
            </div>
            <p className="mt-4 text-[13px] text-ink-3">{tr("Покажи ми каквото искаш: тоалет, график, покана, хладилника. Снимай, пусни снимка тук или я постави с Ctrl+V, после добави въпрос и изпрати.", "Show me anything: an outfit, a schedule, an invitation, your fridge. Take a photo, drop one here or paste it with Ctrl+V, then add a question and send.")}</p>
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
      {chat.length > 0 && !showHistory && (
        <div className="rail flex gap-2 overflow-x-auto px-5 pb-2">
          {suggestions.filter((x) => !isPhotoChip(x)).slice(0, 4).map((s) => (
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
        <AnimatePresence>
          {attachment && (
            <motion.div
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-2 flex items-center gap-3 rounded-[20px] bg-ink/[0.04] p-2 pr-3 ring-1 ring-inset ring-line"
            >
              <span className="relative shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local data-URL thumbnail */}
                <img src={attachment.thumb} alt={tr("Прикачена снимка", "Attached photo")} className="size-14 rounded-2xl object-cover ring-1 ring-line" />
                <button
                  type="button"
                  onClick={removeAttachment}
                  aria-label={tr("Махни снимката", "Remove photo")}
                  title={tr("Махни снимката", "Remove photo")}
                  className="absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full bg-ink text-paper shadow-1"
                >
                  <X className="size-3.5" />
                </button>
              </span>
              <p className="min-w-0 flex-1 text-[13px] leading-snug text-ink-2">
                {attachment.req.asked ? tr(`Снимка: ${attachment.req.asked}. `, `Photo: ${attachment.req.asked}. `) : ""}
                {tr("Добави въпрос или бележка и изпрати, или просто натисни „Изпрати“.", "Add a question or note and send, or just press Send.")}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="surface-1 flex items-center gap-2 rounded-full p-1.5">
          <motion.button
            type="button"
            onClick={() => {
              setShowHistory(false);
              toggleListening();
            }}
            whileTap={{ scale: 0.92 }}
            aria-label={listening ? tr("Спри и изпрати", "Stop and send") : tr("Говори с Биби", "Talk to Bibi")}
            aria-pressed={listening}
            className={`relative flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-4 ${listening ? "bg-ink text-paper" : "btn-honey"}`}
          >
            {listening ? <VoiceWave amplitude={amplitude} active /> : <Mic className="size-5" />}
            <span className="text-[14px] font-semibold">{listening ? tr("Готово", "Done") : typing ? "" : tr("Говори", "Talk")}</span>
          </motion.button>
          <PhotoButton label={tr("Снимай за Биби", "Take a photo for Bibi")} request={photoNote} className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-ink/[0.05] hover:text-ink">
            <Camera className="size-5" />
          </PhotoButton>
          {!typing && (
            <PhotoButton mode="pick" label={tr("Избери снимка за Биби", "Choose a photo for Bibi")} request={photoNote} className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-ink/[0.05] hover:text-ink">
              <ImagePlus className="size-5" />
            </PhotoButton>
          )}
          {typing ? (
            <form
              className="flex min-w-0 flex-1 items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                setShowHistory(false);
                submit();
              }}
            >
              <label htmlFor="pip-input" className="sr-only">
                {tr("Съобщение до Биби", "Message to Bibi")}
              </label>
              <input
                id="pip-input"
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={attachment ? tr("Попитай нещо за снимката…", "Ask something about the photo…") : live ? tr("напр. още 5 минути за косата", "e.g. 5 more minutes for hair") : tr("напр. вечеря в 20:00, 20 мин път", "e.g. dinner at 20:00, 20 min travel")}
                className="h-11 min-w-0 flex-1 bg-transparent px-2 text-[15px] text-ink placeholder:text-ink-4 focus:outline-none"
                autoComplete="off"
              />
              <IconButton label={tr("Изпрати", "Send")} variant="ink" className="size-10" type="submit" disabled={!draft.trim() && !attachment}>
                <ArrowUp className="size-4.5" />
              </IconButton>
            </form>
          ) : (
            <button type="button" onClick={() => setTyping(true)} className="flex h-11 flex-1 items-center gap-2 rounded-full px-3 text-left text-[15px] text-ink-3 transition hover:text-ink">
              <Keyboard className="size-4.5" />
              {tr("Пиши", "Type")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Earlier conversations, newest first. Opening one puts the current chat into history. */
function ChatHistoryList({ onOpen, onNew, hasCurrent, count }: { onOpen: (id: string) => void; onNew: () => void; hasCurrent: boolean; count: number }) {
  const { chatHistory } = useApp();
  const now = useNow();
  return (
    <div className="pt-1">
      <button
        onClick={onNew}
        className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left text-[15px] font-semibold text-ink ring-1 ring-inset ring-line-strong transition hover:bg-ink/[0.04]"
      >
        <SquarePen className="size-4.5 text-amber-ink" />
        {hasCurrent ? tr("Започни нов разговор", "Start a new chat") : tr("Нов разговор", "New chat")}
      </button>
      {count === 0 ? (
        <p className="mt-6 text-center text-[14px] text-ink-3">{tr("Още няма запазени разговори. Когато започнеш нов, предишният ще се появи тук.", "No saved chats yet. When you start a new one, the previous one appears here.")}</p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {chatHistory.map((t) => (
            <li key={t.id} className="group flex items-center gap-1 rounded-2xl transition hover:bg-ink/[0.04]">
              <button onClick={() => onOpen(t.id)} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left">
                <MessageCircle className="size-4.5 shrink-0 text-ink-3" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-ink">{t.title}</span>
                  <span className="block text-[12.5px] text-ink-3">
                    {now ? agoBg(t.updatedAt, now) : ""} · {t.messages.length} {tr("съобщения", "messages")}
                  </span>
                </span>
              </button>
              <IconButton label={tr(`Изтрий „${t.title}“`, `Delete “${t.title}”`)} variant="ghost" className="mr-1 size-9 opacity-70 hover:opacity-100" onClick={() => deleteChat(t.id)}>
                <Trash2 className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Message({ m }: { m: ChatMessage }) {
  if (m.role === "user") {
    return (
      <motion.li initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-end gap-2">
        {m.images?.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- a local data-URL thumbnail
          <img key={i} src={src} alt={tr("Снимка, която изпрати на Биби", "Photo you sent to Bibi")} className="max-h-44 max-w-[70%] rounded-2xl object-cover shadow-1 ring-1 ring-line" />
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
            aria-label={tr("Говори с Биби", "Talk to Bibi")}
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
