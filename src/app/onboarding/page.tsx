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
import { g, tr } from "@/lib/i18n";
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

const TONE_SAMPLES = (): Record<CoachTone, string> => ({
  gentle: tr("Имаш дванайсет минути за косата. Без бързане — ще ти кажа, когато е време.", "You have twelve minutes for your hair. No rush — I'll tell you when it's time."),
  direct: tr("Коса: дванайсет минути. После обличане. Аз следя времето.", "Hair: twelve minutes. Then getting dressed. I'm watching the time."),
  cheerful: tr("Време за косата! Дванайсет минути магия — ще се справиш страхотно.", "Hair time! Twelve minutes of magic — you've got this."),
});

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

const TONE_BG = (): Record<CoachTone, string> => ({ gentle: tr("нежен", "gentle"), direct: tr("директен", "direct"), cheerful: tr("весел", "cheerful") });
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
    if (longest) m.push({ text: tr(`${KIND[longest].label} е най-дългата част от рутината ти — около ${estimate(longest)} мин.`, `${KIND[longest].label} is the longest part of your routine — about ${estimate(longest)} min.`), category: "timing", source: "onboarding" });
    if (d.kinds.includes("makeup") && d.makeupStyle !== "none") m.push({ text: d.makeupStyle === "full" ? tr("Обичаш пълен грим.", "You love a full make-up look.") : tr("Гримът ти е бърз и минимален.", "Your make-up is quick and minimal."), category: "style", source: "onboarding" });
    if (d.kinds.includes("shave")) m.push({ text: { daily: tr("Обичаш гладко бръснене.", "You like a clean shave."), stubble: tr("Поддържаш спретната набола брада.", "You keep a neat stubble."), beard: tr("Поддържаш подстригана брада.", "You keep a trimmed beard.") }[d.shaveStyle], category: "style", source: "onboarding" });
    if (d.kinds.includes("hair")) m.push({ text: d.hairEffort === "elaborate" ? tr("Косата е големият ти момент — оформянето отнема време.", "Your hair is your big moment — styling takes time.") : d.hairEffort === "styled" ? tr("Обикновено оформяш косата си.", "You usually style your hair.") : tr("Косата ти е „измий и тръгвай“.", "Your hair is wash-and-go."), category: "style", source: "onboarding" });
    if (d.punctuality) m.push({ text: { early: tr(`Обичаш да си ${g(d.gender ?? undefined, "подранила", "подранил")}.`, `You like to be early.`), ontime: tr("Обикновено си точно навреме.", "You're usually right on time."), late: tr("Понякога закъсняваш малко — затова добавям резервно време.", "Sometimes you run a little late — so I add a buffer."), varies: tr("Точността ти зависи от деня.", "Your timing depends on the day.") }[d.punctuality], category: "timing", source: "onboarding" });
    if (d.buffer != null) m.push({ text: tr(`Обичаш да имаш ${d.buffer} мин резерва, преди да излезеш.`, `You like ${d.buffer} min to spare before you leave.`), category: "preference", source: "onboarding" });
    if (d.rhythm) m.push({ text: { lark: tr("Сутрешен човек си.", "You're a morning person."), inbetween: tr("Сутрините са наред, след като се събудиш.", "Mornings are fine once you're awake."), owl: tr("Сутрините са трудни — нощна птица си.", "Mornings are hard — you're a night owl.") }[d.rhythm], category: "life", source: "onboarding" });
    if (d.household && d.household !== "solo") m.push({ text: { partner: tr("Делиш сутрините с партньор.", "You share mornings with a partner."), kids: tr("Приготвяш и деца, затова сутрините искат повече време.", "You get kids ready too, so mornings need more time."), housemates: tr("Делиш банята със съквартиранти.", "You share the bathroom with flatmates.") }[d.household], category: "life", source: "onboarding" });
    m.push({ text: tr(`Предпочиташ ${TONE_BG()[d.tone]} стил на насърчаване.`, `You prefer a ${TONE_BG()[d.tone]} coaching style.`), category: "preference", source: "onboarding" });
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
      d.ageRange && `Age range: ${AGE_OPTIONS().find((a) => a.id === d.ageRange)?.label}`,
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
      react(tr("Благодаря! Това наистина ми помага да планирам за теб.", "Thank you! That really helps me plan for you."), "success");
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
      name: d.name.trim() || tr("приятелко", "friend"),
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
                      [tr("Кажи ми къде трябва да бъдеш.", "Tell me where you need to be."), tr("С глас или текст.", "By voice or text.")],
                      [tr("Ще планирам назад от този момент.", "I'll plan backwards from that moment."), tr("План според това колко време наистина ти отнемат нещата.", "A plan based on how long things really take you.")],
                      [tr("После ще те държа спокойно в график.", "Then I'll keep you calmly on schedule."), tr("Насоки на живо, докато се приготвяш — без ръце.", "Live guidance while you get ready — hands-free.")],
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
                  <p className="text-[14px] text-ink-3">{tr("Няколко бързи въпроса, за да планирам, сякаш те познавам. Около минута.", "A few quick questions so I can plan like I know you. About a minute.")}</p>
                </div>
              )}

              {step === "about" && (
                <div className="space-y-6">
                  <div>
                    <p className="eyebrow mb-3">{tr("Аз съм…", "I am…")}</p>
                    <div className="flex flex-wrap gap-2.5">
                      {GENDER_OPTIONS().map((g) => (
                        <ChoicePill key={g.id} selected={d.gender === g.id} onClick={() => pickGender(g.id)}>
                          {g.label}
                        </ChoicePill>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="eyebrow mb-3">{tr("Възраст", "Age")}</p>
                    <div className="flex flex-wrap gap-2.5">
                      {AGE_OPTIONS().map((a) => (
                        <ChoicePill key={a.id} selected={d.ageRange === a.id} onClick={() => set("ageRange", a.id)}>
                          {a.label}
                        </ChoicePill>
                      ))}
                    </div>
                  </div>
                  <p className="text-[14px] text-ink-3">{tr("За да задавам правилните въпроси и да избера визия, която ти подхожда. Можеш да я смениш по всяко време в профила си.", "So I ask the right questions and pick a look that suits you. You can change it any time in your profile.")}</p>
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
                    {tr("Твоето име", "Your name")}
                  </label>
                  <input
                    id="name"
                    autoFocus
                    value={d.name}
                    onChange={(e) => set("name", e.target.value)}
                    onBlur={() => d.name.trim() && react(tr(`Радвам се да се запознаем, ${firstName}!`, `Lovely to meet you, ${firstName}!`), "success")}
                    placeholder={tr("напр. Ива", "e.g. Iva")}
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
                          if (!on && o === "interview") react(tr("Голям ден! Ще се погрижа да си там по-рано.", "Big day! I'll make sure you're there early."), "speaking");
                          else if (!on && o === "date") react(tr("Ооо! Ще оставя време за смяна на тоалета.", "Ooh! I'll leave time for an outfit change."), "success");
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
                      {tr("Още опции", "More options")} <ChevronDown className="size-4" />
                    </button>
                  )}
                </div>
              )}

              {step === "makeup" && (
                <div className="space-y-3">
                  {(
                    [
                      ["none", tr("Обикновено без", "Usually none"), tr("Пропускам го, освен ако не поискаш.", "I'll skip it unless you ask.")],
                      ["minimal", tr("Бърз и минимален", "Quick and minimal"), tr("Кожа, вежди, малко спирала.", "Skin, brows, a little mascara.")],
                      ["full", tr("Пълна визия", "Full look"), tr("Част от удоволствието е. Планирай достатъчно време.", "It's part of the fun. Plan plenty of time.")],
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
                      ["daily", tr("Гладко избръснат", "Clean-shaven"), tr("Истинско бръснене почти всеки ден.", "A proper shave most days.")],
                      ["stubble", tr("Спретната набола брада", "Neat stubble"), tr("Бързо подравняване, за да е подредено.", "A quick trim to keep it tidy.")],
                      ["beard", tr("Брада", "Beard"), tr("Подстригване и оформяне от време на време.", "Trimming and shaping now and then.")],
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
                    {tr("Общо около", "That's about")} <b className="tabular text-ink">{d.kinds.filter((k) => !(k === "makeup" && d.makeupStyle === "none")).reduce((s, k) => s + estimate(k), 0)} {tr("мин", "min")}</b>.{" "}
                    {tr("Не си сигурна? Предположи — ще науча истинските ти времена с времето.", "Not sure? Guess — I'll learn your real times as we go.")}
                  </p>
                </div>
              )}

              {step === "punctuality" && (
                <div className="space-y-3">
                  {(
                    [
                      ["early", tr("Винаги подранявам", "Always early"), tr("Нямам нищо против да почакам.", "I don't mind waiting.")],
                      ["ontime", tr("Точно навреме", "Right on time"), tr("На косъм, но успявам.", "Cutting it close, but I make it.")],
                      ["late", tr("Обикновено малко закъснявам", "Usually a little late"), tr("Времето просто… изчезва.", "Time just… disappears.")],
                      ["varies", tr("Зависи от деня", "Depends on the day"), tr("Някои дни супер, други — хаос.", "Some days great, others chaos.")],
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
                          v === "late" ? tr("Без осъждане. Точно за това съм тук.", "No judgement. That's exactly what I'm here for.") : v === "early" ? tr("Обожавам това. Ще държа плановете спокойни.", "Love that. I'll keep plans calm.") : v === "varies" ? tr("Честно. Ще следя темпото и ще се нагаждам.", "Honest. I'll watch the pace and adapt.") : tr("Прецизен тип. Уважавам го.", "The precise type. Respect."),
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
                        <span className="mt-1 text-[12px] font-medium">{tr("мин", "min")}</span>
                      </motion.button>
                    ))}
                  </div>
                  <p className="mt-4 text-[14px] text-ink-3">
                    {d.punctuality === "late" || d.punctuality === "varies" ? tr("Предложих малко повече според това, което ми каза. ", "I suggested a bit more based on what you told me. ") : ""}
                    {tr("Биби пази това време в края — то поема изненадите.", "Bibi keeps this time at the end — it absorbs surprises.")}
                  </p>
                </div>
              )}

              {step === "rhythm" && (
                <div className="space-y-3">
                  {(
                    [
                      ["lark", tr("Сутрешен човек", "Morning person"), tr("Ставам и действам.", "Up and at it.")],
                      ["inbetween", tr("Някъде по средата", "Somewhere in between"), tr("Добре съм след минутка (и кафе).", "Fine after a minute (and coffee).")],
                      ["owl", tr("Нощна птица", "Night owl"), tr("Сутрините са преговори.", "Mornings are a negotiation.")],
                    ] as const
                  ).map(([v, t, s]) => (
                    <ChoiceRow key={v} selected={d.rhythm === v} title={t} detail={s} onClick={() => { set("rhythm", v); react(v === "owl" ? tr("Тогава ще държа сутрините нежни.", "Then I'll keep mornings gentle.") : v === "lark" ? tr("Чудесно. Значи ранни стартове.", "Great. Early starts, then.") : tr("Разбрах — бавно и полека.", "Got it — slow and steady."), v === "owl" ? "sleeping" : "success"); }} />
                  ))}
                </div>
              )}

              {step === "household" && (
                <div className="space-y-3">
                  {(
                    [
                      ["solo", tr("Само аз", "Just me"), tr("Банята е изцяло моя.", "The bathroom is all mine.")],
                      ["partner", tr("Аз и партньор", "Me and a partner"), tr("Редуваме се.", "We take turns.")],
                      ["kids", tr("И деца", "Plus kids"), tr("Изпращам и малките навън.", "Getting the little ones out too.")],
                      ["housemates", tr("Съквартиранти", "Flatmates"), tr("С опашка за банята.", "With a bathroom queue.")],
                    ] as const
                  ).map(([v, t, s]) => (
                    <ChoiceRow
                      key={v}
                      selected={d.household === v}
                      title={t}
                      detail={s}
                      onClick={() => {
                        set("household", v);
                        react(v === "kids" ? tr("Тогава ще оставя място за неочакваното.", "Then I'll leave room for the unexpected.") : v === "housemates" ? tr("Ще пазя времето за банята стегнато.", "I'll keep bathroom time tight.") : v === "partner" ? tr("Екипна работа. Записах.", "Teamwork. Noted.") : tr("Чудесно и спокойно.", "Lovely and calm."), "success");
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
                        title={t === "gentle" ? tr("Нежен", "Gentle") : t === "direct" ? tr("Директен", "Direct") : tr("Мажоретка", "Cheerleader")}
                        detail={`“${TONE_SAMPLES()[t]}”`}
                        onClick={() => set("tone", t)}
                        aside={<span className="w-10 shrink-0" aria-hidden />}
                      />
                      <button
                        type="button"
                        aria-label={tr(`Чуй стила „${t === "gentle" ? tr("Нежен", "Gentle") : t === "direct" ? tr("Директен", "Direct") : tr("Мажоретка", "Cheerleader")}“`, `Hear the “${t === "gentle" ? "Gentle" : t === "direct" ? "Direct" : "Cheerleader"}” style`)}
                        onClick={() => {
                          set("tone", t);
                          react(TONE_SAMPLES()[t], "speaking");
                          void speak(TONE_SAMPLES()[t], null).then(() => setReaction(null));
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
                      <span className="block text-[16px] font-semibold">{tr("Говори ми по време на рутините", "Talk to me during routines")}</span>
                      <span className="block text-[14px] text-ink-3">{tr("Ще казвам промените на глас, за да гледаш в огледалото.", "I'll say changes out loud so you can keep looking in the mirror.")}</span>
                    </span>
                    <Toggle checked={d.voice} onChange={(v) => set("voice", v)} label={tr("Гласови насоки", "Voice guidance")} />
                  </div>
                  <p className="text-[14px] text-ink-3">{tr("Винаги можеш да ме натиснеш или задържиш, за да ми отговориш — първия път ще поискам достъп до микрофона.", "You can always tap or hold me to answer — the first time I'll ask for microphone access.")}</p>
                </div>
              )}

              {step === "pip" && (
                <div>
                  <p className="eyebrow mb-3">
                    {pipExhausted && !pipQ ? tr("Готово", "Done") : tr(`Въпрос ${Math.min(pipAskedCount + 1, PIP_QUESTION_COUNT)} от ${PIP_QUESTION_COUNT}`, `Question ${Math.min(pipAskedCount + 1, PIP_QUESTION_COUNT)} of ${PIP_QUESTION_COUNT}`)}
                  </p>
                  {pipLoading ? (
                    <p className="flex items-center gap-3 py-6 text-[16px] text-ink-3" role="status">
                      <span className="flex gap-1" aria-hidden>
                        {[0, 1, 2].map((i) => (
                          <span key={i} className="motion-safe:animate-pulse size-2 rounded-full bg-honey" style={{ animationDelay: `${i * 160}ms` }} />
                        ))}
                      </span>
                      {tr("Биби мисли за въпрос…", "Bibi is thinking of a question…")}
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
                          {tr("Твой отговор", "Your answer")}
                        </label>
                        <input
                          id="pip-answer"
                          value={pipText}
                          onChange={(e) => setPipText(e.target.value)}
                          maxLength={200}
                          placeholder={tr("Или със свои думи", "Or in your own words")}
                          className="h-12 min-w-0 flex-1 bg-transparent text-[16px] text-ink placeholder:text-ink-4 focus:outline-none"
                        />
                        <button type="submit" disabled={!pipText.trim()} aria-label={tr("Изпрати отговора", "Send answer")} className="flex size-9 items-center justify-center rounded-full bg-ink text-paper transition disabled:opacity-30">
                          <Send className="size-4" />
                        </button>
                      </form>
                      <button type="button" onClick={skipPip} className="mt-3 rounded-full px-2 py-1 text-[14px] font-medium text-ink-3 transition hover:text-ink">
                        {tr("Пропусни този", "Skip this one")}
                      </button>
                    </div>
                  ) : (
                    <p className="py-4 text-[16px] text-ink-2">{tr("Това е всичко засега. Ще продължа да се уча, докато се приготвяме заедно.", "That's all for now. I'll keep learning as we get ready together.")}</p>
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
                  <p className="eyebrow mb-3">{tr("Първите ми спомени за теб", "My first memories of you")}</p>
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
                          <button aria-label={tr("Забрави това", "Forget this")} onClick={() => setRemoved(new Set(removed).add(i))} className="rounded-full p-1 text-ink-4 transition hover:bg-ink/5 hover:text-ink">
                            <X className="size-4" />
                          </button>
                        </motion.li>
                      ),
                    )}
                  </ul>
                  <p className="mt-3 text-[13px] text-ink-3">{tr("Можеш да ги прегледаш или промениш по всяко време в профила си.", "You can review or change them any time in your profile.")}</p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </section>
      </div>

      <footer className="flex items-center justify-between gap-3">
        {stepIdx > 0 ? (
          <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => go(-1)}>
            {tr("Назад", "Back")}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          {step !== "summary" && (
            <Button variant="ghost" onClick={finish} disabled={finishing}>
              {finishing ? tr("Подготвям…", "Setting up…") : tr("Пропусни засега", "Skip for now")}
            </Button>
          )}
          {step === "summary" ? (
            <Button variant="honey" size="lg" onClick={finish} disabled={finishing} trailing={<ArrowRight className="size-4.5" />}>
              {finishing ? tr("Подготвям…", "Setting up…") : tr("Да започваме", "Let's go")}
            </Button>
          ) : (
            <Button variant={step === "welcome" ? "honey" : "ink"} size="lg" onClick={() => go(1)} disabled={!canContinue} trailing={<ArrowRight className="size-4.5" />}>
              {step === "welcome" ? tr("Да започнем", "Let's start") : tr("Напред", "Next")}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

const PROMPTS: Record<StepId, (name: string) => { title: string; sub?: string }> = {
  welcome: () => ({ title: tr("Здравей, аз съм Биби.", "Hi, I'm Bibi."), sub: tr("Помагам ти да се приготвиш навреме — без бързане, гадаене и гледане на часовника.", "I help you get ready on time — no rushing, guessing or clock-watching.") }),
  about: (n) => ({ title: tr(`Малко за теб${n ? `, ${n}` : ""}.`, `A little about you${n ? `, ${n}` : ""}.`), sub: tr("Две бързи докосвания, за да ти пасват въпросите ми.", "Two quick taps so my questions fit you.") }),
  name: () => ({ title: tr("Първо най-важното — как да те наричам?", "First things first — what should I call you?") }),
  occasions: (n) => ({ title: tr(`За какво обикновено се приготвяш${n ? `, ${n}` : ""}?`, `What do you usually get ready for${n ? `, ${n}` : ""}?`), sub: tr("Избери колкото искаш.", "Pick as many as you like.") }),
  activities: () => ({ title: tr("Кои от тези са част от рутината ти?", "Which of these are part of your routine?") }),
  makeup: () => ({ title: tr("Какъв грим предпочиташ?", "What make-up do you prefer?"), sub: tr("За да планирам точното време.", "So I plan the right amount of time.") }),
  hair: () => ({ title: tr("А косата ти?", "And your hair?") }),
  shave: () => ({ title: tr("Как поддържаш лицето си?", "How do you keep your face?"), sub: tr("За да има точното време за бръснене.", "So there's the right time for shaving.") }),
  household: () => ({ title: tr("Кой друг се приготвя сутрин?", "Who else gets ready in the morning?") }),
  pip: (n) => ({ title: tr(`Няколко мои въпроса${n ? `, ${n}` : ""}.`, `A few questions from me${n ? `, ${n}` : ""}.`), sub: tr("За да планирам, сякаш наистина те познавам. Избери отговор, напиши свой или пропусни.", "So I can plan like I really know you. Pick an answer, write your own or skip.") }),
  durations: () => ({ title: tr("Горе-долу колко време ти отнема всяко?", "Roughly how long does each take you?"), sub: tr("Честните предположения са по-добри от оптимистичните.", "Honest guesses beat optimistic ones.") }),
  punctuality: () => ({ title: tr("Честно — как се справяш с времето обикновено?", "Honestly — how do you usually do with time?") }),
  buffer: () => ({ title: tr("Колко резервно време искаш, преди да излезеш?", "How much buffer do you want before you leave?") }),
  rhythm: () => ({ title: tr("Сутрешен човек ли си?", "Are you a morning person?") }),
  tone: () => ({ title: tr("Как да те насърчавам?", "How should I encourage you?"), sub: tr("Натисни високоговорителя, за да ме чуеш.", "Tap the speaker to hear me.") }),
  voice: () => ({ title: tr("Искаш ли да говоря на глас?", "Would you like me to speak out loud?") }),
  summary: (n) => ({ title: tr(`Ето какво знам за теб${n ? `, ${n}` : ""}.`, `Here's what I know about you${n ? `, ${n}` : ""}.`), sub: tr("Махни всичко, което не е съвсем вярно.", "Remove anything that isn't quite right.") }),
};
