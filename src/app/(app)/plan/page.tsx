"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, Reorder, useDragControls } from "motion/react";
import { Bookmark, GripVertical, Play, Plus, X } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { ChoicePill, MinuteStepper } from "@/components/ui/Controls";
import { RoutineTimeline } from "@/components/schedule/RoutineTimeline";
import { addEvent, beginRoutine } from "@/lib/actions";
import { activitiesFor, KIND, makeActivity, OCCASIONS, PICKABLE_KINDS } from "@/lib/activities";
import { recommendedStart } from "@/lib/scheduler";
import { useApp, useNow } from "@/lib/store";
import { clockParts, fmtDuration, MIN } from "@/lib/time";
import type { ActivityTemplate, Occasion, Profile } from "@/lib/types";
import { tr } from "@/lib/i18n";

export default function PlanPage() {
  return (
    <Suspense>
      <Planner />
    </Suspense>
  );
}

function Planner() {
  const { profile } = useApp();
  const now = useNow();
  const params = useSearchParams();
  const initial = (params.get("occasion") as Occasion) || profile?.prepFor[0] || "everyday";
  if (!profile || !now) return null;
  return <PlannerForm key={initial} profile={profile} now={now} initialOccasion={OCCASIONS[initial] ? initial : "everyday"} />;
}

