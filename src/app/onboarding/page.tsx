"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, BadgeCheck, Briefcase, ChevronDown, Dumbbell, GraduationCap, Heart, PartyPopper, Plane, Send, Sun, Utensils, Volume2, X } from "lucide-react";
import { BeeMascot } from "@/components/mascot/BeeMascot";
import { Wordmark } from "@/components/brand/Wordmark";
import { Button } from "@/components/ui/Button";
import { CellProgress, ChoicePill, ChoiceRow, MinuteStepper, Toggle } from "@/components/ui/Controls";
import { completeOnboarding } from "@/lib/actions";
import { KIND, makeActivity } from "@/lib/activities";
import { setState, useApp } from "@/lib/store";
import { updateAbout, useAuth } from "@/lib/auth";
import { api, ApiError } from "@/lib/api";
import {
  AGE_OPTIONS,
  asksHousehold,
  GENDER_OPTIONS,
  hairOptions,
  moreKinds,
  nextFallbackQuestion,
  occasionLabel,
  occasionOrder,
  PIP_QUESTION_COUNT,
  primaryKinds,
  suggestedKinds,
  suggestedTheme,
  type PipQuestion,
} from "@/lib/onboarding";
import { useRequireAuth } from "@/components/shell/useRequireAuth";
import { speak } from "@/lib/voice";
import { g } from "@/lib/i18n";
import type { ActivityKind, AgeRange, CoachTone, Gender, Household, MascotState, Memory, Occasion, Profile, Punctuality } from "@/lib/types";

type StepId = "welcome" | "about" | "name" | "occasions" | "activities" | "makeup" | "hair" | "shave" | "durations" | "punctuality" | "buffer" | "rhythm" | "household" | "tone" | "voice" | "pip" | "summary";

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

const TONE_SAMPLES: Record<CoachTone, string> = {
  gentle: "Имаш дванайсет минути за косата. Без бързане — ще ти кажа, когато е време.",
  direct: "Коса: дванайсет минути. После обличане. Аз следя времето.",
  cheerful: "Време за косата! Дванайсет минути магия — ще се справиш страхотно.",
};

interface Draft {
  name: string;
  occasions: Occasion[];
  kinds: ActivityKind[];
  makeupStyle: Profile["makeupStyle"];
  hairEffort: Profile["hairEffort"];
  minutes: Partial<Record<ActivityKind, number>>;
  punctuality: Punctuality | null;
  buffer: number | null;
  rhythm: Profile["morningPerson"] | null;
  tone: CoachTone;
  voice: boolean;
  gender: Gender | null;
  ageRange: AgeRange | null;
  shaveStyle: NonNullable<Profile["shaveStyle"]>;
  household: Household | null;
  /** Answers to Pip's follow-up questions (LLM-written, or from the built-in pool). */
  pipQA: { question: string; topic: string; answer: string }[];
}

const TONE_BG: Record<CoachTone, string> = { gentle: "нежен", direct: "директен", cheerful: "весел" };
const GENDER_WORD: Record<Gender, string> = { woman: "a woman", man: "a man", nonbinary: "non-binary", unspecified: "not specified" };

