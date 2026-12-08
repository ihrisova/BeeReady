"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Camera, Mic, X } from "lucide-react";
import { usePip } from "@/components/assistant/PipProvider";
import { PipButton } from "@/components/assistant/VoiceControl";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { CircularSchedule } from "@/components/schedule/CircularSchedule";
import { ActivityCompletionControl, CompletionButtons, CountdownTimer, UpNext } from "@/components/schedule/LiveParts";
import { ScheduleComparison } from "@/components/schedule/ScheduleComparison";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { abandonSession, completeStep, finishSession, updateSession } from "@/lib/actions";
import { project, rebalance, resizeActivity, skipActivity } from "@/lib/scheduler";
import { useRequireAuth } from "@/components/shell/useRequireAuth";
import { StepIdeas } from "@/components/inspiration/Ideas";
import { useApp, useNow } from "@/lib/store";
import { clockParts, MIN, relativeDay } from "@/lib/time";
import type { ActivityKind, RiskLevel, ScheduleChange } from "@/lib/types";
import { g, tr } from "@/lib/i18n";

const STALE_AFTER = 3 * 60 * MIN;
/** Steps where Bibi offers to look at the result. */
const LOOK_STEPS = (): Partial<Record<ActivityKind, string>> => ({ outfit: tr("тоалета ти", "your outfit"), hair: tr("косата ти", "your hair"), makeup: tr("грима ти", "your make-up"), nails: tr("ноктите ти", "your nails") });