function PlannerForm({ profile, now, initialOccasion }: { profile: Profile; now: number; initialOccasion: Occasion }) {
  const router = useRouter();
  const [occasion, setOccasion] = useState<Occasion>(initialOccasion);
  const [title, setTitle] = useState(occasionTitle(initialOccasion));
  const [titleEdited, setTitleEdited] = useState(false);
  const [acts, setActs] = useState<ActivityTemplate[]>(() => activitiesFor(initialOccasion, profile));
  const [travel, setTravel] = useState(OCCASIONS[initialOccasion].travel);
  const [buffer, setBuffer] = useState(profile.bufferMinutes);
  // Default: two hours from now, rounded to the quarter hour. Late at night
  // that lands after midnight, so the day must follow it.
  const defaultAt = (() => {
    const d = new Date(now + 2 * 60 * MIN);
    d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
    return d;
  })();
  const [time, setTime] = useState(() => `${String(defaultAt.getHours()).padStart(2, "0")}:${String(defaultAt.getMinutes()).padStart(2, "0")}`);
  const [day, setDay] = useState<"today" | "tomorrow">(() => (defaultAt.toDateString() === new Date(now).toDateString() ? "today" : "tomorrow"));
  const [saved, setSaved] = useState(false);

  const eventAt = useMemo(() => {
    const [h, m] = time.split(":").map(Number);
    const d = new Date(now);
    d.setHours(h || 0, m || 0, 0, 0);
    if (day === "tomorrow") d.setDate(d.getDate() + 1);
    return d.getTime();
  }, [time, day, now]);

  const startAt = recommendedStart(eventAt, travel, acts, buffer);
  const leaveAt = eventAt - travel * MIN;
  /** The chosen time already passed today: almost always means tomorrow. */
  const inPast = leaveAt <= now;
  const lead = (startAt - now) / MIN;
  const start = clockParts(startAt);

  const switchOccasion = (o: Occasion) => {
    setOccasion(o);
    if (!titleEdited) setTitle(occasionTitle(o));
    setActs(activitiesFor(o, profile));
    setTravel(OCCASIONS[o].travel);
  };

  const missing = PICKABLE_KINDS.filter((k) => !acts.some((a) => a.kind === k));

  return (
    <div className="mx-auto max-w-[1040px]">
      <p className="eyebrow">{tr("Нов план", "New plan")}</p>
      <label htmlFor="plan-title" className="sr-only">
        {tr("За какво се приготвяш?", "What are you getting ready for?")}
      </label>
      <input
        id="plan-title"
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          setTitleEdited(e.target.value.trim().length > 0);
        }}
        className="display mt-2 w-full bg-transparent text-[44px] leading-tight text-ink placeholder:text-ink-4 focus:outline-none sm:text-[56px]"
        placeholder={tr("Какъв е поводът?", "What's the occasion?")}
      />

      <div className="rail -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {(Object.keys(OCCASIONS) as Occasion[]).map((o) => (
          <ChoicePill key={o} selected={occasion === o} onClick={() => switchOccasion(o)}>
            {OCCASIONS[o].label}
          </ChoicePill>
        ))}
      </div>

      <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] [&>*]:min-w-0">
        <div className="space-y-10">
          {/* When */}
          <section>
            <h2 className="eyebrow mb-3">{tr("Кога трябва да си там?", "When do you need to be there?")}</h2>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex rounded-full bg-ink/[0.05] p-1">
                {(["today", "tomorrow"] as const).map((d) => (
                  <button key={d} onClick={() => setDay(d)} aria-pressed={day === d} className={`relative h-10 rounded-full px-4 text-[14px] font-medium capitalize ${day === d ? "text-paper" : "text-ink-2"}`}>
                    {day === d && <motion.span layoutId="day-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 500, damping: 34 }} />}
                    <span className="relative">{d}</span>
                  </button>
                ))}
              </div>
              <label className="sr-only" htmlFor="plan-time">
                {tr("Час на пристигане", "Arrival time")}
              </label>
              <input
                id="plan-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="tabular h-12 rounded-full bg-ink/[0.05] px-5 text-[18px] font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-honey"
              />
            </div>
            <div className="mt-5 flex items-center justify-between gap-4">
              <span className="text-[15px] text-ink-2">{tr("Време за път", "Travel time")}</span>
              <MinuteStepper label={tr("Път", "Travel")} value={travel} onChange={setTravel} min={0} max={180} step={5} />
            </div>
            <div className="mt-3 flex items-center justify-between gap-4">
              <span className="text-[15px] text-ink-2">{tr("Резервно време", "Buffer")}</span>
              <MinuteStepper label={tr("Резервно време", "Buffer")} value={buffer} onChange={setBuffer} min={0} max={45} step={5} />
            </div>
          </section>

          {/* Steps */}
          <section>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="eyebrow">{tr("Твоите стъпки", "Your steps")}</h2>
              <span className="text-[12px] text-ink-3">{tr("Плъзни ⠿, за да пренаредиш", "Drag ⠿ to reorder")}</span>
            </div>
            <Reorder.Group axis="y" values={acts} onReorder={setActs} className="divide-y divide-line">
              {acts.map((a) => (
                <StepRow
                  key={a.id}
                  a={a}
                  onChange={(m) => setActs((xs) => xs.map((x) => (x.id === a.id ? { ...x, minutes: m, minMinutes: Math.min(x.minMinutes, m) } : x)))}
                  onRemove={() => setActs((xs) => xs.filter((x) => x.id !== a.id))}
                />
              ))}
            </Reorder.Group>
            {missing.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {missing.map((k) => (
                  <button
                    key={k}
                    onClick={() => setActs((xs) => [...xs, makeActivity(k, profile.activities.find((p) => p.kind === k)?.minutes)])}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] text-ink-2 ring-1 ring-inset ring-line-strong transition hover:bg-ink/[0.04]"
                  >
                    <Plus className="size-3.5" /> {KIND[k].label}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Live preview */}
        <aside className="lg:sticky lg:top-10 lg:self-start">
          <div className="rounded-[32px] bg-paper/70 p-6 shadow-2 ring-1 ring-line dark:bg-paper-2/70">
            {inPast && (
              <div role="alert" className="mb-4 rounded-2xl bg-clay/20 px-4 py-3 text-[14px] text-clay-ink">
                {day === "today" ? tr("Този час вече мина за днес.", "That time has already passed today.") : tr("Този час вече мина.", "That time has already passed.")}
                {day === "today" && (
                  <button onClick={() => setDay("tomorrow")} className="ml-1 font-semibold underline decoration-2 underline-offset-4">
                    {tr("Планирай за утре", "Plan for tomorrow")}
                  </button>
                )}
              </div>
            )}
            <p className="text-[14px] text-ink-2">{lead < 0 ? tr("Трябваше да започнеш в", "You needed to start at") : tr("Започни да се приготвяш в", "Start getting ready at")}</p>
            <p className={`tabular text-[72px] font-extralight leading-none tracking-[-0.04em] ${lead < 0 ? "text-clay-ink" : ""}`}>
              {start.time}
              <span className="ml-1 text-[20px] font-medium tracking-normal text-ink-3">{start.period}</span>
            </p>
            <p className="mt-2 text-[14px] text-ink-3">
              {fmtDuration(acts.reduce((s, a) => s + a.minutes, 0) + buffer)} {tr("подготовка", "of prep")} ·{" "}
              {inPast ? tr("избери час, който още предстои", "pick a time that's still ahead") : lead < 0 ? tr(`не стигат ${fmtDuration(Math.round(-lead))} — съкрати стъпка или започни сега`, `${fmtDuration(Math.round(-lead))} short — trim a step or start now`) : lead < 15 ? tr("това е много скоро", "that's very soon") : tr(`след ${fmtDuration(lead)}`, `in ${fmtDuration(lead)}`)}
            </p>
            <div className="my-5 h-px bg-line" />
            <RoutineTimeline activities={acts} startAt={startAt} bufferMinutes={buffer} leaveAt={leaveAt} />
            <div className="mt-6 flex flex-wrap gap-2">
              <Button
                variant="honey"
                icon={<Play className="size-4 fill-current" />}
                disabled={!acts.length || inPast}
                onClick={() => {
                  beginRoutine({ title: title || tr("Приготвяне", "Getting ready"), occasion, eventAt, travelMinutes: travel, activities: acts, bufferMinutes: buffer });
                  router.push("/live");
                }}
              >
                {tr("Започни сега", "Start now")}
              </Button>
              <Button
                variant="outline"
                icon={<Bookmark className="size-4" />}
                disabled={!acts.length || saved || eventAt <= now}
                onClick={() => {
                  addEvent({ title: title || tr("Приготвяне", "Getting ready"), occasion, at: eventAt, travelMinutes: travel, activities: acts, bufferMinutes: buffer });
                  setSaved(true);
                  setTimeout(() => router.push("/today"), 500);
                }}
              >
                {saved ? tr("Запазено", "Saved") : tr("Запази в Днес", "Save to Today")}
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function occasionTitle(o: Occasion): string {
  const t = OCCASIONS[o].label.replace(/^A |^An /, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function StepRow({ a, onChange, onRemove }: { a: ActivityTemplate; onChange: (m: number) => void; onRemove: () => void }) {
  const controls = useDragControls();
  return (
    <Reorder.Item value={a} dragListener={false} dragControls={controls} className="flex items-center gap-2 bg-transparent py-3 sm:gap-3" whileDrag={{ scale: 1.02 }}>
      <button aria-label={`Reorder ${a.label}`} onPointerDown={(e) => controls.start(e)} className="cursor-grab touch-none text-ink-4 hover:text-ink-2">
        <GripVertical className="size-5" />
      </button>
      <span className="h-8 w-1.5 rounded-full" style={{ background: KIND[a.kind].color }} />
      <span className="min-w-0 flex-1 truncate text-[16px] font-medium">{a.label}</span>
      <MinuteStepper label={a.label} value={a.minutes} onChange={onChange} compact />
      <IconButton label={`Remove ${a.label}`} variant="ghost" className="size-9 text-ink-3" onClick={onRemove}>
        <X className="size-4" />
      </IconButton>
    </Reorder.Item>
  );
}
