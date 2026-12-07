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
  gentle: "You've got twelve minutes for hair. No rush — I'll nudge you when it's time.",
  direct: "Hair: twelve minutes. Then outfit. I'll call time.",
  cheerful: "Hair time! Twelve minutes to make magic — you've totally got this.",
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
    if (longest) m.push({ text: `${KIND[longest].label} is the longest part of your routine — about ${estimate(longest)} min.`, category: "timing", source: "onboarding" });
    if (d.kinds.includes("makeup") && d.makeupStyle !== "none") m.push({ text: d.makeupStyle === "full" ? "You enjoy a full make-up look." : "You keep make-up quick and minimal.", category: "style", source: "onboarding" });
    if (d.kinds.includes("shave")) m.push({ text: { daily: "You like a clean shave.", stubble: "You keep a tidy stubble.", beard: "You keep a beard trimmed." }[d.shaveStyle], category: "style", source: "onboarding" });
    if (d.kinds.includes("hair")) m.push({ text: d.hairEffort === "elaborate" ? "Hair is your big moment — styling takes real time." : d.hairEffort === "styled" ? "You usually style your hair." : "Your hair is wash-and-go.", category: "style", source: "onboarding" });
    if (d.punctuality) m.push({ text: { early: "You like to be early.", ontime: "You're usually right on time.", late: "You tend to run a little late — so I add breathing room.", varies: "Your timing depends on the day." }[d.punctuality], category: "timing", source: "onboarding" });
    if (d.buffer != null) m.push({ text: `You like ${d.buffer} min of breathing room before leaving.`, category: "preference", source: "onboarding" });
    if (d.rhythm) m.push({ text: { lark: "You're a morning person.", inbetween: "Mornings are fine once you've had a minute.", owl: "Mornings are hard — you're a night owl." }[d.rhythm], category: "life", source: "onboarding" });
    if (d.household && d.household !== "solo") m.push({ text: { partner: "You share the morning with a partner.", kids: "You get kids ready too, so mornings need extra room.", housemates: "You share the bathroom with housemates." }[d.household], category: "life", source: "onboarding" });
    m.push({ text: `You prefer ${d.tone} coaching.`, category: "preference", source: "onboarding" });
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
      react("Thank you. That really helps me plan for you.", "success");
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
      name: d.name.trim() || "there",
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
                      ["Tell me where you need to be.", "By voice or text."],
                      ["I'll work backwards from it.", "A plan built around how long things really take you."],
                      ["Then I'll keep you calmly on time.", "Live guidance while you get ready — hands free."],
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
                  <p className="text-[14px] text-ink-3">A few quick questions so I can plan like I know you. About a minute.</p>
                </div>
              )}

              {step === "about" && (
                <div className="space-y-6">
                  <div>
                    <p className="eyebrow mb-3">I am…</p>
                    <div className="flex flex-wrap gap-2.5">
                      {GENDER_OPTIONS.map((g) => (
                        <ChoicePill key={g.id} selected={d.gender === g.id} onClick={() => pickGender(g.id)}>
                          {g.label}
                        </ChoicePill>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="eyebrow mb-3">Age</p>
                    <div className="flex flex-wrap gap-2.5">
                      {AGE_OPTIONS.map((a) => (
                        <ChoicePill key={a.id} selected={d.ageRange === a.id} onClick={() => set("ageRange", a.id)}>
                          {a.label}
                        </ChoicePill>
                      ))}
                    </div>
                  </div>
                  <p className="text-[14px] text-ink-3">So I ask the right questions and pick a look that suits you. You can change the look any time in your profile.</p>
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
                    Your name
                  </label>
                  <input
                    id="name"
                    autoFocus
                    value={d.name}
                    onChange={(e) => set("name", e.target.value)}
                    onBlur={() => d.name.trim() && react(`Lovely to meet you, ${firstName}.`, "success")}
                    placeholder="e.g. Iva"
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
                          if (!on && o === "interview") react("Big day energy. I'll make sure you're early.", "speaking");
                          else if (!on && o === "date") react("Ooh. I'll leave time for outfit changes.", "success");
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
                      More options <ChevronDown className="size-4" />
                    </button>
                  )}
                </div>
              )}

              {step === "makeup" && (
                <div className="space-y-3">
                  {(
                    [
                      ["none", "Usually none", "Skip it unless you ask."],
                      ["minimal", "Quick & minimal", "Skin, brows, a bit of mascara."],
                      ["full", "The full look", "It's part of the fun. Plan proper time."],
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
                      ["daily", "Clean-shaven", "A proper shave most days."],
                      ["stubble", "Tidy stubble", "A quick trim to keep it neat."],
                      ["beard", "A beard", "Trim and shape now and then."],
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
                      ["early", "Early, always", "Waiting around is fine by me."],
                      ["ontime", "Right on time", "I like to cut it fine, but I make it."],
                      ["late", "Usually a bit late", "Time just… disappears."],
                      ["varies", "Depends on the day", "Some days great, some days chaos."],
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
                          v === "late" ? "No judgement. That's exactly what I'm for." : v === "early" ? "Love that. I'll keep plans relaxed." : v === "varies" ? "Fair. I'll watch the pace and adapt." : "A precision type. I respect it.",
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
                        <span className="mt-1 text-[12px] font-medium">min</span>
                      </motion.button>
                    ))}
                  </div>
                  <p className="mt-4 text-[14px] text-ink-3">
                    {d.punctuality === "late" || d.punctuality === "varies" ? "I suggested a little extra, based on what you told me. " : ""}Pip keeps this spare at the end — it absorbs surprises.
                  </p>
                </div>
              )}

              {step === "rhythm" && (
                <div className="space-y-3">
                  {(
                    [
                      ["lark", "Morning person", "Up and at it."],
                      ["inbetween", "Somewhere in between", "Fine after a minute (and a coffee)."],
                      ["owl", "Night owl", "Mornings are a negotiation."],
                    ] as const
                  ).map(([v, t, s]) => (
                    <ChoiceRow key={v} selected={d.rhythm === v} title={t} detail={s} onClick={() => { set("rhythm", v); react(v === "owl" ? "Then I'll keep mornings gentle." : v === "lark" ? "Wonderful. Early starts it is." : "Got it — easing in.", v === "owl" ? "sleeping" : "success"); }} />
                  ))}
                </div>
              )}

              {step === "household" && (
                <div className="space-y-3">
                  {(
                    [
                      ["solo", "Just me", "The bathroom is all mine."],
                      ["partner", "Me and a partner", "We take turns."],
                      ["kids", "Kids too", "Getting little ones out the door as well."],
                      ["housemates", "Housemates", "Bathroom queue included."],
                    ] as const
                  ).map(([v, t, s]) => (
                    <ChoiceRow
                      key={v}
                      selected={d.household === v}
                      title={t}
                      detail={s}
                      onClick={() => {
                        set("household", v);
                        react(v === "kids" ? "Then I'll leave room for the unexpected." : v === "housemates" ? "I'll keep the bathroom slot tight." : v === "partner" ? "Teamwork. Noted." : "Lovely and calm.", "success");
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
                        title={t === "gentle" ? "Gentle" : t === "direct" ? "Straight to the point" : "Cheerleader"}
                        detail={`“${TONE_SAMPLES[t]}”`}
                        onClick={() => set("tone", t)}
                        aside={<span className="w-10 shrink-0" aria-hidden />}
                      />
                      <button
                        type="button"
                        aria-label={`Hear the ${t} coaching voice`}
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
                      <span className="block text-[16px] font-semibold">Talk me through routines</span>
                      <span className="block text-[14px] text-ink-3">I&apos;ll speak updates so you can keep your eyes on the mirror.</span>
                    </span>
                    <Toggle checked={d.voice} onChange={(v) => set("voice", v)} label="Spoken guidance" />
                  </div>
                  <p className="text-[14px] text-ink-3">You can always tap or hold me to talk back — I&apos;ll ask for microphone access the first time.</p>
                </div>
              )}

              {step === "pip" && (
                <div>
                  <p className="eyebrow mb-3">
                    {pipExhausted && !pipQ ? "All done" : `Question ${Math.min(pipAskedCount + 1, PIP_QUESTION_COUNT)} of ${PIP_QUESTION_COUNT}`}
                  </p>
                  {pipLoading ? (
                    <p className="flex items-center gap-3 py-6 text-[16px] text-ink-3" role="status">
                      <span className="flex gap-1" aria-hidden>
                        {[0, 1, 2].map((i) => (
                          <span key={i} className="motion-safe:animate-pulse size-2 rounded-full bg-honey" style={{ animationDelay: `${i * 160}ms` }} />
                        ))}
                      </span>
                      Pip is thinking of a question…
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
                          Your own answer
                        </label>
                        <input
                          id="pip-answer"
                          value={pipText}
                          onChange={(e) => setPipText(e.target.value)}
                          maxLength={200}
                          placeholder="Or in your own words"
                          className="h-12 min-w-0 flex-1 bg-transparent text-[16px] text-ink placeholder:text-ink-4 focus:outline-none"
                        />
                        <button type="submit" disabled={!pipText.trim()} aria-label="Send answer" className="flex size-9 items-center justify-center rounded-full bg-ink text-paper transition disabled:opacity-30">
                          <Send className="size-4" />
                        </button>
                      </form>
                      <button type="button" onClick={skipPip} className="mt-3 rounded-full px-2 py-1 text-[14px] font-medium text-ink-3 transition hover:text-ink">
                        Skip this one
                      </button>
                    </div>
                  ) : (
                    <p className="py-4 text-[16px] text-ink-2">That&apos;s everything for now. I&apos;ll keep learning as we get ready together.</p>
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
                  <p className="eyebrow mb-3">My first memories of you</p>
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
                          <button aria-label="Forget this" onClick={() => setRemoved(new Set(removed).add(i))} className="rounded-full p-1 text-ink-4 transition hover:bg-ink/5 hover:text-ink">
                            <X className="size-4" />
                          </button>
                        </motion.li>
                      ),
                    )}
                  </ul>
                  <p className="mt-3 text-[13px] text-ink-3">You can review or change these any time in your profile.</p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </section>
      </div>

      <footer className="flex items-center justify-between gap-3">
        {stepIdx > 0 ? (
          <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => go(-1)}>
            Back
          </Button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          {step !== "summary" && (
            <Button variant="ghost" onClick={finish} disabled={finishing}>
              {finishing ? "Getting ready…" : "Skip for now"}
            </Button>
          )}
          {step === "summary" ? (
            <Button variant="honey" size="lg" onClick={finish} disabled={finishing} trailing={<ArrowRight className="size-4.5" />}>
              {finishing ? "Getting ready…" : "Let's get ready"}
            </Button>
          ) : (
            <Button variant={step === "welcome" ? "honey" : "ink"} size="lg" onClick={() => go(1)} disabled={!canContinue} trailing={<ArrowRight className="size-4.5" />}>
              {step === "welcome" ? "Let's begin" : "Continue"}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

const PROMPTS: Record<StepId, (name: string) => { title: string; sub?: string }> = {
  welcome: () => ({ title: "Hi, I'm Pip.", sub: "I help you get ready on time — without the rush, the guesswork or the clock-watching." }),
  about: (n) => ({ title: `A little about you${n ? `, ${n}` : ""}.`, sub: "Two quick taps so my questions actually fit you." }),
  name: () => ({ title: "First things first — what should I call you?" }),
  occasions: (n) => ({ title: `What do you usually get ready for${n ? `, ${n}` : ""}?`, sub: "Pick as many as you like." }),
  activities: () => ({ title: "Which of these are part of your routine?" }),
  makeup: () => ({ title: "How do you like your make-up?", sub: "So I can plan the right amount of time." }),
  hair: () => ({ title: "And your hair?" }),
  shave: () => ({ title: "How do you keep your face?", sub: "So shaving gets the right slot." }),
  household: () => ({ title: "Who else is getting ready in the morning?" }),
  pip: (n) => ({ title: `A few questions of my own${n ? `, ${n}` : ""}.`, sub: "So I can plan like I really know you. Tap an answer, type your own, or skip." }),
  durations: () => ({ title: "Roughly how long does each take you?", sub: "Honest guesses beat optimistic ones." }),
  punctuality: () => ({ title: "Be honest — how's your timing, usually?" }),
  buffer: () => ({ title: "How much breathing room do you like before you leave?" }),
  rhythm: () => ({ title: "Are you a morning person?" }),
  tone: () => ({ title: "How should I coach you?", sub: "Tap the speaker to hear me." }),
  voice: () => ({ title: "Want me to talk out loud?" }),
  summary: (n) => ({ title: `Here's what I know about you${n ? `, ${n}` : ""}.`, sub: "Remove anything that's not quite right." }),
};
