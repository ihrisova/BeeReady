"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, DoorOpen, Plus, SkipForward } from "lucide-react";
import { KIND } from "@/lib/activities";
import { clockParts, countdownParts, fmtElapsed, MIN } from "@/lib/time";
import type { SessionActivity } from "@/lib/types";
import { tr } from "@/lib/i18n";

/** Countdown with digits that roll as they change. Tabular so nothing jitters. */
export function CountdownTimer({ ms, className = "" }: { ms: number; className?: string }) {
  const c = countdownParts(ms);
  const digits = `${c.h > 0 ? `${c.h}:` : ""}${c.m}:${c.s}`;
  return (
    <span className={`tabular inline-flex items-baseline ${className}`} aria-label={tr(
        `${c.sign ? "Просрочено с" : ""} ${c.h ? `${c.h} часа` : ""} ${parseInt(c.m, 10)} минути ${parseInt(c.s, 10)} секунди`,
        `${c.sign ? "Over by" : ""} ${c.h ? `${c.h} hours` : ""} ${parseInt(c.m, 10)} minutes ${parseInt(c.s, 10)} seconds`,
      )}>
      {c.sign && <span className="mr-[0.04em] opacity-70">+</span>}
      {digits.split("").map((ch, i) => (
        <span key={i} className="relative inline-block overflow-hidden" style={{ width: ch === ":" ? "0.3em" : "0.64em", textAlign: "center" }}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={ch + i}
              initial={{ y: "-60%", opacity: 0 }}
              animate={{ y: 0, opacity: ch === ":" ? 0.45 : 1 }}
              exit={{ y: "60%", opacity: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className="inline-block"
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

/**
 * The current step and its controls, sized to be hit from arm's length
 * with damp hands or a mascara wand in the other.
 */
export function ActivityCompletionControl({
  activity,
  now,
  next,
  onDone,
  onMore,
  onSkip,
}: {
  activity: SessionActivity;
  now: number;
  next?: SessionActivity;
  onDone: () => void;
  onMore: () => void;
  onSkip: () => void;
}) {
  const elapsed = activity.startedAt ? now - activity.startedAt : 0;
  const planned = activity.minutes * MIN;
  const over = elapsed > planned;
  const pct = Math.min(1, elapsed / planned);
  return (
    <div>
      <p className="eyebrow flex items-center gap-2">
        <span className="size-2 rounded-full" style={{ background: KIND[activity.kind].color }} />
        {tr("Сега", "Now")}
      </p>
      <AnimatePresence mode="wait">
        <motion.h2 key={activity.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="display mt-1 text-[44px] leading-none sm:text-[56px]">
          {activity.label}
        </motion.h2>
      </AnimatePresence>
      <div className="mt-4 flex items-center gap-3">
        <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-ink/[0.08]">
          <motion.span className="absolute inset-y-0 left-0 rounded-full" style={{ background: over ? "var(--clay)" : "var(--honey)" }} animate={{ width: `${pct * 100}%` }} transition={{ ease: "linear", duration: 0.9 }} />
        </span>
        <span className={`tabular text-[17px] font-semibold ${over ? "text-clay-ink" : "text-ink"}`}>
          {fmtElapsed(elapsed)}
          <span className="font-normal text-ink-3"> / {activity.minutes}:00</span>
        </span>
      </div>
      {over && <p className="mt-2 text-[14px] text-clay-ink">{tr("Малко над времето — без стрес. Натисни „Готово“, когато приключиш, и ще преразпределя.", "A little over time — no stress. Tap “Done” when you finish and I'll rebalance.")}</p>}
      <div className="mt-6 hidden lg:block">
        <CompletionButtons activity={activity} next={next} onDone={onDone} onMore={onMore} onSkip={onSkip} />
      </div>
    </div>
  );
}

export function CompletionButtons({
  activity,
  next,
  onDone,
  onMore,
  onSkip,
  compact = false,
}: {
  activity: SessionActivity;
  next?: SessionActivity;
  onDone: () => void;
  onMore: () => void;
  onSkip: () => void;
  compact?: boolean;
}) {
  const h = compact ? "h-[60px]" : "h-[68px]";
  return (
    <div className="flex items-center gap-2">
      <motion.button whileTap={{ scale: 0.97 }} onClick={onDone} className={`btn-honey @container flex ${h} min-w-0 flex-1 items-center justify-center gap-2.5 rounded-full px-5 text-[19px] font-semibold`}>
        <Check className="size-6 shrink-0" strokeWidth={2.6} />
        <span className="shrink-0 whitespace-nowrap">{tr("Готово", "Done")}</span>
        {/* The "then …" hint only appears when the button is wide enough to show it whole */}
        {next && !compact ? <span className="hidden min-w-0 truncate whitespace-nowrap text-[16px] font-normal opacity-70 @[19rem]:inline">· {tr("после", "then")} {next.label.toLowerCase()}</span> : null}
      </motion.button>
      <motion.button whileTap={{ scale: 0.94 }} onClick={onMore} aria-label={tr("Добави 5 минути", "Add 5 minutes")} className={`surface-1 flex ${h} ${compact ? "w-[60px]" : "w-[68px]"} shrink-0 flex-col items-center justify-center rounded-full text-[12px] font-semibold`}>
        <Plus className="size-5" />{tr("5 мин", "5 min")}
      </motion.button>
      <motion.button whileTap={{ scale: 0.94 }} onClick={onSkip} aria-label={tr(`Пропусни ${activity.label}`, `Skip ${activity.label}`)} className={`surface-1 flex ${h} ${compact ? "w-[60px]" : "w-[68px]"} shrink-0 flex-col items-center justify-center rounded-full text-[12px] font-semibold`}>
        <SkipForward className="size-5" />
        {tr("Пропусни", "Skip")}
      </motion.button>
    </div>
  );
}

/** What's coming, with the clock time each step should start. */
export function UpNext({ items, startFrom, leaveAt }: { items: SessionActivity[]; startFrom: number; leaveAt?: number }) {
  const starts: number[] = [];
  let t = startFrom;
  for (const a of items) {
    starts.push(t);
    t += a.minutes * MIN;
  }
  return (
    <ol className="space-y-1">
      <AnimatePresence initial={false}>
        {items.map((a, i) => {
          const c = clockParts(starts[i]);
          return (
            <motion.li
              key={a.id}
              layout
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 28 }}
              className="flex items-center gap-4 py-2"
            >
              <span className="h-9 w-1.5 rounded-full" style={{ background: KIND[a.kind].color }} />
              <span className="flex-1 text-[19px] font-medium">{a.label}</span>
              <motion.span key={a.minutes} initial={{ scale: 1.3, color: "var(--amber-ink)" }} animate={{ scale: 1, color: "var(--ink-3)" }} className="tabular text-[16px]">
                {a.minutes}m
              </motion.span>
              <span className="tabular w-[4.5rem] text-right text-[15px] text-ink-3">
                {c.time}
                <span className="text-[11px]">{c.period}</span>
              </span>
            </motion.li>
          );
        })}
      </AnimatePresence>
      <li className="flex items-center gap-4 border-t border-line pt-3 text-ink-2">
        <DoorOpen className="size-5 shrink-0" />
        <span className="flex-1 text-[16px] font-semibold">{tr("Излизане от вкъщи", "Leaving home")}</span>
        {leaveAt && (
          <span className="tabular w-[4.5rem] text-right text-[15px] font-semibold">
            {clockParts(leaveAt).time}
            <span className="text-[11px]">{clockParts(leaveAt).period}</span>
          </span>
        )}
      </li>
    </ol>
  );
}
