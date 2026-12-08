"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, Bookmark, Camera, Check, ImagePlus, Play, X } from "lucide-react";
import Link from "next/link";
import { addCalendarItems, addEvent, addMemory, beginRoutine, patchMessage } from "@/lib/actions";
import { CAL_KIND, dateKey, itemsFromImport, tintVars } from "@/lib/calendar";
import { KIND_ICON } from "@/components/calendar/kindIcons";
import { KIND } from "@/lib/activities";
import { clockParts, fmtClock, fmtDuration } from "@/lib/time";
import type { AssistantCard, ImportedBlock, PlanOption } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { RoutineTimeline } from "@/components/schedule/RoutineTimeline";
import { ScheduleComparison } from "@/components/schedule/ScheduleComparison";
import { RiskIndicator } from "@/components/schedule/RiskIndicator";
import { pinterestUrl } from "@/components/inspiration/pinterest";
import { usePip } from "./PipProvider";
import { getLang, locale, tr } from "@/lib/i18n";

/** Cards sit on paper, not glass: structured content reads best on a solid, warm surface. */
const shell = "rounded-[22px] bg-paper/85 p-4 ring-1 ring-line shadow-1 dark:bg-paper-2/80";

export function CardView({ card, messageId, index }: { card: AssistantCard; messageId: string; index: number }) {
  switch (card.type) {
    case "schedule":
      return <ScheduleCard card={card} />;
    case "alternatives":
      return <AlternativesCard card={card} />;
    case "estimate":
      return <EstimateCard card={card} />;
    case "change":
      return (
        <div className={shell}>
          <ScheduleComparison change={card.change} />
        </div>
      );
    case "risk":
      return (
        <div className={shell}>
          <RiskIndicator level={card.level} slackMinutes={card.slackMinutes} note={card.note} />
          <p className="mt-2 text-[13px] text-ink-3">
            {tr("Готовност в", "Ready at")} <b className="tabular font-semibold text-ink">{fmtClock(card.finishAt)}</b> · {tr("тръгване в", "leave at")}{" "}
            <b className="tabular font-semibold text-ink">{fmtClock(card.leaveAt)}</b>
          </p>
        </div>
      );
    case "confirm-memory":
      return <MemoryConfirm card={card} messageId={messageId} index={index} />;
    case "import":
      return <ImportCard card={card} messageId={messageId} index={index} />;
    case "photo-request":
      return <PhotoRequestCard card={card} messageId={messageId} index={index} />;
    case "suggestions":
      return <SuggestionChips items={card.items} />;
    case "inspiration":
      return (
        <div className={shell}>
          <p className="eyebrow mb-2">{tr("Търсения в Pinterest", "Pinterest searches")}</p>
          <div className="flex flex-wrap gap-2">
            {card.queries.map((q) => (
              <a
                key={q}
                href={pinterestUrl(q)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-honey-soft/70 px-3 py-1.5 text-[13.5px] font-medium text-amber-ink transition hover:bg-honey-soft"
              >
                {q}
                <ArrowUpRight className="size-3.5" />
              </a>
            ))}
          </div>
        </div>
      );
  }
}

function ScheduleCard({ card }: { card: Extract<AssistantCard, { type: "schedule" }> }) {
  const router = useRouter();
  const { closePanel } = usePip();
  const [saved, setSaved] = useState(false);
  const start = clockParts(card.startAt);
  const total = card.activities.reduce((s, a) => s + a.minutes, 0) + card.bufferMinutes;
  return (
    <div className={shell}>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{card.title}</p>
          <p className="mt-1 text-[13px] text-ink-3">
            {tr("Пристигане", "Arrive")} {fmtClock(card.eventAt)} · {card.travelMinutes} {tr("мин път", "min travel")}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[12px] text-ink-3">{tr("Започни в", "Start at")}</p>
          <p className="tabular text-[30px] font-light leading-none tracking-tight">
            {start.time}
            <span className="ml-0.5 text-[13px] font-medium uppercase text-ink-3">{start.period}</span>
          </p>
        </div>
      </div>
      <div className="my-4 h-px bg-line" />
      <RoutineTimeline activities={card.activities} startAt={card.startAt} bufferMinutes={card.bufferMinutes} leaveAt={card.leaveAt} compact />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          variant="honey"
          size="sm"
          icon={<Play className="size-3.5 fill-current" />}
          onClick={() => {
            beginRoutine({ title: card.title, occasion: card.occasion, eventAt: card.eventAt, travelMinutes: card.travelMinutes, activities: card.activities, bufferMinutes: card.bufferMinutes });
            closePanel();
            router.push("/live");
          }}
        >
          {tr("Започни сега", "Start now")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={saved}
          icon={saved ? <Check className="size-3.5" /> : <Bookmark className="size-3.5" />}
          onClick={() => {
            addEvent({ title: card.title, occasion: card.occasion, at: card.eventAt, travelMinutes: card.travelMinutes, activities: card.activities, bufferMinutes: card.bufferMinutes });
            setSaved(true);
          }}
        >
          {saved ? tr("Добавено в Днес", "Added to Today") : tr("Запази за по-късно", "Save for later")}
        </Button>
        <span className="tabular ml-auto text-[12px] text-ink-3">{fmtDuration(total)} {tr("общо", "total")}</span>
      </div>
    </div>
  );
}

function AlternativesCard({ card }: { card: Extract<AssistantCard, { type: "alternatives" }> }) {
  const router = useRouter();
  const { closePanel } = usePip();
  const longest = Math.max(...card.options.map((o) => o.activities.reduce((s, a) => s + a.minutes, 0) + o.bufferMinutes));
  const choose = (o: PlanOption) => {
    beginRoutine({ title: card.title, occasion: card.occasion, eventAt: card.eventAt, travelMinutes: card.travelMinutes, activities: o.activities, bufferMinutes: o.bufferMinutes });
    closePanel();
    router.push("/live");
  };
  return (
    <div className={shell}>
      <p className="eyebrow mb-3">{tr("Три начина да го направиш", "Three ways to do it")}</p>
      <ul className="space-y-3">
        {card.options.map((o) => {
          const total = o.activities.reduce((s, a) => s + a.minutes, 0) + o.bufferMinutes;
          return (
            <li key={o.id}>
              <button
                onClick={() => choose(o)}
                className="group w-full rounded-2xl px-2 py-2 text-left transition hover:bg-ink/[0.04]"
              >
                <span className="flex items-baseline justify-between">
                  <span className="text-[15px] font-semibold">{o.name}</span>
                  <span className="tabular text-[13px] text-ink-3">
                    {tr("начало", "start")} {fmtClock(o.startAt)} · {total} {tr("мин", "min")}
                  </span>
                </span>
                <span className="mt-0.5 block text-[13px] text-ink-3">{o.blurb}</span>
                <span className="mt-2 flex h-2 gap-[2px] overflow-hidden rounded-full" style={{ width: `${(total / longest) * 100}%` }}>
                  {o.activities.map((a) => (
                    <span key={a.id} style={{ flex: a.minutes, background: KIND[a.kind].color }} />
                  ))}
                  <span style={{ flex: o.bufferMinutes }} className="bg-ink/10" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function EstimateCard({ card }: { card: Extract<AssistantCard, { type: "estimate" }> }) {
  const [lo, hi] = card.range;
  const span = Math.max(hi - lo, 1);
  const pos = ((card.minutes - lo) / span) * 100;
  return (
    <div className={shell}>
      <div className="flex items-end gap-3">
        <span className="tabular text-[44px] font-light leading-none tracking-tight">{card.minutes}</span>
        <span className="pb-1 text-[14px] text-ink-2">min for {card.label.toLowerCase()}</span>
      </div>
      <div className="relative mt-4 h-2 rounded-full" style={{ background: `linear-gradient(90deg, transparent, ${KIND[card.kind].color}, transparent)` }}>
        <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-4 ring-paper" style={{ left: `${Math.min(100, Math.max(0, pos))}%` }} />
      </div>
      <div className="tabular mt-1.5 flex justify-between text-[12px] text-ink-3">
        <span>{lo} min</span>
        <span>{hi} min</span>
      </div>
      <p className="mt-2 text-[12.5px] text-ink-3">{card.basis}</p>
    </div>
  );
}

function MemoryConfirm({ card, messageId, index }: { card: Extract<AssistantCard, { type: "confirm-memory" }>; messageId: string; index: number }) {
  const resolve = (r: "saved" | "dismissed") => {
    if (r === "saved") addMemory(card.text, card.category, "you");
    patchMessage(messageId, (m) => ({ ...m, cards: m.cards?.map((c, i) => (i === index && c.type === "confirm-memory" ? { ...c, resolved: r } : c)) }));
  };
  return (
    <motion.div layout className={`${shell} relative overflow-hidden`}>
      <p className="eyebrow">{tr("Да запомня ли това?", "Shall I remember this?")}</p>
      <p className="display mt-1.5 text-[22px] leading-tight">“{card.text}”</p>
      {card.resolved ? (
        <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-sage-ink">
          {card.resolved === "saved" ? (
            <>
              <Check className="size-4" /> {tr("Запазено в спомените", "Saved to memories")}
            </>
          ) : (
            <>
              <X className="size-4" /> {tr("Не е запазено", "Not saved")}
            </>
          )}
        </p>
      ) : (
        <div className="mt-3 flex gap-2">
          <Button variant="ink" size="sm" icon={<Check className="size-3.5" />} onClick={() => resolve("saved")}>
            {tr("Запомни", "Remember")}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => resolve("dismissed")}>
            {tr("Не сега", "Not now")}
          </Button>
        </div>
      )}
    </motion.div>
  );
}

const WD = () => (getLang() === "en" ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] : ["нд", "пн", "вт", "ср", "чт", "пт", "сб"]);

function whenLabel(b: ImportedBlock) {
  if (b.date) return new Date(`${b.date}T00:00`).toLocaleDateString(locale(), { weekday: "short", month: "short", day: "numeric" });
  const days = (b.weekdays ?? []).slice().sort((a, c) => ((a + 6) % 7) - ((c + 6) % 7));
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return tr("Делнични дни", "Weekdays");
  if (days.length === 7) return tr("Всеки ден", "Every day");
  return days.map((d) => WD()[d]).join(", ");
}

/** Blocks Pip read from a photo: tick what to keep, then add them to the calendar. */
function ImportCard({ card, messageId, index }: { card: Extract<AssistantCard, { type: "import" }>; messageId: string; index: number }) {
  const [picked, setPicked] = useState<boolean[]>(() => card.blocks.map(() => true));
  const count = picked.filter(Boolean).length;
  const resolve = (resolved: "added" | "dismissed", added?: number) =>
    patchMessage(messageId, (m) => ({ ...m, cards: m.cards?.map((c, i) => (i === index && c.type === "import" ? { ...c, resolved, added } : c)) }));

  if (card.resolved) {
    return (
      <div className={`${shell} flex items-center gap-3`}>
        <span className="flex size-9 items-center justify-center rounded-full bg-honey-soft text-amber-ink">
          <Check className="size-4.5" />
        </span>
        <p className="flex-1 text-[14px] text-ink-2">{card.resolved === "added" ? tr(`Добавени ${card.added ?? 0} в календара ти.`, `Added ${card.added ?? 0} to your calendar.`) : tr("Не са добавени в календара.", "Not added to the calendar.")}</p>
        {card.resolved === "added" && (
          <Link href="/calendar" className="text-[13.5px] font-semibold text-ink underline decoration-honey decoration-2 underline-offset-4">
            {tr("Отвори календара", "Open calendar")}
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className={shell}>
      {card.summary && <p className="mb-3 text-[13.5px] text-ink-2">{card.summary}</p>}
      <ul className="max-h-[320px] space-y-1.5 overflow-y-auto pr-1">
        {card.blocks.map((b, i) => {
          const Icon = KIND_ICON[b.kind] ?? KIND_ICON.other;
          return (
            <li key={i}>
              <label style={tintVars(b.kind) as React.CSSProperties} className={`flex cursor-pointer items-center gap-3 rounded-2xl bg-(--t) px-3 py-2 transition ${picked[i] ? "" : "opacity-45"}`}>
                <input
                  type="checkbox"
                  checked={picked[i]}
                  onChange={() => setPicked((p) => p.map((v, j) => (j === i ? !v : v)))}
                  className="size-4 shrink-0 accent-(--btn-bg)"
                />
                <Icon className="size-4.5 shrink-0 text-(--t-ink)" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-semibold text-ink">{b.title}</span>
                  <span className="tabular block truncate text-[12.5px] text-ink-2">
                    {whenLabel(b)} · {b.start}–{b.end}
                    {b.location ? ` · ${b.location}` : ""} · {CAL_KIND[b.kind]?.label ?? tr("Друго", "Other")}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex items-center gap-2">
        <Button
          variant="honey"
          size="sm"
          disabled={!count}
          icon={<Check className="size-4" />}
          onClick={() => {
            const chosen = card.blocks.filter((_, i) => picked[i]);
            addCalendarItems(itemsFromImport(chosen, dateKey(Date.now())));
            resolve("added", chosen.length);
          }}
        >
          {tr("Добави", "Add")} {count} {tr("в календара", "to calendar")}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => resolve("dismissed")}>
          {tr("Не сега", "Not now")}
        </Button>
      </div>
    </div>
  );
}

/** Bibi asked to see something: open BeeReady's camera, or pick a photo. */
function PhotoRequestCard({ card, messageId, index }: { card: Extract<AssistantCard, { type: "photo-request" }>; messageId: string; index: number }) {
  const { openCamera, pickPhoto } = usePip();
  const req = { purpose: card.purpose, asked: card.asked };
  const used = () => patchMessage(messageId, (m) => ({ ...m, cards: m.cards?.map((c, i) => (i === index && c.type === "photo-request" ? { ...c, resolved: true } : c)) }));
  return (
    <div className={`${shell} flex flex-wrap items-center gap-2`}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-honey-soft text-amber-ink">
        <Camera className="size-4.5" />
      </span>
      <p className="min-w-0 flex-1 text-[14px] text-ink-2">
        {tr("Биби иска да види:", "Bibi would like to see:")} <b className="font-semibold text-ink">{card.asked}</b>
      </p>
      <div className="flex gap-2">
        <Button
          variant={card.resolved ? "outline" : "honey"}
          size="sm"
          icon={<Camera className="size-3.5" />}
          onClick={() => {
            used();
            openCamera(req);
          }}
        >
          {card.resolved ? tr("Снимай пак", "Retake") : tr("Снимай", "Take photo")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          icon={<ImagePlus className="size-3.5" />}
          onClick={() => {
            used();
            pickPhoto(req);
          }}
        >
          {tr("Галерия", "Gallery")}
        </Button>
      </div>
    </div>
  );
}

/** Follow-ups Bibi suggests after a photo; tapping one says it. */
function SuggestionChips({ items }: { items: string[] }) {
  const { send } = usePip();
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((s) => (
        <button key={s} onClick={() => void send(s, "text")} className="rounded-full bg-honey-soft/70 px-3.5 py-1.5 text-[13.5px] font-medium text-amber-ink transition hover:bg-honey-soft">
          {s}
        </button>
      ))}
    </div>
  );
}
