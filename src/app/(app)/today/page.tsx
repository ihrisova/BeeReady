"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, BadgeCheck, Briefcase, CalendarHeart, Camera, Check, ChevronRight, Dumbbell, GraduationCap, Heart, Mic, PartyPopper, Plane, Play, Plus, Sun, Utensils } from "lucide-react";
import { PipButton } from "@/components/assistant/VoiceControl";
import { usePip } from "@/components/assistant/PipProvider";
import { PhotoButton } from "@/components/assistant/ImportPhoto";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { Wordmark } from "@/components/brand/Wordmark";
import { KIND_ICON } from "@/components/calendar/kindIcons";
import { CardAccent, GlanceShape, HeaderOrnament, Marker, NameFlourish } from "@/components/theme/Ornaments";
import { beginEvent, beginRoutine, toggleCalendarDone } from "@/lib/actions";
import { activitiesFor, OCCASIONS } from "@/lib/activities";
import { blocksOn, dateKey, fmtHM, freeMinutes, type DayBlock } from "@/lib/calendar";
import { project } from "@/lib/scheduler";
import { useApp, useNow } from "@/lib/store";
import { countdownParts, fmtDuration, MIN, partOfDay } from "@/lib/time";
import type { Occasion } from "@/lib/types";
import { g, tr } from "@/lib/i18n";
import { locale } from "@/lib/i18n";

const OCC_ICONS: Record<Occasion, typeof Sun> = {
  work: Briefcase,
  date: Heart,
  dinner: Utensils,
  gym: Dumbbell,
  party: PartyPopper,
  school: GraduationCap,
  interview: BadgeCheck,
  travel: Plane,
  everyday: Sun,
};

const rise = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 } };