export default function LiveRoutine() {
  useRequireAuth();
  const { hydrated, session, chat, profile } = useApp();
  const now = useNow();
  const router = useRouter();
  const pip = usePip();
  const { say, setAmbientMood } = pip;
  const [announcement, setAnnouncement] = useState<{ text: string; at: number } | null>(null);
  const announce = useCallback(
    (text: string, mood?: Parameters<typeof say>[1]) => {
      setAnnouncement({ text, at: Date.now() });
      void say(text, mood);
    },
    [say],
  );
  const [highlight, setHighlight] = useState<string[]>([]);
  const [ribbon, setRibbon] = useState<ScheduleChange | null>(null);
  const [expanded, setExpanded] = useState(false);
  const seenChanges = useRef<number | null>(null);
  const lastActive = useRef<string | null>(null);
  const warned = useRef<Set<string>>(new Set());
  const leaving = useRef(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  useEffect(() => {
    if (hydrated && !session && !leaving.current) router.replace("/today");
  }, [hydrated, session, router]);

  // Keep the screen awake while getting ready.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release();
  }, []);

  const p = session && now ? project(session, now) : null;
  const done = Boolean(session?.completedAt);
  // A routine whose leave time passed hours ago was left running; don't nag about it.
  const stale = Boolean(session && now && !done && now - session.leaveAt > STALE_AFTER);

  // Pip's ambient expression follows the plan's health.
  useEffect(() => {
    setAmbientMood(done ? "success" : stale ? "sleeping" : p?.risk === "late" ? "concern" : null);
    return () => setAmbientMood(null);
  }, [done, stale, p?.risk, setAmbientMood]);

  // Surface every schedule change: glow the arcs that moved and explain why.
  useEffect(() => {
    if (!session) return;
    const n = session.changes.length;
    if (seenChanges.current === null) {
      seenChanges.current = n;
      return;
    }
    if (n > seenChanges.current) {
      const c = session.changes[n - 1];
      seenChanges.current = n;
      setRibbon(c);
      setExpanded(false);
      setHighlight(c.deltas.map((d) => d.activityId));
      const t1 = setTimeout(() => setHighlight([]), 2600);
      const t2 = setTimeout(() => setRibbon((r) => (r?.id === c.id ? null : r)), 9000);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [session]);

  // Spoken guidance at the moments that matter.
  const active = session?.activities.find((a) => a.status === "active");
  useEffect(() => {
    if (!session || done || stale) return;
    if (lastActive.current && active && lastActive.current !== active.id) {
      const look = LOOK_STEPS()[active.kind];
      announce(
        tr(
          `Следва: ${active.label.toLowerCase()}, ${active.minutes} минути.${look ? ` Покажи ми ${look}, когато си ${g(profile?.gender, "готова", "готов")}.` : ""}`,
          `Next: ${active.label.toLowerCase()}, ${active.minutes} minutes.${look ? ` Show me ${look} when you're ready.` : ""}`,
        ),
      );
    }
    lastActive.current = active?.id ?? null;
  }, [active?.id, active, session, done, stale, announce, profile?.gender]);

  useEffect(() => {
    if (!active || !p || done || stale) return;
    if (p.currentOverMs > 0 && !warned.current.has(active.id)) {
      warned.current.add(active.id);
      announce(tr(`Времето за ${active.label.toLowerCase()} изтече. Приключи, когато можеш.`, `Time for ${active.label.toLowerCase()} is up. Finish when you can.`), "concern");
    }
  }, [active, p, done, stale, announce]);

  useEffect(() => {
    if (done) {
      const line = p && p.slackMinutes >= 0 ? tr(`${g(profile?.gender, "Готова", "Готов")} си — остават ${Math.round(Math.max(0, (session!.leaveAt - (session!.completedAt ?? now)) / MIN))} минути резерва.`, `You're ready — ${Math.round(Math.max(0, (session!.leaveAt - (session!.completedAt ?? now)) / MIN))} minutes to spare.`) : tr(`${g(profile?.gender, "Готова", "Готов")} си. Хайде, тръгвай!`, `You're ready. Off you go!`);
      // The overlay already shows this, so speak it without a caption.
      void say(line, "success");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  if (!session || !now || !p) return <div className="min-h-dvh" />;

  // Large caption: whichever is newer — an announcement, or Pip's reply to a voice command.
  const lastMsg = chat[chat.length - 1];
  const reply = lastMsg?.role === "pip" ? { text: lastMsg.text, at: lastMsg.at } : null;
  const latest = [announcement, reply].filter(Boolean).sort((a, b) => b!.at - a!.at)[0];
  const caption = latest && now - latest.at < 7000 ? latest.text : null;

  const upcoming = session.activities.filter((a) => a.status === "upcoming");
  const nextStart = active?.startedAt ? Math.max(now, active.startedAt + active.minutes * MIN) : now;
  const leaveIn = session.leaveAt - now;
  const minutesLate = leaveIn < 0 ? Math.round(-leaveIn / MIN) : 0;
  const finish = clockParts(p.finishAt);
  const leave = clockParts(session.leaveAt);

  const onDone = () => completeStep();
  const onMore = () => {
    if (!active) return;
    let next = resizeActivity(session, active.id, active.minutes + 5, Date.now(), tr(`Поиска още 5 минути за ${active.label.toLowerCase()}.`, `You asked for 5 more minutes for ${active.label.toLowerCase()}.`));
    const r = rebalance(next, Date.now(), tr(`За да има място, съкратих следващите стъпки.`, `To make room, I shortened the next steps.`));
    if (r) {
      const own = next.changes[next.changes.length - 1];
      r.change.deltas = [...own.deltas, ...r.change.deltas];
      r.change.summary = tr(`${active.label} +5 мин`, `${active.label} +5 min`);
      r.change.reason = tr(`Съкратих ${r.change.deltas.length - 1 === 1 ? r.change.deltas[1].label.toLowerCase() : "следващите стъпки"}, за да излезеш навреме.`, `I shortened ${r.change.deltas.length - 1 === 1 ? r.change.deltas[1].label.toLowerCase() : "the next steps"} so you leave on time.`);
      next = { ...r.session, changes: [...next.changes.slice(0, -1), r.change] };
    }
    updateSession(next);
  };
  const onSkip = () => active && updateSession(skipActivity(session, active.id, Date.now()));

  return (
    <div className="relative mx-auto flex min-h-dvh max-w-[1320px] flex-col px-5 pb-8 pt-4 sm:px-8 lg:px-12">
      {/* Top bar */}
      <header className="flex items-center gap-3">
        <Link href="/today" aria-label={tr("Обратно към Днес", "Back to Today")} className="surface-1 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-paper-2">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">{tr("Приготвяш се за", "Getting ready for")}</p>
          <p className="truncate font-display text-[20px] font-bold leading-tight tracking-[-0.02em]">{session.title}</p>
        </div>
        <StatusPill level={p.risk} slackMinutes={p.slackMinutes} />
        <IconButton label={tr("Край на рутината", "End routine")} variant="ghost" onClick={() => setConfirmEnd(true)}>
          <X className="size-5" />
        </IconButton>
      </header>

      {/* Change ribbon — what changed, and why */}
      <div className="relative z-20 mt-3 min-h-0">
        <AnimatePresence>
          {ribbon && (
            <motion.button
              key={ribbon.id}
              layout
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              onClick={() => setExpanded((e) => !e)}
              className="surface-2 mx-auto block w-full max-w-[560px] rounded-[26px] px-5 py-3.5 text-left"
            >
              {expanded ? (
                <ScheduleComparison change={ribbon} />
              ) : (
                <span className="flex items-center gap-3">
                  <span className="size-2.5 shrink-0 rounded-full bg-honey ring-2 ring-honey-soft" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{ribbon.summary}</span>
                    <span className="block truncate text-[13px] text-ink-2">{ribbon.reason}</span>
                  </span>
                  <span className="text-[12px] font-semibold text-ink-3">{tr("Детайли", "Details")}</span>
                </span>
              )}
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <div className="grid flex-1 items-start gap-8 pt-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-14 lg:pt-8">
        {/* The dial */}
        <section className="mx-auto w-full max-w-[min(86vw,52vh,520px)] lg:sticky lg:top-8 lg:max-w-[min(40vw,74vh,580px)]">
          <CircularSchedule session={session} now={now} highlight={highlight}>
            <div className="flex w-[64%] flex-col items-center text-center">
              <p className={`text-[3.4cqw] font-bold uppercase tracking-[0.14em] ${minutesLate > 0 ? "text-clay-ink" : "text-ink-3"}`}>{minutesLate > 0 ? tr("Време е да тръгваш", "Time to leave") : tr("Тръгваш след", "Leaving in")}</p>
              {minutesLate > 0 ? (
                <p className="mt-[1.5cqw] font-display text-[13cqw] font-bold leading-none tracking-[-0.04em] text-clay-ink">
                  {minutesLate >= 60 ? tr(`${Math.floor(minutesLate / 60)} ч ${minutesLate % 60} мин`, `${Math.floor(minutesLate / 60)} h ${minutesLate % 60} min`) : tr(`${minutesLate} мин`, `${minutesLate} min`)}
                  <span className="mt-[1cqw] block text-[3.6cqw] font-semibold tracking-normal">{tr("след часа за тръгване", "past leaving time")}</span>
                </p>
              ) : (
                <CountdownTimer ms={leaveIn} className={`mt-[1cqw] font-display font-bold leading-none tracking-[-0.03em] ${leaveIn >= 3600_000 ? "text-[12.5cqw]" : "text-[15cqw]"}`} />
              )}
              <div className="mt-[3cqw] flex items-center gap-[2cqw] text-[3.4cqw]">
                <span className="rounded-full bg-paper-2 px-[2.4cqw] py-[0.8cqw] text-ink-2">
                  {tr("Готовност", "Ready")} <b className="tabular font-semibold text-ink">{finish.time}{finish.period}</b>
                </span>
                <span className="rounded-full bg-paper-2 px-[2.4cqw] py-[0.8cqw] text-ink-2">
                  {tr("Тръгване", "Leave")} <b className="tabular font-semibold text-ink">{leave.time}{leave.period}</b>
                </span>
              </div>
              <div className="mt-[3cqw] flex w-[70%] items-center gap-[2cqw]">
                <span className="h-[1.4cqw] flex-1 overflow-hidden rounded-full bg-ink/[0.08]">
                  <span className="block h-full rounded-full bg-honey" style={{ width: `${Math.round(p.progress * 100)}%` }} />
                </span>
                <span className="tabular text-[3cqw] font-semibold text-ink-3">{Math.round(p.progress * 100)}%</span>
              </div>
            </div>
          </CircularSchedule>
          {/* Desktop: Pip lives under the dial — tap or hold to talk */}
          <div className="mt-6 hidden flex-col items-center gap-1.5 lg:flex">
            <div className="surface-2 rounded-full p-1.5">
              <PipButton size={96} label={tr("Говори с Биби за тази рутина — натисни или задръж", "Talk to Bibi about this routine — tap or hold")} />
            </div>
            <span className="eyebrow flex items-center gap-1">
              <Mic className="size-3" /> {pip.listening ? tr("Слуша", "Listening") : tr("Натисни или задръж, за да говориш", "Tap or hold to talk")}
            </span>
          </div>
        </section>

        {/* Now, ideas, next */}
        <section className="space-y-5 pb-32 lg:pb-12">
          {active ? (
            <div className="surface-2 rounded-[28px] p-5 sm:p-7">
              <ActivityCompletionControl activity={active} now={now} next={upcoming[0]} onDone={onDone} onMore={onMore} onSkip={onSkip} />
              {LOOK_STEPS()[active.kind] && (
                <button
                  type="button"
                  onClick={() => pip.openCamera({ purpose: "look", asked: LOOK_STEPS()[active.kind] })}
                  className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-honey-soft px-4 text-[14.5px] font-semibold text-amber-ink transition hover:bg-honey hover:text-on-honey"
                >
                  <Camera className="size-4.5" /> {tr("Покажи на Биби", "Show Bibi")}
                </button>
              )}
            </div>
          ) : (
            !done && <p className="display text-[40px]">{tr("Почти готово…", "Almost done…")}</p>
          )}

          {active && (
            <StepIdeas
              key={active.id}
              compact
              className="surface-1 rounded-[24px] p-5"
              input={{ kind: active.kind, label: active.label, occasion: session.occasion, eventTitle: session.title, minutes: active.minutes }}
            />
          )}

          <div className="surface-1 rounded-[24px] p-5">
            <p className="eyebrow mb-1">{tr("Следват", "Up next")}</p>
            <UpNext items={upcoming} startFrom={nextStart} leaveAt={session.leaveAt} />
          </div>
        </section>
      </div>

      {/* Pip's caption — large enough to read from the mirror */}
      <div className="pointer-events-none fixed inset-x-4 bottom-[104px] z-30 flex justify-end sm:inset-x-8 lg:bottom-8">
        <AnimatePresence>
          {(caption || pip.listening) && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6 }}
              className="surface-3 pointer-events-auto max-w-[min(100%,400px)] rounded-[26px] rounded-bl-[8px] px-5 py-3.5"
              aria-live="polite"
            >
              <p className="display text-[22px] leading-snug">{pip.listening ? pip.interim || tr("Слушам…", "Listening…") : caption}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Phone: one thumb-height bar with Pip and the step controls */}
      <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
        <div className="surface-2 flex items-center gap-2 rounded-full p-1.5">
          <div className="-my-2 mr-1 flex w-[70px] shrink-0 justify-center">
            <PipButton size={64} label={tr("Говори с Биби за тази рутина — натисни или задръж", "Talk to Bibi about this routine — tap or hold")} />
          </div>
          <div className="min-w-0 flex-1">
            {active ? (
              <CompletionButtons activity={active} next={upcoming[0]} onDone={onDone} onMore={onMore} onSkip={onSkip} compact />
            ) : (
              <p className="px-3 text-[15px] font-medium text-ink-2">{pip.listening ? tr("Слушам…", "Listening…") : tr("Натисни Биби, за да говориш", "Tap Bibi to talk")}</p>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmEnd}
        title={tr("Да приключим ли рутината?", "End the routine?")}
        body={tr("Няма да се запази в историята и Биби няма да се учи от нея.", "It won't be saved to your history and Bibi won't learn from it.")}
        confirmLabel={tr("Приключи рутината", "End routine")}
        onCancel={() => setConfirmEnd(false)}
        onConfirm={() => {
          leaving.current = true;
          setConfirmEnd(false);
          abandonSession();
          router.push("/today");
        }}
      />

      {/* A routine left running from earlier: don't pretend it's live */}
      <AnimatePresence>
        {stale && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-40 flex items-center justify-center bg-paper/92 px-6">
            <motion.div initial={{ y: 24 }} animate={{ y: 0 }} className="surface-3 w-full max-w-[440px] rounded-[32px] px-7 pb-7 pt-3 text-center">
              <div className="flex justify-center">
                <BeeMascot state="sleeping" size={140} />
              </div>
              <h2 className="display text-[32px] leading-tight">{tr("Тази рутина е от по-рано", "This routine is from earlier")}</h2>
              <p className="mt-2 text-[15.5px] text-ink-2">
                {tr("Приготвяше се за", "You were getting ready for")} {session.title.toLowerCase()}, {tr("с тръгване", "leaving")} {relativeDay(session.leaveAt, now).toLowerCase()} {tr("в", "at")} {leave.time}
                {leave.period}. {tr("Искаш ли да запазиш направеното, или да го оставим?", "Do you want to save what you did, or let it go?")}
              </p>
              <div className="mt-6 flex flex-col gap-2">
                <Button
                  variant="honey"
                  size="lg"
                  onClick={() => {
                    leaving.current = true;
                    finishSession();
                    router.push("/history");
                  }}
                >
                  {tr("Запази в историята", "Save to history")}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    leaving.current = true;
                    abandonSession();
                    router.push("/today");
                  }}
                >
                  {tr("Откажи", "Discard")}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ready! */}
      <AnimatePresence>
        {done && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-40 flex items-center justify-center bg-honey-soft/85 px-6 dark:bg-paper/85">
            <motion.div initial={{ y: 30, scale: 0.95 }} animate={{ y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 22 }} className="surface-3 w-full max-w-[460px] rounded-[40px] px-8 pb-8 pt-4 text-center">
              <div className="flex justify-center">
                <BeeMascot state="success" size={170} />
              </div>
              <h2 className="display text-[44px] leading-none">{tr(`${g(profile?.gender, "Готова", "Готов")} си.`, "You're ready.")}</h2>
              <p className="mt-3 text-[17px] text-ink-2">
                {session.completedAt && session.completedAt <= session.leaveAt
                  ? tr(`Остават ${Math.round((session.leaveAt - session.completedAt) / MIN)} минути резерва. Приятно прекарване!`, `${Math.round((session.leaveAt - session.completedAt) / MIN)} minutes to spare. Have a lovely time!`)
                  : tr("Хайде, тръгвай — ще се поуча от днес, за да е утрешният план по-точен.", "Off you go — I'll learn from today so tomorrow's plan is more accurate.")}
              </p>
              <Button
                variant="honey"
                size="lg"
                className="mt-7 w-full"
                onClick={() => {
                  leaving.current = true;
                  finishSession();
                  router.push("/history");
                }}
              >
                {tr("Запази и виж как мина", "Save and see how it went")}
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const STATUS = (): Record<RiskLevel, { label: string; cls: string }> => ({
  calm: { label: tr("В график", "On schedule"), cls: "bg-sage/35 text-sage-ink" },
  tight: { label: tr("На косъм", "Tight"), cls: "bg-honey-soft text-amber-ink" },
  late: { label: tr("Закъсняваш", "Running late"), cls: "bg-clay/30 text-clay-ink" },
});

/** One calm status pill in the header (replaces the duplicated gauges). */
function StatusPill({ level, slackMinutes }: { level: RiskLevel; slackMinutes: number }) {
  const s = STATUS()[level];
  const m = Math.round(Math.abs(slackMinutes));
  const detail = slackMinutes >= 0 ? `${m} min spare` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m over` : `${m} min over`;
  return (
    <span role="status" aria-live="polite" className={`hidden items-center gap-2 rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold sm:inline-flex ${s.cls}`}>
      <span className="size-2 rounded-full bg-current" />
      {s.label}
      <span className="tabular font-medium opacity-75">· {detail}</span>
    </span>
  );
}