export default function Onboarding() {
  const router = useRouter();
  const { hydrated, profile } = useApp();
  const { user } = useAuth();
  useRequireAuth({ allowNoProfile: true });
  const [d, setD] = useState<Draft>({
    name: user?.name.split(" ")[0] ?? "",
    occasions: [],
    kinds: [],
    makeupStyle: "minimal",
    hairEffort: "styled",
    minutes: {},
    punctuality: null,
    buffer: null,
    rhythm: null,
    tone: "gentle",
    voice: true,
    gender: user?.gender ?? null,
    ageRange: user?.ageRange ?? null,
    shaveStyle: "daily",
    household: null,
    pipQA: [],
  });
  const [showMore, setShowMore] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [dir, setDir] = useState(1);
  const [reaction, setReaction] = useState<{ text: string; mood: MascotState } | null>(null);
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    if (hydrated && profile && !finishing) router.replace("/today");
  }, [hydrated, profile, router, finishing]);

  // The flow adapts: style questions only appear when they're relevant.
  const steps = useMemo<StepId[]>(() => {
    const s: StepId[] = ["welcome", "name", "about", "occasions", "activities"];
    if (d.kinds.includes("makeup")) s.push("makeup");
    if (d.kinds.includes("hair")) s.push("hair");
    if (d.kinds.includes("shave")) s.push("shave");
    s.push("durations", "punctuality", "buffer", "rhythm");
    if (asksHousehold(d.ageRange ?? undefined)) s.push("household");
    s.push("tone", "voice", "pip", "summary");
    return s;
  }, [d.kinds, d.ageRange]);
  const step = steps[Math.min(stepIdx, steps.length - 1)];

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  /** The look follows the answer straight away: Blossom for women (the default), Grove for men. Profile can change it. */
  const pickGender = (g: Gender) => {
    setD((x) => ({ ...x, gender: g, kinds: [] }));
    setState((s) => ({ settings: { ...s.settings, palette: suggestedTheme(g), mascot: "auto" } }));
  };
  const react = (text: string, mood: MascotState = "speaking") => {
    setReaction({ text, mood });
  };

  const go = (delta: number) => {
    setDir(delta);
    setReaction(null);
    // Smart defaults as you move forward
    if (delta > 0 && step === "occasions" && d.kinds.length === 0) {
      set("kinds", suggestedKinds(d.occasions, d.gender ?? undefined));
    }
    if (delta > 0 && step === "punctuality" && d.buffer === null) {
      set("buffer", d.punctuality === "late" ? 15 : d.punctuality === "varies" ? 12 : d.punctuality === "early" ? 5 : 10);
    }
    const nextIdx = Math.max(0, Math.min(steps.length - 1, stepIdx + delta));
    if (steps[nextIdx] === "pip" && !pipQ && !pipLoading && !pipExhausted) void loadPipQuestion(d.pipQA);
    setStepIdx(nextIdx);
  };

  const estimate = (k: ActivityKind): number => {
    if (d.minutes[k] != null) return d.minutes[k]!;
    if (k === "makeup") return d.makeupStyle === "full" ? 35 : d.makeupStyle === "minimal" ? 10 : 0;
    if (k === "hair") {
      const man = d.gender === "man";
      return d.hairEffort === "elaborate" ? (man ? 15 : 35) : d.hairEffort === "styled" ? (man ? 8 : 20) : man ? 3 : 8;
    }
    if (k === "shave") return d.shaveStyle === "daily" ? 10 : d.shaveStyle === "stubble" ? 6 : 8;
    return KIND[k].minutes;
  };

  const memories = useMemo<Omit<Memory, "id" | "createdAt">[]>(() => {
    const m: Omit<Memory, "id" | "createdAt">[] = [];
    if (d.occasions.length) m.push({ text: `You mostly get ready for ${d.occasions.map((o) => occasionLabel(o, d.ageRange ?? undefined).toLowerCase()).join(", ")}.`, category: "life", source: "onboarding" });
    const longest = [...d.kinds].filter((k) => !(k === "makeup" && d.makeupStyle === "none")).sort((a, b) => estimate(b) - estimate(a))[0];
    if (longest) m.push({ text: `${KIND[longest].label} е най-дългата част от рутината ти — около ${estimate(longest)} мин.`, category: "timing", source: "onboarding" });
    if (d.kinds.includes("makeup") && d.makeupStyle !== "none") m.push({ text: d.makeupStyle === "full" ? "Обичаш пълен грим." : "Гримът ти е бърз и минимален.", category: "style", source: "onboarding" });
    if (d.kinds.includes("shave")) m.push({ text: { daily: "Обичаш гладко бръснене.", stubble: "Поддържаш спретната набола брада.", beard: "Поддържаш подстригана брада." }[d.shaveStyle], category: "style", source: "onboarding" });
    if (d.kinds.includes("hair")) m.push({ text: d.hairEffort === "elaborate" ? "Косата е големият ти момент — оформянето отнема време." : d.hairEffort === "styled" ? "Обикновено оформяш косата си." : "Косата ти е „измий и тръгвай“.", category: "style", source: "onboarding" });
    if (d.punctuality) m.push({ text: { early: `Обичаш да си ${g(d.gender ?? undefined, "подранила", "подранил")}.`, ontime: "Обикновено си точно навреме.", late: "Понякога закъсняваш малко — затова добавям резервно време.", varies: "Точността ти зависи от деня." }[d.punctuality], category: "timing", source: "onboarding" });
    if (d.buffer != null) m.push({ text: `Обичаш да имаш ${d.buffer} мин резерва, преди да излезеш.`, category: "preference", source: "onboarding" });
    if (d.rhythm) m.push({ text: { lark: "Сутрешен човек си.", inbetween: "Сутрините са наред, след като се събудиш.", owl: "Сутрините са трудни — нощна птица си." }[d.rhythm], category: "life", source: "onboarding" });
    if (d.household && d.household !== "solo") m.push({ text: { partner: "Делиш сутрините с партньор.", kids: "Приготвяш и деца, затова сутрините искат повече време.", housemates: "Делиш банята със съквартиранти." }[d.household], category: "life", source: "onboarding" });
    m.push({ text: `Предпочиташ ${TONE_BG[d.tone]} стил на насърчаване.`, category: "preference", source: "onboarding" });
    d.pipQA.forEach((qa) => m.push({ text: `${qa.topic}: ${qa.answer.replace(/[.!]+$/, "")}.`, category: "life", source: "onboarding" }));
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);

  /* ---- "Pip asks": LLM-written follow-ups, with a built-in pool as the fallback ---- */
  const [pipQ, setPipQ] = useState<PipQuestion | null>(null);
  const [pipLoading, setPipLoading] = useState(false);
  const [pipExhausted, setPipExhausted] = useState(false);
  const [pipText, setPipText] = useState("");
  const llmOff = useRef(false);
  const [skipped, setSkipped] = useState<{ question: string; topic: string }[]>([]);
  const pipAskedCount = d.pipQA.length + skipped.length;

  /** Everything the person has told Pip so far, as plain text for the language model. */
  const describeDraft = () =>
    [
      `Name: ${d.name.trim() || "unknown"}`,
      d.gender && `Gender: ${GENDER_WORD[d.gender]}`,
      d.ageRange && `Age range: ${AGE_OPTIONS.find((a) => a.id === d.ageRange)?.label}`,
      d.occasions.length && `Gets ready for: ${d.occasions.map((o) => occasionLabel(o, d.ageRange ?? undefined)).join(", ")}`,
      d.kinds.length && `Routine: ${d.kinds.map((k) => `${KIND[k].label} (${estimate(k)} min)`).join(", ")}`,
      d.kinds.includes("makeup") && `Make-up: ${d.makeupStyle}`,
      d.kinds.includes("hair") && `Hair: ${d.hairEffort}`,
      d.kinds.includes("shave") && `Shaving: ${d.shaveStyle}`,
      d.punctuality && `Punctuality: ${d.punctuality}`,
      d.buffer != null && `Likes ${d.buffer} min spare before leaving`,
      d.rhythm && `Morning person: ${d.rhythm}`,
      d.household && `Mornings shared with: ${d.household}`,
      `Coaching tone: ${d.tone}`,
    ]
      .filter(Boolean)
      .join("\n");

  const loadPipQuestion = async (answered: Draft["pipQA"], skippedSoFar = skipped) => {
    if (answered.length + skippedSoFar.length >= PIP_QUESTION_COUNT) {
      setPipQ(null);
      setPipExhausted(true);
      return;
    }
    setPipLoading(true);
    let q: PipQuestion | null = null;
    if (!llmOff.current) {
      try {
        const asked = [...answered.map(({ question, answer }) => ({ question, answer })), ...skippedSoFar.map(({ question }) => ({ question, answer: "(skipped)" }))];
        q = await api<PipQuestion>("/pip/onboarding-question", { method: "POST", json: { profile: describeDraft(), asked } });
      } catch (e) {
        // No key, no backend or not signed in: stop asking the server and use the built-in questions.
        if (e instanceof ApiError && [0, 401, 404, 503].includes(e.status)) llmOff.current = true;
      }
    }
    q ??= nextFallbackQuestion(
      { gender: d.gender ?? undefined, age: d.ageRange ?? undefined, occasions: d.occasions, kinds: d.kinds },
      [...answered.map((a) => a.topic), ...skippedSoFar.map((s) => s.topic)],
    );
    setPipQ(q);
    setPipExhausted(!q);
    setPipLoading(false);
  };

  const answerPip = (answer: string) => {
    if (!pipQ || !answer.trim()) return;
    const qa = [...d.pipQA, { question: pipQ.question, topic: pipQ.topic, answer: answer.trim() }];
    set("pipQA", qa);
    setPipText("");
    setPipQ(null);
    if (qa.length + skipped.length >= PIP_QUESTION_COUNT) {
      setPipExhausted(true);
      react("Благодаря! Това наистина ми помага да планирам за теб.", "success");
    } else void loadPipQuestion(qa);
  };

  const skipPip = () => {
    if (!pipQ) return;
    const next = [...skipped, { question: pipQ.question, topic: pipQ.topic }];
    setSkipped(next);
    setPipQ(null);
    void loadPipQuestion(d.pipQA, next);
  };

  const finish = () => {
    setFinishing(true);
    const kinds = d.kinds.filter((k) => !(k === "makeup" && d.makeupStyle === "none"));
    const p: Profile = {
      name: d.name.trim() || "приятелко",
      prepFor: d.occasions.length ? d.occasions : ["everyday"],
      punctuality: d.punctuality ?? "ontime",
      bufferMinutes: d.buffer ?? 10,
      coachTone: d.tone,
      voiceEnabled: d.voice,
      makeupStyle: d.kinds.includes("makeup") ? d.makeupStyle : "none",
      hairEffort: d.kinds.includes("hair") ? d.hairEffort : "wash-and-go",
      morningPerson: d.rhythm ?? "inbetween",
      gender: d.gender ?? undefined,
      ageRange: d.ageRange ?? undefined,
      shaveStyle: d.kinds.includes("shave") ? d.shaveStyle : undefined,
      household: d.household ?? undefined,
      activities: kinds.map((k) => makeActivity(k, estimate(k))),
      createdAt: Date.now(),
    };
    if (d.gender && d.ageRange) void updateAbout({ gender: d.gender, ageRange: d.ageRange });
    completeOnboarding(p, memories.filter((_, i) => !removed.has(i)), Date.now());
    setTimeout(() => router.push("/today"), 900);
  };

  const canContinue = (() => {
    switch (step) {
      case "about":
        return !!d.gender && !!d.ageRange;
      case "name":
        return d.name.trim().length > 0;
      case "occasions":
        return d.occasions.length > 0;
      case "activities":
        return d.kinds.length > 0;
      case "punctuality":
        return d.punctuality !== null;
      case "rhythm":
        return d.rhythm !== null;
      default:
        return true;
    }
  })();

  const firstName = d.name.trim().split(" ")[0];
  const prompt = PROMPTS[step](firstName);
  const pipMood: MascotState = finishing ? "success" : reaction?.mood ?? (step === "welcome" ? "idle" : step === "summary" ? "success" : step === "pip" && pipLoading ? "processing" : "listening");

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1180px] flex-col px-5 pb-6 pt-5 sm:px-8 lg:pt-8">
      <header className="flex items-center justify-between">
        <Wordmark size="sm" />
        {step !== "welcome" && <CellProgress total={steps.length - 1} current={stepIdx - 1} />}
      </header>

      <div className="grid flex-1 items-center gap-6 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        {/* Pip + prompt */}
        <section className="flex flex-col items-start lg:pl-6">
          <div className={`${step === "welcome" ? "" : "-ml-3"} lg:-ml-6`}>
            <BeeMascot state={pipMood} size={step === "welcome" ? 210 : 130} />
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={step + (reaction?.text ?? "")} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }} className="mt-3 max-w-[30rem]">
              <h1 className="display text-[34px] leading-[1.05] sm:text-[44px]">{reaction?.text ?? prompt.title}</h1>
              {!reaction && prompt.sub && <p className="mt-3 max-w-[26rem] text-[16px] leading-relaxed text-ink-2">{prompt.sub}</p>}
            </motion.div>
          </AnimatePresence>
        </section>

        {/* Answer area */}
        <section className="relative min-h-[260px]">
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div
              key={step}
              custom={dir}
              initial={{ opacity: 0, x: dir * 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -30 }}
              transition={{ type: "spring", stiffness: 260, damping: 30 }}
            >
              {step === "welcome" && (
                <div className="space-y-6">
                  <ul className="space-y-4 text-[16px] text-ink-2">
                    {[
                      ["Кажи ми къде трябва да бъдеш.", "С глас или текст."],
                      ["Ще планирам назад от този момент.", "План според това колко време наистина ти отнемат нещата."],
                      ["После ще те държа спокойно в график.", "Насоки на живо, докато се приготвяш — без ръце."],
                    ].map(([a, b], i) => (
                      <motion.li key={a} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.12 }} className="flex gap-4">
                        <span className="display mt-[-2px] text-[26px] leading-none text-honey-deep">{i + 1}</span>
                        <span>
                          <span className="block font-semibold text-ink">{a}</span>
                          {b}
                        </span>
                      </motion.li>
                    ))}
                  </ul>
                  <p className="text-[14px] text-ink-3">Няколко бързи въпроса, за да планирам, сякаш те познавам. Около минута.</p>
                </div>
              )}

              {step === "about" && (
                <div className="space-y-6">
                  <div>
                    <p className="eyebrow mb-3">Аз съм…</p>
                    <div className="flex flex-wrap gap-2.5">
                      {GENDER_OPTIONS.map((g) => (
                        <ChoicePill key={g.id} selected={d.gender === g.id} onClick={() => pickGender(g.id)}>
                          {g.label}
                        </ChoicePill>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="eyebrow mb-3">Възраст</p>
                    <div className="flex flex-wrap gap-2.5">
                      {AGE_OPTIONS.map((a) => (
                        <ChoicePill key={a.id} selected={d.ageRange === a.id} onClick={() => set("ageRange", a.id)}>
                          {a.label}
                        </ChoicePill>
                      ))}
                    </div>
                  </div>
                  <p className="text-[14px] text-ink-3">За да задавам правилните въпроси и да избера визия, която ти подхожда. Можеш да я смениш по всяко време в профила си.</p>
                </div>
              )}

              {step === "name" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (canContinue) go(1);
                  }}
                >
                  <label htmlFor="name" className="eyebrow">
                    Твоето име
                  </label>
                  <input
                    id="name"
                    autoFocus
                    value={d.name}
                    onChange={(e) => set("name", e.target.value)}
                    onBlur={() => d.name.trim() && react(`Радвам се да се запознаем, ${firstName}!`, "success")}
                    placeholder="напр. Ива"
                    autoComplete="given-name"
                    className="display mt-2 w-full border-b-2 border-line-strong bg-transparent pb-2 text-[40px] leading-tight text-ink placeholder:text-ink-4/60 focus:border-honey focus:outline-none"
                  />
                </form>
              )}

              {step === "occasions" && (
                <div className="flex flex-wrap gap-2.5">
                  {occasionOrder(d.gender ?? undefined, d.ageRange ?? undefined).map((o) => {
                    const Icon = OCC_ICONS[o];
                    const on = d.occasions.includes(o);
                    return (
                      <ChoicePill
                        key={o}
                        selected={on}
                        icon={<Icon className="size-4" />}
                        onClick={() => {
                          const next = on ? d.occasions.filter((x) => x !== o) : [...d.occasions, o];
                          set("occasions", next);
                          set("kinds", []);
                          if (!on && o === "interview") react("Голям ден! Ще се погрижа да си там по-рано.", "speaking");
                          else if (!on && o === "date") react("Ооо! Ще оставя време за смяна на тоалета.", "success");
                          else setReaction(null);
                        }}
                      >
                        {occasionLabel(o, d.ageRange ?? undefined)}
                      </ChoicePill>
                    );
                  })}
                </div>
              )}

              {step === "activities" && (
                <div>
                  <p className="mb-3 text-[14px] text-ink-3">I&apos;ve picked what usually goes with {d.occasions.length > 1 ? "those" : "that"}. Change anything.</p>
                  <div className="flex flex-wrap gap-2.5">
                    {[...primaryKinds(d.gender ?? undefined), ...moreKinds(d.gender ?? undefined).filter((k) => showMore || d.kinds.includes(k))].map((k) => {
                      const on = d.kinds.includes(k);
                      return (
                        <ChoicePill key={k} selected={on} onClick={() => set("kinds", on ? d.kinds.filter((x) => x !== k) : [...d.kinds, k])}>
                          <span className="mr-0.5 inline-block size-2.5 rounded-full" style={{ background: KIND[k].color }} />
                          {KIND[k].label}
                        </ChoicePill>
                      );
                    })}
                  </div>
                  {!showMore && moreKinds(d.gender ?? undefined).some((k) => !d.kinds.includes(k)) && (
                    <button type="button" onClick={() => setShowMore(true)} className="mt-3 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[14px] font-medium text-ink-3 transition hover:text-ink">
                      Още опции <ChevronDown className="size-4" />
                    </button>
                  )}
                </div>
              )}

              {step === "makeup" && (
                <div className="space-y-3">
                  {(
                    [
                      ["none", "Обикновено без", "Пропускам го, освен ако не поискаш."],
                      ["minimal", "Бърз и минимален", "Кожа, вежди, малко спирала."],
                      ["full", "Пълна визия", "Част от удоволствието е. Планирай достатъчно време."],
                    ] as const
                  ).map(([v, t, s]) => (
                    <ChoiceRow key={v} selected={d.makeupStyle === v} title={t} detail={s} onClick={() => { set("makeupStyle", v); set("minutes", { ...d.minutes, makeup: undefined }); }} />
                  ))}
                </div>
              )}

              {step === "hair" && (
                <div className="space-y-3">
                  {hairOptions(d.gender ?? undefined).map(([v, t, s]) => (
                    <ChoiceRow key={v} selected={d.hairEffort === v} title={t} detail={s} onClick={() => { set("hairEffort", v); set("minutes", { ...d.minutes, hair: undefined }); }} />
                  ))}
                </div>
              )}

              {step === "shave" && (
                <div className="space-y-3">
                  {(
                    [
                      ["daily", "Гладко избръснат", "Истинско бръснене почти всеки ден."],
                      ["stubble", "Спретната набола брада", "Бързо подравняване, за да е подредено."],
                      ["beard", "Брада", "Подстригване и оформяне от време на време."],
                    ] as const
                  ).map(([v, t, s]) => (
                    <ChoiceRow key={v} selected={d.shaveStyle === v} title={t} detail={s} onClick={() => { set("shaveStyle", v); set("minutes", { ...d.minutes, shave: undefined }); }} />
                  ))}
                </div>
              )}

              {step === "durations" && (
                <div>
                  <ul className="divide-y divide-line">
                    {d.kinds
                      .filter((k) => !(k === "makeup" && d.makeupStyle === "none"))
                      .map((k) => (
                        <li key={k} className="flex items-center justify-between gap-3 py-3">
                          <span className="flex items-center gap-3">
                            <span className="h-8 w-1.5 rounded-full" style={{ background: KIND[k].color }} />
                            <span className="text-[16px] font-medium">{KIND[k].label}</span>
                          </span>
                          <MinuteStepper label={KIND[k].label} value={estimate(k)} onChange={(v) => set("minutes", { ...d.minutes, [k]: v })} />
                        </li>
                      ))}
                  </ul>
                  <p className="mt-3 text-[14px] text-ink-3">
                    That&apos;s about <b className="tabular text-ink">{d.kinds.filter((k) => !(k === "makeup" && d.makeupStyle === "none")).reduce((s, k) => s + estimate(k), 0)} min</b> all in. Not sure? Guess — I&apos;ll learn your real times as we go.
                  </p>
                </div>
              )}

              {step === "punctuality" && (
                <div className="space-y-3">
                  {(
                    [
                      ["early", "Винаги подранявам", "Нямам нищо против да почакам."],
                      ["ontime", "Точно навреме", "На косъм, но успявам."],
                      ["late", "Обикновено малко закъснявам", "Времето просто… изчезва."],
                      ["varies", "Зависи от деня", "Някои дни супер, други — хаос."],
                    ] as const
                  ).map(([v, t, s]) => (
                    <ChoiceRow
                      key={v}
                      selected={d.punctuality === v}
                      title={t}
                      detail={s}
                      onClick={() => {
                        set("punctuality", v);
                        set("buffer", null);
                        react(
                          v === "late" ? "Без осъждане. Точно за това съм тук." : v === "early" ? "Обожавам това. Ще държа плановете спокойни." : v === "varies" ? "Честно. Ще следя темпото и ще се нагаждам." : "Прецизен тип. Уважавам го.",
                          v === "late" ? "concern" : "success",
                        );
                      }}
                    />
                  ))}
                </div>
              )}

              {step === "buffer" && (
                <div>
                  <div className="grid grid-cols-4 gap-2">
                    {[5, 10, 15, 20].map((m) => (
                      <motion.button
                        key={m}
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => set("buffer", m)}
                        aria-pressed={d.buffer === m}
                        aria-label={`${m} minutes of breathing room`}
                        className={`flex aspect-[3/4] flex-col items-center justify-center rounded-full transition ${d.buffer === m ? "btn-honey" : "ring-1 ring-inset ring-line-strong hover:bg-ink/[0.04]"}`}
                      >
                        <span className="tabular text-[30px] font-light leading-none">{m}</span>
                        <span className="mt-1 text-[12px] font-medium">мин</span>
                      </motion.button>
                    ))}
                  </div>
                  <p className="mt-4 text-[14px] text-ink-3">
                    {d.punctuality === "late" || d.punctuality === "varies" ? "Предложих малко повече според това, което ми каза. " : ""}Биби пази това време в края — то поема изненадите.
                  </p>
                </div>
              )}

              {step === "rhythm" && (
                <div className="space-y-3">
                  {(
                    [
                      ["lark", "Сутрешен човек", "Ставам и действам."],
                      ["inbetween", "Някъде по средата", "Добре съм след минутка (и кафе)."],
                      ["owl", "Нощна птица", "Сутрините са преговори."],
                    ] as const
                  ).map(([v, t, s]) => (
                    <ChoiceRow key={v} selected={d.rhythm === v} title={t} detail={s} onClick={() => { set("rhythm", v); react(v === "owl" ? "Тогава ще държа сутрините нежни." : v === "lark" ? "Чудесно. Значи ранни стартове." : "Разбрах — бавно и полека.", v === "owl" ? "sleeping" : "success"); }} />
                  ))}
                </div>
              )}

              {step === "household" && (
                <div className="space-y-3">
                  {(
                    [
                      ["solo", "Само аз", "Банята е изцяло моя."],
                      ["partner", "Аз и партньор", "Редуваме се."],
                      ["kids", "И деца", "Изпращам и малките навън."],
                      ["housemates", "Съквартиранти", "С опашка за банята."],
                    ] as const
                  ).map(([v, t, s]) => (
                    <ChoiceRow
                      key={v}
                      selected={d.household === v}
                      title={t}
                      detail={s}
                      onClick={() => {
                        set("household", v);
                        react(v === "kids" ? "Тогава ще оставя място за неочакваното." : v === "housemates" ? "Ще пазя времето за банята стегнато." : v === "partner" ? "Екипна работа. Записах." : "Чудесно и спокойно.", "success");
                      }}
                    />
                  ))}
                </div>
              )}

              {step === "tone" && (
                <div className="space-y-3">
                  {(["gentle", "direct", "cheerful"] as const).map((t) => (
                    <div key={t} className="relative">
                      <ChoiceRow
                        selected={d.tone === t}
                        title={t === "gentle" ? "Нежен" : t === "direct" ? "Директен" : "Мажоретка"}
                        detail={`“${TONE_SAMPLES[t]}”`}
                        onClick={() => set("tone", t)}
                        aside={<span className="w-10 shrink-0" aria-hidden />}
                      />
                      <button
                        type="button"
                        aria-label={`Чуй стила „${t === "gentle" ? "Нежен" : t === "direct" ? "Директен" : "Мажоретка"}“`}
                        onClick={() => {
                          set("tone", t);
                          react(TONE_SAMPLES[t], "speaking");
                          void speak(TONE_SAMPLES[t], null).then(() => setReaction(null));
                        }}
                        className="absolute right-4 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-ink-2 ring-1 ring-line-strong transition hover:bg-ink/5"
                      >
                        <Volume2 className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {step === "voice" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4 rounded-[26px] px-5 py-4 ring-1 ring-inset ring-line">
                    <span>
                      <span className="block text-[16px] font-semibold">Говори ми по време на рутините</span>
                      <span className="block text-[14px] text-ink-3">Ще казвам промените на глас, за да гледаш в огледалото.</span>
                    </span>
                    <Toggle checked={d.voice} onChange={(v) => set("voice", v)} label="Гласови насоки" />
                  </div>
                  <p className="text-[14px] text-ink-3">Винаги можеш да ме натиснеш или задържиш, за да ми отговориш — първия път ще поискам достъп до микрофона.</p>
                </div>
              )}

              {step === "pip" && (
                <div>
                  <p className="eyebrow mb-3">
                    {pipExhausted && !pipQ ? "Готово" : `Въпрос ${Math.min(pipAskedCount + 1, PIP_QUESTION_COUNT)} от ${PIP_QUESTION_COUNT}`}
                  </p>
                  {pipLoading ? (
                    <p className="flex items-center gap-3 py-6 text-[16px] text-ink-3" role="status">
                      <span className="flex gap-1" aria-hidden>
                        {[0, 1, 2].map((i) => (
                          <span key={i} className="motion-safe:animate-pulse size-2 rounded-full bg-honey" style={{ animationDelay: `${i * 160}ms` }} />
                        ))}
                      </span>
                      Биби мисли за въпрос…
                    </p>
                  ) : pipQ ? (
                    <div>
                      <h2 className="display text-[26px] leading-tight sm:text-[30px]">{pipQ.question}</h2>
                      <div className="mt-4 flex flex-wrap gap-2.5">
                        {pipQ.options.map((o) => (
                          <ChoicePill key={o} selected={false} onClick={() => answerPip(o)}>
                            {o}
                          </ChoicePill>
                        ))}
                      </div>
                      <form
                        className="mt-4 flex items-center gap-2 rounded-full bg-card pl-4 pr-1.5 ring-1 ring-inset ring-line-strong focus-within:ring-ink"
                        onSubmit={(e) => {
                          e.preventDefault();
                          answerPip(pipText);
                        }}
                      >
                        <label htmlFor="pip-answer" className="sr-only">
                          Твой отговор
                        </label>
                        <input
                          id="pip-answer"
                          value={pipText}
                          onChange={(e) => setPipText(e.target.value)}
                          maxLength={200}
                          placeholder="Или със свои думи"
                          className="h-12 min-w-0 flex-1 bg-transparent text-[16px] text-ink placeholder:text-ink-4 focus:outline-none"
                        />
                        <button type="submit" disabled={!pipText.trim()} aria-label="Изпрати отговора" className="flex size-9 items-center justify-center rounded-full bg-ink text-paper transition disabled:opacity-30">
                          <Send className="size-4" />
                        </button>
                      </form>
                      <button type="button" onClick={skipPip} className="mt-3 rounded-full px-2 py-1 text-[14px] font-medium text-ink-3 transition hover:text-ink">
                        Пропусни този
                      </button>
                    </div>
                  ) : (
                    <p className="py-4 text-[16px] text-ink-2">Това е всичко засега. Ще продължа да се уча, докато се приготвяме заедно.</p>
                  )}
                  {d.pipQA.length > 0 && (
                    <ul className="mt-5 space-y-1.5 border-t border-line pt-4">
                      {d.pipQA.map((qa) => (
                        <li key={qa.topic} className="text-[14px] text-ink-3">
                          <span className="font-semibold text-ink-2">{qa.topic}:</span> {qa.answer}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {step === "summary" && (
                <div>
                  <p className="eyebrow mb-3">Първите ми спомени за теб</p>
                  <ul className="space-y-2">
                    {memories.map((m, i) =>
                      removed.has(i) ? null : (
                        <motion.li
                          key={m.text}
                          layout
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ delay: i * 0.07 }}
                          className="group flex items-start gap-3 rounded-[22px] bg-paper/70 px-4 py-3 ring-1 ring-line dark:bg-paper-2/70"
                        >
                          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-honey" />
                          <span className="flex-1 text-[15px] leading-snug">{m.text}</span>
                          <button aria-label="Забрави това" onClick={() => setRemoved(new Set(removed).add(i))} className="rounded-full p-1 text-ink-4 transition hover:bg-ink/5 hover:text-ink">
                            <X className="size-4" />
                          </button>
                        </motion.li>
                      ),
                    )}
                  </ul>
                  <p className="mt-3 text-[13px] text-ink-3">Можеш да ги прегледаш или промениш по всяко време в профила си.</p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </section>
      </div>

      <footer className="flex items-center justify-between gap-3">
        {stepIdx > 0 ? (
          <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => go(-1)}>
            Назад
          </Button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          {step !== "summary" && (
            <Button variant="ghost" onClick={finish} disabled={finishing}>
              {finishing ? "Подготвям…" : "Пропусни засега"}
            </Button>
          )}
          {step === "summary" ? (
            <Button variant="honey" size="lg" onClick={finish} disabled={finishing} trailing={<ArrowRight className="size-4.5" />}>
              {finishing ? "Подготвям…" : "Да започваме"}
            </Button>
          ) : (
            <Button variant={step === "welcome" ? "honey" : "ink"} size="lg" onClick={() => go(1)} disabled={!canContinue} trailing={<ArrowRight className="size-4.5" />}>
              {step === "welcome" ? "Да започнем" : "Напред"}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

const PROMPTS: Record<StepId, (name: string) => { title: string; sub?: string }> = {
  welcome: () => ({ title: "Здравей, аз съм Биби.", sub: "Помагам ти да се приготвиш навреме — без бързане, гадаене и гледане на часовника." }),
  about: (n) => ({ title: `Малко за теб${n ? `, ${n}` : ""}.`, sub: "Две бързи докосвания, за да ти пасват въпросите ми." }),
  name: () => ({ title: "Първо най-важното — как да те наричам?" }),
  occasions: (n) => ({ title: `За какво обикновено се приготвяш${n ? `, ${n}` : ""}?`, sub: "Избери колкото искаш." }),
  activities: () => ({ title: "Кои от тези са част от рутината ти?" }),
  makeup: () => ({ title: "Какъв грим предпочиташ?", sub: "За да планирам точното време." }),
  hair: () => ({ title: "А косата ти?" }),
  shave: () => ({ title: "Как поддържаш лицето си?", sub: "За да има точното време за бръснене." }),
  household: () => ({ title: "Кой друг се приготвя сутрин?" }),
  pip: (n) => ({ title: `Няколко мои въпроса${n ? `, ${n}` : ""}.`, sub: "За да планирам, сякаш наистина те познавам. Избери отговор, напиши свой или пропусни." }),
  durations: () => ({ title: "Горе-долу колко време ти отнема всяко?", sub: "Честните предположения са по-добри от оптимистичните." }),
  punctuality: () => ({ title: "Честно — как се справяш с времето обикновено?" }),
  buffer: () => ({ title: "Колко резервно време искаш, преди да излезеш?" }),
  rhythm: () => ({ title: "Сутрешен човек ли си?" }),
  tone: () => ({ title: "Как да те насърчавам?", sub: "Натисни високоговорителя, за да ме чуеш." }),
  voice: () => ({ title: "Искаш ли да говоря на глас?" }),
  summary: (n) => ({ title: `Ето какво знам за теб${n ? `, ${n}` : ""}.`, sub: "Махни всичко, което не е съвсем вярно." }),
};