export default function Today() {
  const { profile, events, routines, session, calendar } = useApp();
  const now = useNow();
  const router = useRouter();
  const { openPanel, toggleListening } = usePip();
  const reduce = useReducedMotion();
  if (!profile || !now) return null;

  const key = dateKey(now);
  const blocks = blocksOn(key, calendar, events, routines, profile);
  const tasks = blocks.filter((b) => b.type === "item").length;
  const prepCount = blocks.filter((b) => b.type === "event").length;
  const free = freeMinutes(key, blocks);
  const remaining = blocks.filter((b) => b.end > now && !(b.type === "item" && b.done));
  const nextPrep = events
    .filter((e) => e.at > now)
    .map((e) => blocksOn(dateKey(e.at), [], [e], routines, profile).find((b) => b.type === "prep"))
    .filter(Boolean)[0] as Extract<DayBlock, { type: "prep" }> | undefined;
  // What's next: a getting-ready routine starting within 3 hours wins, else the next block today.
  const nextItem = remaining.find((b) => b.type === "item") as Extract<DayBlock, { type: "item" }> | undefined;
  const next: DayBlock | undefined = nextPrep && nextPrep.start - now < 3 * 60 * MIN ? nextPrep : nextItem ?? nextPrep;
  const glance = remaining.filter((b) => b.type !== "prep").slice(0, 3);

  const pod = partOfDay(now);
  const greeting = pod === "night" ? tr(`Още си ${g(profile.gender, "будна", "буден")}`, `Still up`) : pod === "morning" ? tr("Добро утро", "Good morning") : pod === "afternoon" ? tr("Добър ден", "Good afternoon") : tr("Добър вечер", "Good evening");
  const dateLine = new Date(now).toLocaleDateString(locale(), { weekday: "long", month: "long", day: "numeric" });
  const live = session && !session.completedAt ? session : null;
  const planned = blocks.length > 0;

  const talk = () => {
    openPanel();
    toggleListening();
  };

  const demo = () => {
    beginRoutine({
      title: tr("Вечеря с приятели", "Dinner with friends"),
      occasion: "dinner",
      eventAt: now + 70 * MIN,
      travelMinutes: 15,
      activities: activitiesFor("dinner", profile).map((a) => ({ ...a, minutes: Math.max(a.minMinutes, Math.round(a.minutes * 0.8)) })),
      bufferMinutes: profile.bufferMinutes,
    });
    router.push("/live");
  };

  const spring = reduce ? { duration: 0 } : { type: "spring" as const, stiffness: 170, damping: 24 };

  return (
    <div className="relative mx-auto max-w-[760px]">
      {/* Ornament: blossom branch + bow / honeycomb + daisies / peaks + pines */}
      <HeaderOrnament className="absolute -right-6 -top-6 z-0 w-[210px] sm:-right-4 sm:w-[300px]" />

      {/* Mobile brand row */}
      <div className="relative z-[1] flex items-center lg:hidden">
        <Wordmark size="sm" />
      </div>

      {/* Greeting */}
      <header className="relative z-[1] mt-6 flex items-end justify-between gap-2 lg:mt-2">
        <div className="min-w-0 pt-2">
          <p className="eyebrow text-amber-ink">{dateLine}</p>
          <h1 className="display mt-3 text-[38px] leading-[1.04] text-ink sm:text-[58px]">
            {greeting},
            <br />
            <span className="relative inline-block">
              {profile.name}.
              <NameFlourish className="absolute -bottom-5 left-0 w-[min(240px,110%)] [&_svg]:h-auto [&_svg]:w-full" />
            </span>
          </h1>
          <p className="mt-7 text-[17px] text-ink-2">{live ? tr("В средата на рутината си. Аз следя времето.", "You're mid-routine. I'm keeping an eye on the time.") : planned ? tr("Ето плана ти за днес.", "Here's your plan for today.") : tr("Денят ти е напълно свободен.", "Your day is completely free.")}</p>
        </div>
        <div className="-mb-2 -mr-1 shrink-0">
          <PipButton size={112} onTap={talk} label={tr("Биби: натисни и кажи на Биби къде трябва да бъдеш", "Bibi: tap and tell Bibi where you need to be")} />
        </div>
      </header>

      {live && <LiveBanner />}

      {/* Day summary */}
      <motion.div {...rise} transition={spring} className="relative z-[1] mt-8">
        <Link href="/calendar" className="card-soft group flex items-center gap-4 p-5 pr-6 [--r:28px]">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-[18px] bg-honey-soft text-amber-ink">
            <CalendarHeart className="size-7" strokeWidth={1.7} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="display block text-[22px] leading-tight">{planned ? tr("Денят ти е планиран!", "Your day is planned!") : tr("Планирай деня си", "Plan your day")}</span>
            <span className="tabular mt-0.5 block text-[14.5px] text-ink-2">
              {planned
                ? tr(`${tasks} ${tasks === 1 ? "блок" : "блока"} · ${prepCount} ${prepCount === 1 ? "събитие" : "събития"} · ${fmtDuration(free)} свободно`, `${tasks} ${tasks === 1 ? "block" : "blocks"} · ${prepCount} ${prepCount === 1 ? "event" : "events"} · ${fmtDuration(free)} free`)
                : tr("Добави часовете, смените и плановете си или снимай разписанието си.", "Add your classes, shifts and plans, or take a photo of your timetable.")}
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-ink-3 transition group-hover:translate-x-0.5" />
          <CardAccent className="absolute -right-3 -top-7 w-[92px]" />
        </Link>
      </motion.div>

      {/* Next up */}
      {!live && (
        <section className="relative z-[1] mt-9">
          <h2 className="eyebrow flex items-center gap-2 text-amber-ink">
            <Marker size={16} filled /> {tr("Следва", "Next up")}
          </h2>
          {next ? (
            <motion.div {...rise} transition={{ ...spring, delay: reduce ? 0 : 0.05 }} className="mt-3">
              <NextCard block={next} now={now} onStart={(id) => { beginEvent(id); router.push("/live"); }} />
            </motion.div>
          ) : (
            <div className="card-soft mt-3 p-5 [--r:28px]">
              <p className="display text-[22px] leading-tight">{tr("Къде трябва да бъдеш след това?", "Where do you need to be next?")}</p>
              <p className="mt-1 text-[14.5px] text-ink-2">{tr("Кажи на Биби нещо като „вечеря в 20:00, на 20 минути път“ или ѝ покажи снимка: график, покана, тоалет.", "Tell Bibi something like “dinner at 20:00, 20 minutes away”, or show her a photo: a schedule, an invitation, an outfit.")}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={talk} className="btn-honey inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] font-semibold">
                  <Mic className="size-4" /> {tr("Кажи на Биби", "Tell Bibi")}
                </button>
                <PhotoButton className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] font-semibold text-ink ring-1 ring-inset ring-line-strong transition hover:bg-ink/[0.04]">
                  <Camera className="size-4" /> {tr("Покажи на Биби", "Show Bibi")}
                </PhotoButton>
              </div>
              <p className="mt-4 text-[13.5px] text-ink-3">
                {tr("Или", "Or")}{" "}
                <button onClick={demo} className="font-semibold text-ink underline decoration-honey decoration-2 underline-offset-4">
                  {tr("пробвай тренировъчна рутина", "try a practice routine")}
                </button>{" "}
                {tr("за вечеря след 70 минути.", "for dinner in 70 minutes.")}
              </p>
            </div>
          )}
        </section>
      )}

      {/* At a glance */}
      {glance.length > 0 && (
        <section className="relative z-[1] mt-10">
          <h2 className="eyebrow flex items-center gap-2 text-amber-ink">
            <Marker size={16} /> {tr("Днес накратко", "Today at a glance")}
          </h2>
          <div className="relative mt-4 grid grid-cols-3 gap-3 sm:gap-6">
            <span aria-hidden className="absolute inset-x-[16%] top-1/2 h-px bg-line-strong" />
            {glance.map((b, i) => (
              <motion.div key={b.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring, delay: reduce ? 0 : 0.08 * i }}>
                <GlanceBubble block={b} />
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* Pip bar (mobile; desktop has Pip's stage on the right) */}
      <section className="relative z-[1] mt-10 lg:hidden">
        <div className="card-soft flex items-center gap-3 py-2.5 pl-3 pr-2.5 [--r:999px]">
          <BeeMascot state="idle" size={50} />
          <button onClick={() => openPanel()} className="min-w-0 flex-1 text-left">
            <span className="block text-[16px] font-semibold text-ink">{tr("Биби е тук, за да помогне", "Bibi is here to help")}</span>
            <span className="block text-[13.5px] leading-snug text-ink-3">{tr("Питай каквото искаш или планирай промяна…", "Ask anything or plan a change…")}</span>
          </button>
          <PhotoButton className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-ink/[0.05]" label={tr("Снимай за Биби", "Take a photo for Bibi")}>
            <Camera className="size-5" />
          </PhotoButton>
          <button onClick={talk} aria-label={tr("Говори с Биби", "Talk to Bibi")} className="btn-honey flex size-12 shrink-0 items-center justify-center rounded-full">
            <Mic className="size-5" />
          </button>
        </div>
      </section>

      {/* Quick creation */}
      <section className="relative z-[1] mt-10">
        <div className="flex items-baseline justify-between">
          <h2 className="eyebrow text-amber-ink">{tr("Приготви се за…", "Get ready for…")}</h2>
          <Link href="/plan" className="text-[13px] font-semibold text-ink-2 hover:text-ink">
            {tr("Собствен план", "Your own plan")}
          </Link>
        </div>
        <div className="rail -mx-5 mt-4 flex gap-3 overflow-x-auto px-5 pb-2 sm:mx-0 sm:px-0">
          {profile.prepFor
            .concat((["work", "date", "dinner", "gym", "party"] as Occasion[]).filter((o) => !profile.prepFor.includes(o)))
            .slice(0, 6)
            .map((o) => {
              const Icon = OCC_ICONS[o];
              const mins = activitiesFor(o, profile).reduce((s, a) => s + a.minutes, 0) + profile.bufferMinutes;
              return (
                <Link key={o} href={`/plan?occasion=${o}`} className="card-soft group flex w-[128px] shrink-0 flex-col items-start gap-5 p-4 shadow-1 [--r:24px]">
                  <span className="flex size-10 items-center justify-center rounded-full bg-honey-soft text-amber-ink transition group-hover:bg-honey group-hover:text-on-honey">
                    <Icon className="size-[18px]" />
                  </span>
                  <span>
                    <span className="block text-[15px] font-semibold">{OCCASIONS[o].label}</span>
                    <span className="tabular block text-[12px] text-ink-3">~{fmtDuration(mins)}</span>
                  </span>
                </Link>
              );
            })}
          <Link href="/plan" className="flex w-[128px] shrink-0 flex-col items-start justify-between gap-5 rounded-[24px] border border-dashed border-line-strong p-4 text-ink-2 transition hover:text-ink">
            <Plus className="size-6" />
            <span className="text-[15px] font-semibold">{tr("Нещо друго", "Something else")}</span>
          </Link>
        </div>
      </section>

      {!live && next && (
        <p className="relative z-[1] mt-8 text-[14px] text-ink-3">
          {tr("Искаш ли първо да пробваш?", "Want to try it first?")}{" "}
          <button onClick={demo} className="font-semibold text-ink underline decoration-honey decoration-2 underline-offset-4">
            {tr("Пусни тренировъчна рутина", "Run a practice routine")}
          </button>
        </p>
      )}
    </div>
  );
}

function NextCard({ block, now, onStart }: { block: DayBlock; now: number; onStart: (eventId: string) => void }) {
  const ongoing = block.start <= now && now < block.end;
  const total = Math.max(1, block.end - block.start);
  const progress = ongoing ? (now - block.start) / total : 0;
  const mins = Math.round((ongoing ? block.end - now : block.start - now) / MIN);
  const when = ongoing ? `${fmtDuration(mins)} left` : mins <= 0 ? "now" : `in ${fmtDuration(mins)}`;

  let Icon = KIND_ICON.routine;
  let title = "";
  let sub = "";
  if (block.type === "item") {
    Icon = KIND_ICON[block.item.kind];
    title = block.item.title;
    sub = `${fmtHM(block.start)}–${fmtHM(block.end)}${block.item.location ? ` · ${block.item.location}` : ""}`;
  } else if (block.type === "prep") {
    title = tr(`Подготовка за ${block.event.title.replace(/^(get ready for|подготовка за) /i, "")}`, `Get ready for ${block.event.title.replace(/^(get ready for|подготовка за) /i, "")}`);
    sub = tr(`${block.steps.join(" · ")} · тръгване в ${fmtHM(block.end)}`, `${block.steps.join(" · ")} · leave at ${fmtHM(block.end)}`);
  } else {
    title = block.event.title;
    sub = tr(`Започва в ${fmtHM(block.start)}`, `Starts at ${fmtHM(block.start)}`);
  }

  return (
    <div className="card-soft relative flex items-center gap-4 p-5 [--r:28px]">
      <span className="flex size-16 shrink-0 items-center justify-center rounded-[20px] bg-honey-soft text-amber-ink">
        <Icon className="size-8" strokeWidth={1.6} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="display truncate text-[22px] leading-tight">{title}</p>
        <p className="mt-0.5 truncate text-[14px] text-ink-2">{sub}</p>
        <div className="mt-3 flex items-center gap-3">
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-honey-soft">
            <span className="block h-full rounded-full bg-honey" style={{ width: `${Math.round(progress * 100)}%` }} />
          </span>
          <span className="tabular shrink-0 text-[13.5px] text-ink-2">{when}</span>
        </div>
      </div>
      {block.type === "prep" ? (
        <button onClick={() => onStart(block.event.id)} aria-label={tr(`Започни подготовката за ${block.event.title}`, `Start getting ready for ${block.event.title}`)} className="btn-honey flex size-14 shrink-0 items-center justify-center rounded-full">
          <Play className="ml-0.5 size-6 fill-current" />
        </button>
      ) : block.type === "item" ? (
        <button
          onClick={() => toggleCalendarDone(block.item.id, dateKey(block.start))}
          aria-label={tr(`Отбележи ${block.item.title} като свършено`, `Mark ${block.item.title} as done`)}
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-honey-soft text-amber-ink ring-1 ring-inset ring-line-strong transition hover:bg-honey hover:text-on-honey"
        >
          <Check className="size-6" />
        </button>
      ) : null}
    </div>
  );
}

function GlanceBubble({ block }: { block: DayBlock }) {
  const Icon = block.type === "item" ? KIND_ICON[block.item.kind] : KIND_ICON.social;
  const title = block.type === "item" ? block.item.title : block.event.title;
  const time = block.type === "item" ? `${fmtHM(block.start)}–${fmtHM(block.end)}` : fmtHM(block.start);
  return (
    <div className="relative mx-auto flex aspect-square w-full max-w-[150px] flex-col items-center justify-center px-3 text-center drop-shadow-[0_8px_14px_rgb(0_0_0/0.06)]">
      <GlanceShape />
      <Icon className="relative size-7 text-amber-ink" strokeWidth={1.6} />
      <span className="relative mt-1.5 line-clamp-1 text-[14.5px] font-bold leading-tight text-ink">{title}</span>
      <span className="tabular relative text-[12.5px] text-ink-2">{time}</span>
    </div>
  );
}

function LiveBanner() {
  const { session } = useApp();
  const now = useNow();
  if (!session) return null;
  const p = project(session, now);
  const cur = session.activities.find((a) => a.status === "active");
  const c = countdownParts(session.leaveAt - now);
  return (
    <Link href="/live" className="btn-honey group relative z-[1] mt-8 flex items-center gap-5 rounded-[30px] p-5 sm:p-6">
      <span className="tabular text-[44px] font-light leading-none tracking-tight">
        {c.h > 0 ? `${c.h}:` : ""}
        {c.m}
        <span className="opacity-60">:{c.s}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-semibold uppercase tracking-[0.12em] opacity-75">{tr("До тръгване", "Until you leave")}</span>
        <span className="block truncate text-[17px] font-semibold">
          {cur ? tr(`Сега: ${cur.label}`, `Now: ${cur.label}`) : session.title} · {Math.round(p.progress * 100)}%
        </span>
      </span>
      <ArrowRight className="size-6 transition group-hover:translate-x-1" />
    </Link>
  );
}
