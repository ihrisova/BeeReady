"use client";

import { useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CalendarCheck2, CalendarHeart, Camera, Check, ChevronLeft, ChevronRight, Play, Plus, Sparkles } from "lucide-react";
import { ImportPhotoButton } from "@/components/assistant/ImportPhoto";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { BlockEditor, type EditorTarget } from "@/components/calendar/BlockEditor";
import { KIND_ICON } from "@/components/calendar/kindIcons";
import { HeaderOrnament, Marker } from "@/components/theme/Ornaments";
import { addCalendarItems, beginEvent, removeSampleCalendar, toggleCalendarDone } from "@/lib/actions";
import { addDays, blocksOn, dateKey, fmtHM, keyToMs, sampleWeek, tintVars, weekStart, type DayBlock } from "@/lib/calendar";
import { useApp, useNow } from "@/lib/store";
import { MIN } from "@/lib/time";

type View = "day" | "week" | "month";

export default function CalendarPage() {
  const { profile, calendar, events, routines } = useApp();
  const now = useNow();
  const router = useRouter();
  const reduce = useReducedMotion();
  const [view, setView] = useState<View>("day");
  const [cursor, setCursor] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  if (!profile || !now) return null;

  const today = dateKey(now);
  const key = cursor ?? today;
  const hasSample = calendar.some((c) => c.source === "sample");
  const empty = calendar.length === 0 && events.length === 0;

  const step = (dir: 1 | -1) => {
    if (view === "day") setCursor(addDays(key, dir));
    else if (view === "week") setCursor(addDays(key, dir * 7));
    else {
      const d = new Date(keyToMs(key));
      setCursor(dateKey(new Date(d.getFullYear(), d.getMonth() + dir, 1).getTime()));
    }
  };

  const heading =
    view === "month"
      ? new Date(keyToMs(key)).toLocaleDateString([], { month: "long", year: "numeric" })
      : view === "week"
        ? weekLabel(key)
        : new Date(keyToMs(key)).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });

  const startEvent = (id: string) => {
    beginEvent(id);
    router.push("/live");
  };

  return (
    <div className="relative mx-auto max-w-[820px]">
      <HeaderOrnament className="absolute -right-6 -top-8 z-0 w-[190px] opacity-90 sm:w-[260px]" />

      {/* Header */}
      <header className="relative z-[1] flex items-center gap-3 sm:gap-4">
        <span className="card-soft flex size-14 shrink-0 items-center justify-center text-amber-ink sm:size-[68px] [--r:20px]">
          <CalendarHeart className="size-8" strokeWidth={1.6} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="display text-[34px] leading-none sm:text-[48px]">Calendar</h1>
          <p className="mt-1.5 text-[16px] text-ink-2">{heading}</p>
        </div>
        <button
          onClick={() => setCursor(null)}
          disabled={key === today && view === "day"}
          aria-label="Go to today"
          className="card-soft inline-flex h-11 shrink-0 items-center gap-2 px-3.5 text-[15px] font-medium text-ink shadow-1 transition disabled:opacity-70 sm:px-4 [--r:999px]"
        >
          <CalendarCheck2 className="size-4.5 text-amber-ink" /> <span className="hidden min-[400px]:inline">Today</span>
        </button>
      </header>

      {/* View switch */}
      <div role="tablist" aria-label="Calendar view" className="relative z-[1] mx-auto mt-6 flex max-w-[420px] rounded-full bg-card p-1 shadow-1 ring-1 ring-line-strong">
        {(["day", "week", "month"] as View[]).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className="relative h-10 flex-1 rounded-full text-[15px] font-semibold capitalize">
            {view === v && <motion.span layoutId="cal-view" className="absolute inset-0 rounded-full bg-(--btn-bg) shadow-1" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <span className={`relative ${view === v ? "text-(--btn-ink)" : "text-ink-2"}`}>{v}</span>
          </button>
        ))}
      </div>

      {/* Toolbar */}
      <div className="relative z-[1] mt-5 flex items-center gap-2">
        <button onClick={() => step(-1)} aria-label={`Previous ${view}`} className="flex size-10 items-center justify-center rounded-full text-ink-2 ring-1 ring-inset ring-line-strong hover:bg-ink/[0.04]">
          <ChevronLeft className="size-5" />
        </button>
        <button onClick={() => step(1)} aria-label={`Next ${view}`} className="flex size-10 items-center justify-center rounded-full text-ink-2 ring-1 ring-inset ring-line-strong hover:bg-ink/[0.04]">
          <ChevronRight className="size-5" />
        </button>
        <span className="flex-1" />
        <ImportPhotoButton className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-semibold text-ink ring-1 ring-inset ring-line-strong transition hover:bg-ink/[0.04]" label="Import a schedule from a photo">
          <Camera className="size-4" /> <span className="hidden sm:inline">From photo</span>
        </ImportPhotoButton>
        <button onClick={() => setEditing({ mode: "new", date: key })} className="btn-honey inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold">
          <Plus className="size-4" /> Add
        </button>
      </div>

      {empty ? (
        <EmptyCalendar today={today} />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={view}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="relative z-[1] mt-6"
          >
            {view === "day" && (
              <DayView
                blocks={blocksOn(key, calendar, events, routines, profile)}
                now={now}
                dayKey={key}
                onEdit={(item) => setEditing({ mode: "edit", item })}
                onAdd={() => setEditing({ mode: "new", date: key })}
                onStart={startEvent}
              />
            )}
            {view === "week" && (
              <WeekView
                start={weekStart(key)}
                today={today}
                now={now}
                getBlocks={(k) => blocksOn(k, calendar, events, routines, profile)}
                onPick={(k) => {
                  setCursor(k);
                  setView("day");
                }}
              />
            )}
            {view === "month" && (
              <MonthView
                monthKey={key}
                today={today}
                getBlocks={(k) => blocksOn(k, calendar, events, routines, profile)}
                onPick={(k) => {
                  setCursor(k);
                  setView("day");
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      )}

      {hasSample && (
        <p className="relative z-[1] mt-8 pr-16 text-center text-[13.5px] text-ink-3 lg:pr-0">
          Showing a sample week.{" "}
          <button onClick={removeSampleCalendar} className="font-semibold text-ink underline decoration-honey decoration-2 underline-offset-4">
            Clear sample blocks
          </button>
        </p>
      )}

      <BlockEditor target={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function weekLabel(key: string) {
  const s = weekStart(key);
  const e = addDays(s, 6);
  const f = (k: string, withMonth: boolean) => new Date(keyToMs(k)).toLocaleDateString([], withMonth ? { month: "short", day: "numeric" } : { day: "numeric" });
  const sameMonth = s.slice(0, 7) === e.slice(0, 7);
  return `${f(s, true)} – ${f(e, !sameMonth)}`;
}

/* ---------------- Day ---------------- */

function DayView({
  blocks,
  now,
  dayKey,
  onEdit,
  onAdd,
  onStart,
}: {
  blocks: DayBlock[];
  now: number;
  dayKey: string;
  onEdit: (item: Extract<DayBlock, { type: "item" }>["item"]) => void;
  onAdd: () => void;
  onStart: (eventId: string) => void;
}) {
  if (!blocks.length) {
    return (
      <div className="card-soft flex flex-col items-center p-8 text-center [--r:28px]">
        <BeeMascot state="sleeping" size={84} />
        <p className="display mt-2 text-[22px]">Nothing planned</p>
        <p className="mt-1 text-[14.5px] text-ink-2">A free day. Add something, or ask Pip to plan it.</p>
        <button onClick={onAdd} className="btn-honey mt-4 inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] font-semibold">
          <Plus className="size-4" /> Add a block
        </button>
      </div>
    );
  }
  return (
    <ol className="relative pb-16 lg:pb-0">
      <span aria-hidden className="absolute bottom-20 left-[64px] top-6 w-px bg-marker/60 sm:left-[92px] lg:bottom-6" />
      {blocks.map((b, i) => {
        const past = b.end <= now;
        const current = b.start <= now && now < b.end;
        return (
          <motion.li
            key={b.id}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: Math.min(i * 0.03, 0.3) }}
            className="relative flex items-center gap-3 py-1.5 sm:gap-4"
          >
            <span className={`tabular w-[42px] shrink-0 text-right text-[14px] sm:w-[64px] sm:text-[15px] ${current ? "font-bold text-amber-ink" : "text-ink-2"}`}>{fmtHM(b.start)}</span>
            <Marker size={18} filled={current} className="relative z-[1] -mx-1 shrink-0 sm:mx-0" />
            <BlockCard block={b} now={now} past={past && !(b.type === "item" && b.done)} current={current} dayKey={dayKey} onEdit={onEdit} onStart={onStart} />
          </motion.li>
        );
      })}
    </ol>
  );
}

function BlockCard({
  block,
  now,
  past,
  current,
  dayKey,
  onEdit,
  onStart,
}: {
  block: DayBlock;
  now: number;
  past: boolean;
  current: boolean;
  dayKey: string;
  onEdit: (item: Extract<DayBlock, { type: "item" }>["item"]) => void;
  onStart: (eventId: string) => void;
}) {
  const kind = block.type === "item" ? block.item.kind : block.type === "prep" ? "routine" : "social";
  const Icon = KIND_ICON[kind];
  const mins = Math.round((block.end - block.start) / MIN);
  const dur = mins >= 60 ? `${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60} min` : ""}` : `${mins} min`;
  const title = block.type === "item" ? block.item.title : block.type === "prep" ? `Get ready for ${block.event.title.replace(/^get ready for /i, "")}` : block.event.title;
  const sub =
    block.type === "item"
      ? [block.item.location, `${fmtHM(block.start)}–${fmtHM(block.end)}`, dur].filter(Boolean).join(" · ")
      : block.type === "prep"
        ? `${block.steps.join(" · ")} · ${dur}`
        : "Fixed event";
  const style = tintVars(block.type === "prep" ? "prep" : kind) as CSSProperties;

  const body = (
    <>
      <span className="hidden size-11 shrink-0 items-center justify-center rounded-[14px] bg-card/70 text-(--t-ink) min-[400px]:flex">
        <Icon className="size-[22px]" strokeWidth={1.6} />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="display block truncate text-[18px] leading-tight">{title}</span>
        <span className="tabular block truncate text-[13.5px] text-ink-2">{sub}</span>
      </span>
    </>
  );

  return (
    <div style={style} className={`tint-card flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 pr-2.5 transition ${past ? "opacity-60" : ""} ${current ? "shadow-2" : "shadow-1"}`}>
      {block.type === "item" ? (
        <button onClick={() => onEdit(block.item)} className="flex min-w-0 flex-1 items-center gap-3" aria-label={`Edit ${title}`}>
          {body}
        </button>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-3">{body}</span>
      )}
      {block.type === "item" && (
        <button
          onClick={() => toggleCalendarDone(block.item.id, dayKey)}
          aria-pressed={block.done}
          aria-label={block.done ? `Mark ${title} not done` : `Mark ${title} done`}
          className={`relative z-[1] flex size-9 shrink-0 items-center justify-center rounded-full transition sm:size-10 ${block.done ? "bg-(--t-ink) text-card" : "text-(--t-ink) ring-1 ring-inset ring-(--t-ink)/40 hover:bg-card/60"}`}
        >
          <Check className="size-5" strokeWidth={2.4} />
        </button>
      )}
      {block.type === "prep" && block.end > now && (
        <button onClick={() => onStart(block.event.id)} aria-label={`Start getting ready for ${block.event.title}`} className="btn-honey relative z-[1] flex size-10 shrink-0 items-center justify-center rounded-full">
          <Play className="ml-0.5 size-4.5 fill-current" />
        </button>
      )}
    </div>
  );
}

/* ---------------- Week ---------------- */

const HOUR_PX = 46;

function WeekView({ start, today, now, getBlocks, onPick }: { start: string; today: string; now: number; getBlocks: (k: string) => DayBlock[]; onPick: (k: string) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const perDay = days.map((k) => ({ k, blocks: getBlocks(k) }));
  const all = perDay.flatMap((d) => d.blocks.map((b) => ({ s: new Date(b.start).getHours(), e: new Date(b.end - 1).getHours() + 1 })));
  const first = Math.min(7, ...all.map((x) => x.s));
  const last = Math.max(20, ...all.map((x) => x.e));
  const hours = Array.from({ length: last - first }, (_, i) => first + i);
  const nowTop = ((now - keyToMs(today)) / MIN / 60 - first) * HOUR_PX;

  return (
    <div className="card-soft overflow-hidden p-0 [--r:26px]">
      <div className="rail overflow-x-auto">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-[48px_repeat(7,1fr)] border-b border-line">
            <span />
            {days.map((k) => {
              const d = new Date(keyToMs(k));
              const isToday = k === today;
              return (
                <button key={k} onClick={() => onPick(k)} className="flex flex-col items-center gap-0.5 py-3 hover:bg-ink/[0.02]">
                  <span className="text-[11.5px] font-semibold uppercase tracking-wider text-ink-3">{d.toLocaleDateString([], { weekday: "short" })}</span>
                  <span className={`tabular flex size-8 items-center justify-center rounded-full text-[15px] font-bold ${isToday ? "bg-(--btn-bg) text-(--btn-ink)" : "text-ink"}`}>{d.getDate()}</span>
                </button>
              );
            })}
          </div>
          <div className="relative grid grid-cols-[48px_repeat(7,1fr)]" style={{ height: hours.length * HOUR_PX }}>
            <div className="relative">
              {hours.map((h, i) => (
                <span key={h} className="tabular absolute right-2 -translate-y-1/2 text-[11px] text-ink-3" style={{ top: i * HOUR_PX }}>
                  {i === 0 ? "" : `${String(h).padStart(2, "0")}:00`}
                </span>
              ))}
            </div>
            {perDay.map(({ k, blocks }) => (
              <div key={k} className={`relative border-l border-line ${k === today ? "bg-honey-soft/25" : ""}`}>
                {hours.map((h, i) => (
                  <span key={h} className="absolute inset-x-0 border-t border-line/70" style={{ top: i * HOUR_PX }} />
                ))}
                {blocks
                  .filter((b) => b.type !== "event")
                  .map((b) => {
                    const top = ((b.start - keyToMs(k)) / MIN / 60 - first) * HOUR_PX;
                    const height = Math.max(20, ((b.end - b.start) / MIN / 60) * HOUR_PX - 3);
                    const kind = b.type === "item" ? b.item.kind : "routine";
                    const label = b.type === "item" ? b.item.title : `Get ready: ${b.event.title}`;
                    return (
                      <button
                        key={b.id}
                        onClick={() => onPick(k)}
                        title={`${label} · ${fmtHM(b.start)}–${fmtHM(b.end)}`}
                        style={{ top, height, ...(tintVars(b.type === "prep" ? "prep" : kind) as CSSProperties) }}
                        className={`absolute inset-x-1 overflow-hidden rounded-[10px] border border-(--t-ink)/20 bg-(--t) px-1.5 py-1 text-left ${b.type === "item" && b.done ? "opacity-55" : ""}`}
                      >
                        <span className="block truncate text-[11.5px] font-bold leading-tight text-(--t-ink)">{label}</span>
                        {height > 34 && <span className="tabular block truncate text-[10.5px] text-ink-2">{fmtHM(b.start)}</span>}
                      </button>
                    );
                  })}
                {k === today && nowTop > 0 && nowTop < hours.length * HOUR_PX && (
                  <span aria-hidden className="absolute inset-x-0 z-[2] flex items-center" style={{ top: nowTop }}>
                    <span className="size-2 -translate-x-1 rounded-full bg-honey-deep" />
                    <span className="h-[2px] flex-1 bg-honey-deep" />
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Month ---------------- */

function MonthView({ monthKey, today, getBlocks, onPick }: { monthKey: string; today: string; getBlocks: (k: string) => DayBlock[]; onPick: (k: string) => void }) {
  const d = new Date(keyToMs(monthKey));
  const firstOfMonth = dateKey(new Date(d.getFullYear(), d.getMonth(), 1).getTime());
  const gridStart = weekStart(firstOfMonth);
  const month = d.getMonth();
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const rows = new Date(keyToMs(cells[35])).getMonth() === month ? 6 : 5;
  const names = Array.from({ length: 7 }, (_, i) => new Date(keyToMs(addDays(gridStart, i))).toLocaleDateString([], { weekday: "narrow" }));

  return (
    <div className="card-soft p-3 sm:p-5 [--r:26px]">
      <div className="grid grid-cols-7 pb-2">
        {names.map((n, i) => (
          <span key={i} className="text-center text-[12px] font-semibold uppercase tracking-wider text-ink-3">
            {n}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.slice(0, rows * 7).map((k) => {
          const inMonth = new Date(keyToMs(k)).getMonth() === month;
          const blocks = getBlocks(k).filter((b) => b.type !== "prep");
          const isToday = k === today;
          return (
            <button
              key={k}
              onClick={() => onPick(k)}
              aria-label={`${new Date(keyToMs(k)).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}, ${blocks.length} planned`}
              className={`flex aspect-square flex-col items-center justify-start gap-1 rounded-2xl pt-1.5 transition hover:bg-honey-soft/40 sm:aspect-[1.1] ${inMonth ? "" : "opacity-40"}`}
            >
              <span className={`tabular flex size-7 items-center justify-center rounded-full text-[14px] font-semibold ${isToday ? "bg-(--btn-bg) text-(--btn-ink)" : "text-ink"}`}>{Number(k.slice(8))}</span>
              <span className="flex flex-wrap justify-center gap-0.5 px-1">
                {blocks.slice(0, 4).map((b) => (
                  <span key={b.id} className="size-1.5 rounded-full bg-(--t-ink)" style={tintVars(b.type === "item" ? b.item.kind : "social") as CSSProperties} />
                ))}
              </span>
              {blocks.length > 4 && <span className="text-[10px] text-ink-3">+{blocks.length - 4}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Empty ---------------- */

function EmptyCalendar({ today }: { today: string }) {
  return (
    <div className="card-soft relative z-[1] mt-6 flex flex-col items-center p-7 text-center sm:p-10 [--r:30px]">
      <BeeMascot state="success" size={100} />
      <h2 className="display mt-2 text-[26px] leading-tight">Let&apos;s fill in your week</h2>
      <p className="mt-2 max-w-[420px] text-[15px] text-ink-2">
        Snap a photo of your class timetable, work rota or schedule and Pip will read it and add the blocks for you. Or add them one by one.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <ImportPhotoButton className="btn-honey inline-flex h-12 items-center gap-2 rounded-full px-5 text-[15px] font-semibold" label="Upload a schedule photo for Pip">
          <Camera className="size-4.5" /> Upload a schedule photo
        </ImportPhotoButton>
        <button
          onClick={() => addCalendarItems(sampleWeek(today))}
          className="inline-flex h-12 items-center gap-2 rounded-full px-5 text-[15px] font-semibold text-ink ring-1 ring-inset ring-line-strong transition hover:bg-ink/[0.04]"
        >
          <Sparkles className="size-4.5" /> Try a sample week
        </button>
      </div>
    </div>
  );
}
